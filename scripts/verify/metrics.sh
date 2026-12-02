#!/usr/bin/env bash
set -euo pipefail

cd "$(dirname "$0")/../.."
node --test scripts/metrics/report.test.mjs
if git rev-parse --verify --quiet 'refs/tags/p2^{commit}' >/dev/null; then
  target=refs/tags/p2
else
  target=HEAD
fi
echo "Regenerating metrics twice for final..$target ($(git rev-parse --short "$target"))."
work=$(mktemp -d)
trap 'rm -rf -- "$work"' EXIT
node scripts/metrics/report.mjs final "$target" "$work/first"
node scripts/metrics/report.mjs final "$target" "$work/second"
test -s "$work/first/report.md"
diff -r "$work/first" "$work/second"
echo "Metrics regeneration produced byte-identical reports."

# Read the stored blob to avoid checkout newline filters on the reference bytes.
git show HEAD:docs/metrics/report.md > "$work/committed.md"
mapfile -t revisions < <(sed -n '3p' "$work/committed.md" | grep -oE '`([0-9a-f]{40}|[0-9a-f]{64})`' | tr -d '`')
if [[ ${#revisions[@]} != 2 ]]; then
  echo "Expected the baseline and target commit IDs in docs/metrics/report.md" >&2
  exit 1
fi
node scripts/metrics/report.mjs "${revisions[0]}" "${revisions[1]}" "$work/recorded"
cmp "$work/committed.md" "$work/recorded/report.md"
echo "Committed metrics match the report rebuilt from their recorded commits."
