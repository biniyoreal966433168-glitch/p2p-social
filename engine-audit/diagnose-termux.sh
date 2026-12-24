#!/data/data/com.termux/files/usr/bin/bash
set -u

say() { printf '\n===== %s =====\n' "$1"; }
have() { command -v "$1" >/dev/null 2>&1; }

BICYCLE_DIR="${BICYCLE_DIR:-$HOME/bicycle/bicycle-mainnet}"
BIN="$BICYCLE_DIR/bicycle-processor"

say "DEVICE / TERMUX"
uname -a 2>&1 || true
printf 'PREFIX=%s\n' "${PREFIX:-not-set}"
printf 'HOME=%s\n' "$HOME"
if have termux-info; then termux-info 2>&1 | head -80; fi

say "BICYCLE BUILD INFORMATION"
if [ -f "$BIN" ]; then
  ls -lh "$BIN"
  file "$BIN" 2>&1 || true
  if have go; then go version -m "$BIN" 2>&1 || true; else echo "go command not found"; fi
else
  echo "Missing binary: $BIN"
fi

say "GO ENVIRONMENT"
if have go; then go version; go env GOOS GOARCH CGO_ENABLED CC CXX GOFLAGS; else echo "Go is not installed"; fi

say "DYNAMIC DEPENDENCIES"
if [ -f "$BIN" ] && have readelf; then
  readelf -h "$BIN" 2>&1 | grep -E 'Class:|Machine:' || true
  readelf -d "$BIN" 2>&1 || true
elif [ -f "$BIN" ]; then
  echo "readelf unavailable; install binutils in Termux to inspect ELF dependencies."
fi

say "EMULATOR REFERENCES"
if [ -f "$BIN" ] && have strings; then
  strings "$BIN" 2>/dev/null | grep -i -m 20 'emulator' || true
fi
if [ -n "${PREFIX:-}" ] && [ -d "$PREFIX/lib" ]; then
  find "$PREFIX/lib" -maxdepth 2 -name 'libemulator.so' -print 2>/dev/null
fi

say "PROJECT BUILD INSTRUCTIONS"
if [ -d "$BICYCLE_DIR" ]; then
  cd "$BICYCLE_DIR" || exit 1
  grep -RniE 'CGO_ENABLED|go build|libemulator' Makefile go.mod .github Dockerfile* 2>/dev/null | head -80 || true
else
  echo "Bicycle source directory not found: $BICYCLE_DIR"
fi

say "CLOUDFLARED"
if have cloudflared; then cloudflared version 2>&1; else echo "cloudflared not found"; fi

say "POSTGRESQL"
if have pg_config; then pg_config --version; else echo "pg_config not found"; fi
if have pg_isready; then pg_isready 2>&1 || true; else echo "pg_isready not found"; fi

say "AUDIT COMPLETE"
echo "Read-only diagnostic completed. Review output locally before sharing; redact paths, hostnames, and any sensitive values."
