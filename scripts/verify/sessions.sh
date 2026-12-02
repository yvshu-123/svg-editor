#!/usr/bin/env bash
set -euo pipefail

cd "$(dirname "$0")/../.."
root=$PWD
# Both entry points resolve this checkout's locked dependencies through their parent.
work=$(mktemp -d "$root/.verify-sessions.XXXXXXXX")
trap 'rm -rf -- "$work"' EXIT
mkdir -p "$work/final" "$work/session/tests/fixtures"
git archive final -- src package.json | tar -x -C "$work/final"
git show final:tests/fixtures/other.svg > "$work/session/tests/fixtures/other.svg"
unset SVGFRAME_PLUGINS

run_session() {
  local label=$1 entry=$2
  shift 2
  local result="$work/$label"
  mkdir "$result"
  (
    cd "$work/session"
    "$root/node_modules/.bin/tsx" "$entry" "$@" < "$root/doc/transcript/cli-1.txt" > "$result/stdout" 2> "$result/stderr"
    # Remove outputs from the session directory before replaying in the same cwd.
    mv demo.svg flowchart.svg "$result/"
  )
}

compare_sessions() {
  local file
  for file in stdout stderr demo.svg flowchart.svg; do
    cmp "$work/$1/$file" "$work/$2/$file"
  done
}

run_session phase1 "$work/final/src/index.ts"
SVGFRAME_PLUGINS=none run_session disabled "$root/src/index.ts" --config "$root/plugins.config.json"
compare_sessions phase1 disabled

# The tracked golden starts with four lines from npm's banner. Compare CLI bytes
# directly; only the checked-out text fixture can have Git-for-Windows CRLF.
sed -e '1,4d' -e 's/\r$//' "$root/doc/transcript/cli-1.expected" > "$work/expected"
cmp "$work/expected" "$work/phase1/stdout"
cmp /dev/null "$work/phase1/stderr"
echo "Phase 1 transcript (including tree), stdout/stderr and both SVG files match final."

run_session code "$root/src/index.ts"
run_session config "$root/src/index.ts" --config "$root/plugins.config.json"
compare_sessions code config
cmp /dev/null "$work/config/stderr"
echo "Code and configuration assembly produced identical stdout/stderr and SVG files."
