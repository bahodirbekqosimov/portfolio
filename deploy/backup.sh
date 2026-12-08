#!/usr/bin/env bash
# Har kungi zaxira nusxa: baza (pg_dump) va yuklangan fayllar (media). Serverda cron ishga tushiradi:
#   15 3 * * * $HOME/portfolio/deploy/backup.sh >> $HOME/portfolio/data/backups/auto/backup.log 2>&1
# Baza nusxalari 14 kun, fayllar 7 kun saqlanadi. Har bir nusxa yozilgach butunligi tekshiriladi.
# Tiklash: zcat portfolio-YYYYmmdd-HHMMSS.sql.gz | psql -h 127.0.0.1 -U portfolio -d portfolio
set -euo pipefail

ROOT="$HOME/portfolio"
OUT="$ROOT/data/backups/auto"
DB_DAYS=14
MEDIA_DAYS=7
mkdir -p "$OUT"
cd "$ROOT"
stamp=$(date +%Y%m%d-%H%M%S)

# Parol backend.env dagi DATABASE_URL'dan olinadi (ekranga yoki logga chiqmaydi).
PGPASSWORD="$(python3 - <<'PY'
import urllib.parse
for line in open("backend.env"):
    if line.startswith("DATABASE_URL="):
        url = line.split("=", 1)[1].strip().strip("'\"")
        print(urllib.parse.unquote(urllib.parse.urlsplit(url).password or ""))
        break
PY
)"
export PGPASSWORD

db="$OUT/portfolio-$stamp.sql.gz"
pg_dump -h 127.0.0.1 -U portfolio -d portfolio | gzip > "$db.part"
gunzip -t "$db.part"
mv "$db.part" "$db"

media="$OUT/media-$stamp.tar.gz"
tar -C "$ROOT/data" -czf "$media.part" media
gzip -t "$media.part"
mv "$media.part" "$media"

find "$OUT" -name 'portfolio-*.sql.gz' -mtime +"$DB_DAYS" -delete
find "$OUT" -name 'media-*.tar.gz' -mtime +"$MEDIA_DAYS" -delete
find "$OUT" -name '*.part' -mmin +60 -delete

echo "$(date '+%F %T') ok: $(du -h "$db" | cut -f1) baza, $(du -h "$media" | cut -f1) fayllar; jami $(du -sh "$OUT" | cut -f1)"
