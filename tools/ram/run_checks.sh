#!/usr/bin/env sh
# Run the RAM-language repository audits.
#
# Usage:
#   tools/ram/run_checks.sh
#   RAM_BIN=/path/to/ram tools/ram/run_checks.sh
#
# The RAM compiler is not bundled. Build it from the author's language repo:
#   https://github.com/heavenly-Devine-Demon-Cult/Ram
#   (cargo build --release, then point RAM_BIN at target/release/ram)
set -eu

ROOT=$(CDPATH= cd -- "$(dirname -- "$0")/../.." && pwd)
BIN="${RAM_BIN:-}"

if [ -z "$BIN" ] && [ -x "$ROOT/tools/ram/bin/ram" ]; then
  BIN="$ROOT/tools/ram/bin/ram"
fi
if [ -z "$BIN" ] && command -v ram >/dev/null 2>&1; then
  BIN=$(command -v ram)
fi
if [ -z "$BIN" ]; then
  echo "error: RAM compiler not found." >&2
  echo "Build https://github.com/heavenly-Devine-Demon-Cult/Ram and set RAM_BIN=/path/to/ram" >&2
  exit 2
fi

cd "$ROOT"
"$BIN" run tools/ram/verify_tuning.ram .
"$BIN" run tools/ram/lang_audit.ram .
"$BIN" run tools/ram/recipe_audit.ram . behavior_pack/recipes/*.json
