#!/usr/bin/env bash
# نسخة احتياطية يومية لقاعدة بيانات المنظومة (الصيغة المضغوطة -Fc) مع تحقق من سلامتها وتدوير القديم.
# التشغيل اليدوي:  sudo /opt/almaali/deploy/backup.sh
# الجدولة اليومية: انظر docs/security-and-backup.md (cron).
set -euo pipefail
umask 077

[ -f /etc/almaali-deploy.conf ] && . /etc/almaali-deploy.conf
APP_DIR="${APP_DIR:-/opt/almaali}"
BACKUP_DIR="${BACKUP_DIR:-/var/backups/almaali}"
KEEP_DAYS="${KEEP_DAYS:-14}"
PG_IMAGE="${PG_IMAGE:-postgres:16-alpine}"   # يجب أن يطابق الإصدار الرئيسي لخادم القاعدة أو يزيد عنه

if [ -z "${DATABASE_URL:-}" ] && [ -f "$APP_DIR/.env" ]; then
  DATABASE_URL="$(grep -E '^DATABASE_URL=' "$APP_DIR/.env" | head -1 | cut -d= -f2-)"
fi
[ -n "${DATABASE_URL:-}" ] || { echo "DATABASE_URL غير معرّف (ضعه في $APP_DIR/.env)" >&2; exit 1; }

mkdir -p "$BACKUP_DIR"
stamp="$(date +%Y%m%d-%H%M%S)"
file="$BACKUP_DIR/almaali-$stamp.dump"
tmp="$file.partial"

# PG_DUMP_CMD للاختبار المحلي فقط؛ على الخادم نستخدم صورة postgres الرسمية فلا نحتاج تثبيت شيء.
if [ -n "${PG_DUMP_CMD:-}" ]; then
  $PG_DUMP_CMD -Fc --no-owner --no-privileges "$DATABASE_URL" > "$tmp"
else
  docker run --rm --network host "$PG_IMAGE" pg_dump -Fc --no-owner --no-privileges "$DATABASE_URL" > "$tmp"
fi

# تحقق: الملف غير فارغ وقابل للقراءة كأرشيف pg_restore ويحتوي جداول المنظومة.
[ -s "$tmp" ] || { echo "النسخة فارغة" >&2; rm -f "$tmp"; exit 1; }
if [ -n "${PG_RESTORE_CMD:-}" ]; then list="$($PG_RESTORE_CMD --list "$tmp")"; else list="$(docker run --rm -i "$PG_IMAGE" pg_restore --list < "$tmp")"; fi
echo "$list" | grep -q 'TABLE DATA public User' || { echo "النسخة لا تحتوي بيانات المستخدمين؛ لن تُعتمد" >&2; rm -f "$tmp"; exit 1; }

mv "$tmp" "$file"
( cd "$BACKUP_DIR" && sha256sum "$(basename "$file")" > "$(basename "$file").sha256" )
echo "$(date '+%F %T') تم: $file ($(du -h "$file" | cut -f1))"

# تدوير: نحذف النسخ الأقدم من KEEP_DAYS يوماً.
find "$BACKUP_DIR" -name 'almaali-*.dump' -mtime +"$KEEP_DAYS" -delete
find "$BACKUP_DIR" -name 'almaali-*.dump.sha256' -mtime +"$KEEP_DAYS" -delete

# نسخة خارج الخادم (موصى بها): عرّف OFFSITE_CMD في /etc/almaali-deploy.conf، مثال:
#   OFFSITE_CMD='rclone copy "$FILE" remote:almaali-backups'
if [ -n "${OFFSITE_CMD:-}" ]; then FILE="$file" bash -c "$OFFSITE_CMD" && echo "رُفعت نسخة خارج الخادم"; fi
