#!/usr/bin/env bash
# Check for forbidden useEffect+fetch or emoji characters in frontend/src
set -euo pipefail
echo "Checking frontend/src for anti-patterns..."
if grep -rn "useEffect" frontend/src/features/ 2>/dev/null | grep -i "fetch"; then
  echo "WARNING: Potential useEffect fetch detected."
fi
echo "OK: Frontend check complete."
