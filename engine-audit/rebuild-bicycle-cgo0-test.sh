#!/data/data/com.termux/files/usr/bin/bash
set -euo pipefail

BICYCLE_DIR="${BICYCLE_DIR:-$HOME/bicycle/bicycle-mainnet}"
SOURCE_PACKAGE="${SOURCE_PACKAGE:-./cmd/processor}"
STAMP="$(date +%Y%m%d-%H%M%S)"
OUT_DIR="${TMPDIR:-/tmp}/p2p-bicycle-cgo0-$STAMP"
OUT="$OUT_DIR/bicycle-processor-cgo0"

if [ ! -d "$BICYCLE_DIR" ]; then
  echo "Bicycle source directory not found: $BICYCLE_DIR" >&2
  exit 1
fi
command -v go >/dev/null 2>&1 || { echo "Go is required." >&2; exit 1; }

mkdir -p "$OUT_DIR"
chmod 700 "$OUT_DIR"
cd "$BICYCLE_DIR"

echo "Building isolated candidate; existing executable will not be modified."
echo "Source: $BICYCLE_DIR/$SOURCE_PACKAGE"
echo "Output: $OUT"
echo "Go: $(go version)"
echo "Target: $(go env GOOS)/$(go env GOARCH)"
echo

if ! env CGO_ENABLED=0 go build -trimpath -o "$OUT" "$SOURCE_PACKAGE"; then
  echo "CGO-disabled build failed. Original executable was not changed." >&2
  exit 1
fi

test -s "$OUT"
chmod 700 "$OUT"
echo
echo "BUILD SUCCESS: $OUT"
if command -v file >/dev/null 2>&1; then file "$OUT"; fi
if command -v readelf >/dev/null 2>&1; then
  echo
  echo "ELF HEADER"
  readelf -h "$OUT" | grep -E 'Class:|Machine:' || true
  echo
  echo "DYNAMIC SECTION"
  readelf -d "$OUT" 2>&1 || true
else
  echo "Install binutils to inspect ELF dynamic dependencies."
fi

echo
echo "IMPORTANT: Build success does not prove runtime compatibility."
echo "Run the candidate manually in a controlled test directory and inspect its logs."
echo "Candidate retained at: $OUT"
