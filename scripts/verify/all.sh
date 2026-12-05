#!/usr/bin/env bash
set -euo pipefail

cd "$(dirname "$0")/../.."
if [[ $# != 0 && $# != 2 ]]; then
  echo "usage: $0 [plugin-addition-commit plugins/package]" >&2
  exit 2
fi
if [[ ! -x node_modules/.bin/tsx ]]; then
  npm ci --no-fund --no-audit
fi

npm run typecheck
bash scripts/verify/loader.sh
bash scripts/verify/sessions.sh
bash scripts/verify/plugin-diff.sh "$@"
bash scripts/verify/metrics.sh
echo "All host checks passed."
