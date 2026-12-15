param(
    [Parameter(Mandatory=$true)][string]$DshHost
)

$ErrorActionPreference = 'Stop'
$DshHost = (Resolve-Path -LiteralPath $DshHost).Path
$plugin = (Resolve-Path -LiteralPath (Join-Path $PSScriptRoot '..')).Path
$manifest = Get-Content -LiteralPath (Join-Path $plugin 'package.json') -Raw | ConvertFrom-Json
$project = (Resolve-Path -LiteralPath (Join-Path $plugin '..')).Path
$cli = Join-Path $DshHost 'node_modules/@deepseek-ai/dsh/lib/bin.js'
if (-not (Test-Path -LiteralPath $cli -PathType Leaf)) {
    throw "Missing dsh CLI in the selected host directory: $DshHost"
}
$verifyDir = Join-Path ([System.IO.Path]::GetTempPath()) ('project-check-verify-' + [guid]::NewGuid().ToString('N'))
$oldHome = $env:DSH_HOME
$env:DSH_HOME = Join-Path $verifyDir 'dsh-home'

Push-Location -LiteralPath $plugin
try {
    $empty = Join-Path $verifyDir 'empty-project'
    New-Item -ItemType Directory -Path $empty -Force | Out-Null
    & node $cli --version
    if ($LASTEXITCODE -ne 0) { throw 'Cannot start dsh.' }
    & pnpm pack --pack-destination $verifyDir
    if ($LASTEXITCODE -ne 0) { throw 'Cannot pack the plugin.' }
    $package = Join-Path $verifyDir "$($manifest.name)-$($manifest.version).tgz"
    & node $cli plugin --profile web add ('file:' + ($package -replace '\\','/'))
    if ($LASTEXITCODE -ne 0) { throw 'Cannot install into the isolated dsh profile.' }

    $config = & node $cli --profile web --dump-config
    if ($LASTEXITCODE -ne 0 -or ($config -join "`n") -notmatch '(?m)^- id: project-check\s*$') {
        throw 'The isolated profile did not compose the plugin bundle.'
    }
    $entry = Join-Path $env:DSH_HOME 'profiles/web/node_modules/dsh-project-check/src/index.js'
    & node (Join-Path $PSScriptRoot 'host-smoke.js') $DshHost $entry $project $empty
    if ($LASTEXITCODE -ne 0) { throw 'Real dsh command-service smoke test failed.' }
    & node $cli plugin --profile web remove dsh-project-check
    if ($LASTEXITCODE -ne 0) { throw 'Cannot remove the plugin from the isolated profile.' }

    $removed = & node $cli --profile web --dump-config
    if ($LASTEXITCODE -ne 0 -or ($removed -join "`n") -match '(?m)^- id: project-check\s*$') {
        throw 'The command bundle remains in the profile after removal.'
    }
    Write-Output '配置已移除插件。'
} finally {
    Pop-Location
    $env:DSH_HOME = $oldHome
    Write-Output "Temporary verification files: $verifyDir"
}
