#!/usr/bin/env bash
set -euo pipefail

cd "$(dirname "$0")/../.."
# The full suite includes kernel transactions, loader diagnostics and CLI recovery.
test -f tests/kernel/configuration.test.ts
compgen -G 'tests/host/*.test.ts' >/dev/null
node scripts/verify/boundaries.mjs
npm test
