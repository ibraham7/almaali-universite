#!/bin/sh
# عامل النسخ الاحتياطي: يعمل كخدمة backup في docker compose، وتطلبه صفحة «النسخ الاحتياطي» عبر جدول BackupRun.
#  - نسخة تلقائية كل يوم بعد BACKUP_HOUR بتوقيت دمشق، ونسخ يدوية واختبارات استعادة عند الطلب.
#  - يحذف من نسخه هو فقط (almaali-auto-*.dump وalmaali-manual-*.dump) ما تجاوز KEEP_DAYS، ولا يلمس أي ملف آخر في المجلد.
#  - لا يستعيد فوق القاعدة الحية أبداً: اختبار الاستعادة في قاعدة مؤقتة تُحذف بعده.
set -u
umask 077
export PGTZ=UTC
DIR="${BACKUP_DIR:-/backups}"; KEEP_DAYS="${KEEP_DAYS:-14}"; HOUR="${BACKUP_HOUR:-3}"; EVERY="${POLL_SECONDS:-20}"
# معاملات Prisma (schema، connection_limit...) لا تفهمها أدوات PostgreSQL: نُبقي معاملات sslmode فقط.
base="${DATABASE_URL%%\?*}"; ssl="$(printf '%s' "$DATABASE_URL" | sed -n 's/.*[?&]\(sslmode=[^&]*\).*/\1/p')"
url="$base${ssl:+?$ssl}"
sql() { psql "$url" -X -q -t -A -v ON_ERROR_STOP=1 "$@"; }
log() { echo "$(date '+%F %T') $*"; }
mkdir -p "$DIR"

finish() { # $1=id $2=الحالة $3=الملف $4=الحجم $5=ملاحظة
  printf '%s\n' "UPDATE \"BackupRun\" SET status = :'st', \"fileName\" = NULLIF(:'f', ''), \"sizeBytes\" = NULLIF(:'s', '')::bigint, note = NULLIF(:'n', ''), \"finishedAt\" = now() AT TIME ZONE 'UTC' WHERE id = :'id';" | sql -v st="$2" -v f="$3" -v s="$4" -v n="$5" -v id="$1"
}

take() { # $1=id $2=auto|manual
  name="almaali-$2-$(date +%Y%m%d-%H%M%S).dump"; tmp="$DIR/$name.partial"
  if pg_dump "$url" -Fc --no-owner --no-privileges -f "$tmp" 2>/tmp/err && pg_restore --list "$tmp" 2>/dev/null | grep -q 'TABLE DATA public User'; then
    mv "$tmp" "$DIR/$name"; size="$(wc -c < "$DIR/$name" | tr -d ' ')"; finish "$1" DONE "$name" "$size" ''; log "تم: $name ($size)"
    find "$DIR" -maxdepth 1 \( -name 'almaali-auto-*.dump' -o -name 'almaali-manual-*.dump' \) -mtime +"$KEEP_DAYS" -delete
  else rm -f "$tmp"; log "فشل: $(head -c 400 /tmp/err)"; finish "$1" FAILED '' '' 'تعذر أخذ النسخة. التفاصيل في سجل خدمة النسخ على الخادم.'; fi
}

check() { # $1=id: يستعيد آخر نسخة في قاعدة مؤقتة ويقارن أعداد الجداول الأساسية
  file="$(ls -1t "$DIR"/almaali-auto-*.dump "$DIR"/almaali-manual-*.dump 2>/dev/null | head -1)"
  [ -n "$file" ] || { finish "$1" FAILED '' '' 'لا توجد نسخة لاختبارها. خذ نسخة أولاً.'; return; }
  db="almaali_restore_test"; test_url="${base%/*}/$db${ssl:+?$ssl}"
  psql "$url" -X -q -c "DROP DATABASE IF EXISTS $db" -c "CREATE DATABASE $db" 2>/tmp/err || { log "فشل: $(cat /tmp/err)"; finish "$1" FAILED "$(basename "$file")" '' 'تعذر إنشاء قاعدة الاختبار المؤقتة.'; return; }
  # قد يعترض الخادم الأقدم على إعداد لا يعرفه؛ الحكم على النتيجة بالأعداد لا برمز الخروج.
  pg_restore -d "$test_url" --no-owner --no-privileges "$file" 2>/tmp/err || log "ملاحظات الاستعادة: $(head -c 400 /tmp/err)"
  note=''; ok=1
  for t in User Student Course StudentEnrollment AuditLog; do
    a="$(sql -c "SELECT count(*) FROM \"$t\"")"; b="$(psql "$test_url" -X -q -t -A -c "SELECT count(*) FROM \"$t\"" 2>/dev/null)"
    [ -n "$b" ] || ok=0; [ "$t" = User ] && [ "${b:-0}" = 0 ] && ok=0; [ "${a:-0}" -gt 0 ] && [ "${b:-0}" = 0 ] && ok=0; note="$note$t:$a:${b:-x} "
  done
  psql "$url" -X -q -c "DROP DATABASE IF EXISTS $db" 2>/dev/null
  if [ "$ok" = 1 ]; then finish "$1" DONE "$(basename "$file")" "$(wc -c < "$file" | tr -d ' ')" "$note"; log "نجح اختبار الاستعادة: $note"; else finish "$1" FAILED "$(basename "$file")" '' "$note"; log "فشل اختبار الاستعادة: $note"; fi
}

step() {
  # نسخة اليوم التلقائية: مرة بعد الساعة المحددة، ومع الفشل محاولة كل ساعة.
  sql -c "INSERT INTO \"BackupRun\" (id, kind) SELECT gen_random_uuid()::text, 'AUTO' WHERE extract(hour FROM now() AT TIME ZONE 'Asia/Damascus') >= $HOUR
    AND NOT EXISTS (SELECT 1 FROM \"BackupRun\" WHERE status IN ('REQUESTED', 'RUNNING'))
    AND NOT EXISTS (SELECT 1 FROM \"BackupRun\" WHERE kind = 'AUTO' AND (status = 'DONE' AND (\"createdAt\" AT TIME ZONE 'UTC' AT TIME ZONE 'Asia/Damascus')::date = (now() AT TIME ZONE 'Asia/Damascus')::date OR \"createdAt\" > now() AT TIME ZONE 'UTC' - interval '1 hour'))" || return 1
  job="$(sql -c "UPDATE \"BackupRun\" SET status = 'RUNNING', \"startedAt\" = now() AT TIME ZONE 'UTC' WHERE id = (SELECT id FROM \"BackupRun\" WHERE status = 'REQUESTED' ORDER BY \"createdAt\" LIMIT 1) RETURNING id || ' ' || kind")" || return 1
  case "$job" in *' RESTORE_TEST') check "${job% *}" ;; *' MANUAL') take "${job% *}" manual ;; *' AUTO') take "${job% *}" auto ;; esac
}

log 'بدأ عامل النسخ الاحتياطي'
# مهمة بقيت «قيد التنفيذ» من تشغيل سابق انقطع.
sql -c "UPDATE \"BackupRun\" SET status = 'FAILED', note = 'انقطعت العملية بإعادة تشغيل الخدمة.', \"finishedAt\" = now() AT TIME ZONE 'UTC' WHERE status = 'RUNNING'" || true
rm -f "$DIR"/almaali-auto-*.partial "$DIR"/almaali-manual-*.partial
while :; do step || log 'تعذر الاتصال بقاعدة البيانات، نعيد المحاولة'; [ "${ONCE:-}" = 1 ] && exit 0; sleep "$EVERY"; done
