#!/usr/bin/env bash
# Check schema.ts for forbidden floating-point column types
set -euo pipefail
if grep -rnE "real\(|doublePrecision\(|float" backend/src/infrastructure/database/ 2>/dev/null; then
  echo "ERROR: Forbidden floating-point type found in database schema!"
  exit 1
fi
echo "OK: No floating-point monetary columns found."
