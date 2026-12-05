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
  local label=$1 input=$2 entry=$3
  shift 3
  local result="$work/$label"
  mkdir "$result"
  (
    cd "$work/session"
    "$root/node_modules/.bin/tsx" "$entry" "$@" < "$input" > "$result/stdout" 2> "$result/stderr"
    # Remove outputs from the session directory before replaying in the same cwd.
    mv -- ./*.svg "$result/"
  )
}

compare_sessions() {
  local left=$1 right=$2 file
  shift 2
  for file in stdout stderr "$@"; do
    cmp "$work/$left/$file" "$work/$right/$file"
  done
}

transcript="$root/doc/transcript/cli-1.txt"
run_session phase1 "$transcript" "$work/final/src/index.ts"
SVGFRAME_PLUGINS=none run_session disabled "$transcript" "$root/src/index.ts" --config "$root/plugins.config.json"
compare_sessions phase1 disabled demo.svg flowchart.svg

# The tracked golden starts with four lines from npm's banner. Compare CLI bytes
# directly; only the checked-out text fixture can have Git-for-Windows CRLF.
sed -e '1,4d' -e 's/\r$//' "$root/doc/transcript/cli-1.expected" > "$work/expected"
cmp "$work/expected" "$work/phase1/stdout"
cmp /dev/null "$work/phase1/stderr"
echo "Phase 1 transcript (including tree), stdout/stderr and both SVG files match final."

run_session code "$transcript" "$root/src/index.ts"
run_session config "$transcript" "$root/src/index.ts" --config "$root/plugins.config.json"
compare_sessions code config demo.svg flowchart.svg
cmp /dev/null "$work/config/stderr"
echo "Code and configuration assembly produced identical stdout/stderr and SVG files."

# Phase 1's transcript imports an ellipse from disk; also invoke every provider's create().
cat > "$work/six-shapes.txt" <<'CLI'
init 60 40
create g scene
create rect r 0 0 10 5 in scene
create circle c 10 8 4 in scene
create ellipse e 20 8 6 2 in scene
create line l 0 0 20 8 in scene
create text t 0 5 "all six" in scene
tree
save six.svg
quit
CLI
run_session six-code "$work/six-shapes.txt" "$root/src/index.ts"
run_session six-config "$work/six-shapes.txt" "$root/src/index.ts" --config "$root/plugins.config.json"
compare_sessions six-code six-config six.svg
cmp /dev/null "$work/six-config/stderr"
if grep -F 'error:' "$work/six-config/stdout"; then exit 1; fi
grep -Fx 'svg> saved to six.svg (6 elements)' "$work/six-config/stdout"
echo "Both assemblies created, displayed and saved all six basic shape types."
