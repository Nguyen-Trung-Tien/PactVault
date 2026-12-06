#!/usr/bin/env bash
# Verify no forbidden imports exist inside domain/ folders
set -euo pipefail
if grep -rnE "@nestjs|drizzle-orm|infrastructure/" backend/src/modules/*/domain/ 2>/dev/null; then
  echo "ERROR: Forbidden framework/infra import found in domain/ layer!"
  exit 1
fi
echo "OK: domain/ layers are pure."
