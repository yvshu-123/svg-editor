#!/usr/bin/env bash
set -euo pipefail

cd "$(dirname "$0")/../.."
node --test scripts/metrics/report.test.mjs
checkout=$(git rev-parse --verify 'HEAD^{commit}')
base=$(git rev-parse --verify 'final^{commit}')
if git rev-parse --verify --quiet 'refs/tags/p2^{commit}' >/dev/null; then
  target=refs/tags/p2
  revision=$(git rev-parse --verify 'refs/tags/p2^{commit}')
else
  target=HEAD
  revision=$checkout
fi
echo "Regenerating metrics twice for final..$target ($revision)."
work=$(mktemp -d)
trap 'rm -rf -- "$work"' EXIT
node scripts/metrics/report.mjs "$base" "$revision" "$work/first"
node scripts/metrics/report.mjs "$base" "$revision" "$work/second"
test -s "$work/first/report.md"
diff -r "$work/first" "$work/second"
echo "Metrics regeneration produced byte-identical reports."

# Read the stored blob to avoid checkout newline filters on the reference bytes.
git show "$checkout:docs/metrics/report.md" > "$work/committed.md"
read -r recorded_base recorded_target extra < <(
  sed -n '3p' "$work/committed.md" | grep -oE '`([0-9a-f]{40}|[0-9a-f]{64})`' | tr -d '`' | paste -sd ' ' -
)
if [[ -z "$recorded_base" || -z "$recorded_target" || -n "$extra" ]]; then
  echo "Expected the baseline and target commit IDs in docs/metrics/report.md" >&2
  exit 1
fi
node scripts/metrics/report.mjs "$recorded_base" "$recorded_target" "$work/recorded"
cmp "$work/committed.md" "$work/recorded/report.md"
echo "Committed metrics match the report rebuilt from their recorded commits."
