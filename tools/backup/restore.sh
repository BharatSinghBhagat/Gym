#!/usr/bin/env bash
# Restore a backup (from Google Drive → AlphaFitnessBackups) into a Postgres database.
# Works with plain backups (.dump) and encrypted ones (.dump.gpg — asks for the backup password).
#
#   tools/backup/restore.sh alpha-fitness-2026-12-15_0200.dump "postgresql://…direct-connection…"
#
# Safest: restore into a NEW Neon branch first (Neon console → Branches → Create branch), check it,
# then point the app at it. Restoring over the live database replaces its data (--clean).
# Needs: gpg, and pg_restore version 18 (sudo apt install postgresql-client-18 from apt.postgresql.org).
set -euo pipefail
file="${1:?usage: restore.sh <backup.dump[.gpg]> <DATABASE_URL (direct, not -pooler)>}"
url="${2:?usage: restore.sh <backup.dump[.gpg]> <DATABASE_URL (direct, not -pooler)>}"
PG_RESTORE="${PG_RESTORE:-$(command -v /usr/lib/postgresql/18/bin/pg_restore || command -v pg_restore)}"

if [ -f "$file.sha256" ]; then (cd "$(dirname "$file")" && sha256sum -c "$(basename "$file").sha256"); fi
if [[ "$file" == *.gpg ]]; then
  read -rsp "Backup password (BACKUP_PASSPHRASE): " pass; echo
  tmp="$(mktemp --suffix=.dump)"; trap 'shred -u "$tmp" 2>/dev/null || rm -f "$tmp"' EXIT
  printf '%s' "$pass" | gpg --batch --yes --pinentry-mode loopback --passphrase-fd 0 --decrypt --output "$tmp" "$file"
  echo "Decrypted."
else
  tmp="$file"
fi
echo "Tables in backup: $("$PG_RESTORE" --list "$tmp" | grep -c 'TABLE DATA')"
read -rp "Restore into $(echo "$url" | sed -E 's#//[^@]*@#//***@#')? This REPLACES existing data there. Type YES: " ok
[ "$ok" = "YES" ] || { echo "Cancelled."; exit 1; }
"$PG_RESTORE" --clean --if-exists --no-owner --no-privileges --single-transaction --dbname="$url" "$tmp"
echo "Restore complete."
