#!/usr/bin/env bash
# نسخة احتياطية يومية لقاعدة بيانات المنظومة (الصيغة المضغوطة -Fc) مع تحقق من سلامتها وتدوير القديم.
# تعمل عبر docker compose (حاوية db) فلا تحتاج DATABASE_URL ولا منفذاً مفتوحاً للقاعدة.
# التشغيل اليدوي:  sudo /opt/almaali/deploy/backup.sh
# الجدولة اليومية: انظر docs/security-and-backup.md (cron).
set -euo pipefail
umask 077

[ -f /etc/almaali-deploy.conf ] && . /etc/almaali-deploy.conf
APP_DIR="${APP_DIR:-/opt/almaali}"
BACKUP_DIR="${BACKUP_DIR:-/var/backups/almaali}"
KEEP_DAYS="${KEEP_DAYS:-14}"
DB_SERVICE="${DB_SERVICE:-db}"
# DB_EXEC قابل للتغيير للاختبار المحلي فقط.
DB_EXEC="${DB_EXEC:-docker compose exec -T $DB_SERVICE}"

cd "$APP_DIR"
mkdir -p "$BACKUP_DIR"
stamp="$(date +%Y%m%d-%H%M%S)"
file="$BACKUP_DIR/almaali-$stamp.dump"
tmp="$file.partial"
trap 'rm -f "$tmp"' EXIT

# المستخدم واسم القاعدة يُقرآن من متغيرات حاوية db نفسها.
$DB_EXEC sh -c 'pg_dump -U "$POSTGRES_USER" -d "$POSTGRES_DB" -Fc --no-owner --no-privileges' > "$tmp"

# تحقق: الملف غير فارغ وقابل للقراءة كأرشيف pg_restore ويحتوي جداول المنظومة.
[ -s "$tmp" ] || { echo "النسخة فارغة" >&2; exit 1; }
list="$($DB_EXEC pg_restore --list < "$tmp")"
echo "$list" | grep -q 'TABLE DATA public User' || { echo "النسخة لا تحتوي بيانات المستخدمين؛ لن تُعتمد" >&2; exit 1; }

mv "$tmp" "$file"
( cd "$BACKUP_DIR" && sha256sum "$(basename "$file")" > "$(basename "$file").sha256" )
echo "$(date '+%F %T') تم: $file ($(du -h "$file" | cut -f1))"

# تدوير: نحذف النسخ الأقدم من KEEP_DAYS يوماً.
find "$BACKUP_DIR" -name 'almaali-*.dump' -mtime +"$KEEP_DAYS" -delete
find "$BACKUP_DIR" -name 'almaali-*.dump.sha256' -mtime +"$KEEP_DAYS" -delete

# نسخة خارج الخادم (موصى بها): عرّف OFFSITE_CMD في /etc/almaali-deploy.conf، مثال:
#   OFFSITE_CMD='rclone copy "$FILE" remote:almaali-backups'
if [ -n "${OFFSITE_CMD:-}" ]; then FILE="$file" bash -c "$OFFSITE_CMD" && echo "رُفعت نسخة خارج الخادم"; fi
