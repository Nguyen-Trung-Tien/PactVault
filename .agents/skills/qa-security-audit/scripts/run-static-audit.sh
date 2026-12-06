#!/usr/bin/env bash
# Quick static audit for Phase 0+ governance compliance
set -euo pipefail
echo "Running PactVault static audit..."
if grep -rnE ": any\b|as any\b" backend/src frontend/src 2>/dev/null; then
  echo "ERROR: 'any' type usage detected!"
  exit 1
fi
echo "OK: Static audit passed."
