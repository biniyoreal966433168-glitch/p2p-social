#!/data/data/com.termux/files/usr/bin/bash
set -euo pipefail
umask 077

command -v pg_dumpall >/dev/null 2>&1 || { echo "pg_dumpall not found; install PostgreSQL client tools." >&2; exit 1; }
command -v pg_isready >/dev/null 2>&1 || { echo "pg_isready not found." >&2; exit 1; }
pg_isready

BACKUP_DIR="${BACKUP_DIR:-$HOME/p2p-social-private-backups}"
STAMP="$(date +%Y%m%d-%H%M%S)"
mkdir -p "$BACKUP_DIR"
chmod 700 "$BACKUP_DIR"
OUT="$BACKUP_DIR/postgres-all-$STAMP.sql"

echo "Creating a local logical backup at: $OUT"
echo "This file may contain sensitive application data. Never commit or upload it."
pg_dumpall --no-role-passwords > "$OUT"
chmod 600 "$OUT"
test -s "$OUT"
sha256sum "$OUT"
echo "Backup created. Verify restore into a separate test cluster before migration."
