#!/usr/bin/env bash
set -euo pipefail

cd "$(dirname "$0")/../.."
root=$PWD

has_plugin_files() {
  local revision=$1 package=$2
  [[ $(git cat-file -t "$revision:$package/package.json" 2>/dev/null) == blob ]] || return 1
  git ls-tree -r --name-only "$revision" -- "$package" | awk '
    /\/(node_modules|dist|build|test|tests|__tests__|fixtures)\// { next }
    /\.(test|spec|d)\.[cm]?[jt]sx?$/ { next }
    /\.[cm]?[jt]sx?$/ { found = 1 }
    END { exit !found }
  '
}

check_addition() (
  cd "$1"
  local commit package=$3 parent revision
  commit=$(git rev-parse --verify --end-of-options "$2^{commit}")
  parent=$(git rev-parse --verify "$commit^")
  if [[ ! "$package" =~ ^plugins/[A-Za-z0-9_@.-]+$ ]]; then
    echo "Expected a package directory such as plugins/shape-box: $package" >&2
    return 1
  fi
  for revision in "$parent" "$commit"; do
    if [[ $(git cat-file -t "$revision:src" 2>/dev/null) != tree ]]; then
      echo "Missing protected src/ tree in $revision" >&2
      return 1
    fi
  done
  if ! has_plugin_files "$commit" "$package"; then
    echo "Missing manifest or plugin implementation under $package in $commit" >&2
    return 1
  fi
  if has_plugin_files "$parent" "$package"; then
    echo "$package already had a manifest and implementation before $commit" >&2
    return 1
  fi
  git diff --exit-code --stat --no-ext-diff "$parent" "$commit" -- src/
  echo "Verified $package was added with no changes under src/."
)

if [[ $# == 2 ]]; then
  check_addition "$root" "$1" "$2"
  exit
elif [[ $# != 0 ]]; then
  echo "usage: $0 [plugin-addition-commit plugins/package]" >&2
  exit 2
fi

# Demonstrate the addition on a private clone of the committed application.
# Its index, refs, hooks and identity are independent of the developer's checkout.
echo "Checking a disposable plugin-addition commit (pass a commit and package to audit a team plugin)."
work=$(mktemp -d "$root/.verify-plugin.XXXXXXXX")
trap 'rm -rf -- "$work"' EXIT
clone="$work/repo"
package=plugins/verify-probe
mkdir "$work/hooks" "$work/session"
git -c core.hooksPath="$work/hooks" clone --quiet --shared --no-checkout --config core.autocrlf=false "$root" "$clone"
git -C "$clone" -c core.hooksPath="$work/hooks" checkout --quiet --detach "$(git rev-parse HEAD)"
(
  cd "$clone"
  mkdir "$package"
  cat > "$package/package.json" <<'JSON'
{"name":"verify-probe","type":"module","contributes":{"commands":["host-probe"]}}
JSON
  cat > "$package/index.mjs" <<'JS'
export default {
  activate(context, options) {
    context.commands.register('host-probe', {
      name: 'host-probe', usage: 'host-probe', help: 'Host verification probe', requiresDocument: false,
      build: () => ({ kind: 'display', execute: () => ({ lines: [options.message] }) }),
    });
  },
};
JS
  node --input-type=module <<'JS'
import { readFileSync, writeFileSync } from 'node:fs';
const file = 'plugins.config.json';
const config = JSON.parse(readFileSync(file, 'utf8'));
config.plugins.push({ module: './plugins/verify-probe/index.mjs', options: { message: 'probe activated' } });
writeFileSync(file, JSON.stringify(config, null, 2) + '\n');
JS
  git add -- "$package" plugins.config.json
  git -c core.hooksPath="$work/hooks" -c commit.gpgSign=false -c user.name="Host verification" \
      -c user.email="verify@example.invalid" commit --quiet -m "Add a verification plugin through configuration"
)
check_addition "$clone" HEAD "$package"

cd "$work/session"
unset SVGFRAME_PLUGINS
printf 'host-probe\nquit\n' | "$root/node_modules/.bin/tsx" "$clone/src/index.ts" \
  --config "$clone/plugins.config.json" > "$work/enabled" 2> "$work/stderr"
cmp /dev/null "$work/stderr"
grep -Fx 'svg> probe activated' "$work/enabled"
printf 'host-probe\nquit\n' | SVGFRAME_PLUGINS=none "$root/node_modules/.bin/tsx" "$clone/src/index.ts" \
  --config "$clone/plugins.config.json" > "$work/disabled" 2> "$work/stderr"
cmp /dev/null "$work/stderr"
grep -Fx 'svg> error: unknown command: host-probe' "$work/disabled"
