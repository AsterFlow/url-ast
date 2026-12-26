#!/usr/bin/env bash
# Builds the engine (engine/, written in Blood) into dist/wasm/wasm_bg.wasm.
# The same sources, Blood version and wasm-ld version give the same bytes; another wasm-ld version
# gives an equivalent module with other bytes.
set -euo pipefail

BLOOD_VERSION="0.0.23"
RELEASE="https://github.com/anomalyco/blood/releases/tag/v$BLOOD_VERSION"

fail() {
  printf 'build-wasm: %s\n' "$@" >&2
  exit 1
}

# Absolute path of the first program that exists.
find_program() {
  local name file
  for name in "$@"; do
    if file="$(command -v "$name")"; then
      printf '%s/%s\n' "$(cd "$(dirname "$file")" && pwd)" "$(basename "$file")"
      return
    fi
  done
  return 1
}

WANTED="${BLOOD:-blood}"
BLOOD="$(find_program "$WANTED")" || fail \
  "Blood not found ($WANTED)." \
  "Download the $BLOOD_VERSION archive for your system from $RELEASE," \
  "check it against SHA256SUMS.txt, extract it, and put that directory in PATH or set BLOOD=/path/to/blood."

FOUND="$("$BLOOD" --version | awk 'NR == 1 { print $2 }')" || fail "$BLOOD --version failed."
[ "$FOUND" = "$BLOOD_VERSION" ] || fail \
  "Blood $BLOOD_VERSION is required, but $BLOOD is ${FOUND:-of an unknown version}." \
  "Get it from $RELEASE, then put it first in PATH or set BLOOD=/path/to/blood."

find_program "${BLOOD_CC:-clang}" >/dev/null || fail \
  "clang not found (${BLOOD_CC:-clang}). Blood needs a clang with the wasm32 target." \
  "Install it with 'sudo apt install clang', 'sudo dnf install clang' or 'brew install llvm', or set BLOOD_CC=/path/to/clang."

if [ -n "${BLOOD_WASM_LD:-}" ]; then
  LINKERS=("$BLOOD_WASM_LD")
else
  LINKERS=(wasm-ld wasm-ld-{23..18})
fi
BLOOD_WASM_LD="$(find_program "${LINKERS[@]}")" || fail \
  "wasm-ld not found (${LINKERS[0]})." \
  "Install it with 'sudo apt install lld', 'sudo dnf install lld' or 'brew install lld', or set BLOOD_WASM_LD=/path/to/wasm-ld."
export BLOOD_WASM_LD

cd "$(dirname "${BASH_SOURCE[0]}")/.."
OUT_DIR="$PWD/dist/wasm"
rm -rf "$OUT_DIR"
mkdir -p "$OUT_DIR"

echo "Blood $FOUND, $("$BLOOD_WASM_LD" --version)"
# Without SIMD the module is smaller, equally fast, and runs on every engine with WebAssembly.
(cd engine && BLOOD_CPU=-mno-simd128 "$BLOOD" build urlast.abi.root --opt 3 --lto full \
  --target wasm32-unknown-unknown --emit cdylib -o "$OUT_DIR/wasm_bg.wasm")
# The linker marks its output as executable; a package file must not be.
chmod 644 "$OUT_DIR/wasm_bg.wasm"
echo "wasm_bg.wasm: $(wc -c < "$OUT_DIR/wasm_bg.wasm") bytes, $(gzip -9 -c "$OUT_DIR/wasm_bg.wasm" | wc -c) with gzip -9"
