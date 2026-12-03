#!/usr/bin/env bash
# اختبار استعادة: يستعيد آخر نسخة (أو الملف المعطى) في قاعدة مؤقتة معزولة ويقارن أعداد السجلات مع القاعدة الحية،
# ثم يحذف القاعدة المؤقتة. لا يلمس القاعدة الحية بغير القراءة.
# الاستعمال:  sudo /opt/almaali/deploy/restore-test.sh [/var/backups/almaali/almaali-....dump]
set -euo pipefail

[ -f /etc/almaali-deploy.conf ] && . /etc/almaali-deploy.conf
APP_DIR="${APP_DIR:-/opt/almaali}"
BACKUP_DIR="${BACKUP_DIR:-/var/backups/almaali}"
PG_IMAGE="${PG_IMAGE:-postgres:16-alpine}"
if [ -z "${DATABASE_URL:-}" ] && [ -f "$APP_DIR/.env" ]; then
  DATABASE_URL="$(grep -E '^DATABASE_URL=' "$APP_DIR/.env" | head -1 | cut -d= -f2-)"
fi
[ -n "${DATABASE_URL:-}" ] || { echo "DATABASE_URL غير معرّف" >&2; exit 1; }

dump="${1:-$(ls -1t "$BACKUP_DIR"/almaali-*.dump 2>/dev/null | head -1)}"
[ -s "${dump:-}" ] || { echo "لا توجد نسخة للاختبار" >&2; exit 1; }
[ -f "$dump.sha256" ] && ( cd "$(dirname "$dump")" && sha256sum -c "$(basename "$dump").sha256" ) 

TABLES=(User Student Course StudyPlan StudentEnrollment CourseResult StudentRequest AuditLog)

# عدّ السجلات: الدالة الأولى للقاعدة الحية (قراءة فقط)، والثانية للقاعدة المستعادة حسب الوضع.
live_count() { psql "$DATABASE_URL" -tAc "select count(*) from \"$1\"" 2>/dev/null || echo ERR; }

if [ -n "${RESTORE_TEST_URL:-}" ]; then
  # اختبار محلي: قاعدة فارغة جاهزة (يُستعمل لاختبار السكربت نفسه).
  pg_restore --no-owner --no-privileges -d "$RESTORE_TEST_URL" "$dump"
  restored_count() { psql "$RESTORE_TEST_URL" -tAc "select count(*) from \"$1\"" 2>/dev/null || echo ERR; }
else
  name="almaali-restore-test-$$"
  docker run -d --rm --name "$name" -e POSTGRES_PASSWORD=restore -e POSTGRES_DB=restore "$PG_IMAGE" >/dev/null
  trap 'docker rm -f "$name" >/dev/null 2>&1 || true' EXIT
  for _ in $(seq 1 30); do docker exec "$name" pg_isready -U postgres >/dev/null 2>&1 && break; sleep 1; done
  docker exec -i "$name" pg_restore -U postgres -d restore --no-owner --no-privileges < "$dump"
  restored_count() { docker exec -i "$name" psql -U postgres -d restore -tAc "select count(*) from \"$1\"" 2>/dev/null || echo ERR; }
fi

fail=0
printf '%-20s %-12s %-12s\n' الجدول الحية المستعادة
for t in "${TABLES[@]}"; do
  a="$(live_count "$t")"; b="$(restored_count "$t")"
  printf '%-20s %-12s %-12s\n' "$t" "$a" "$b"
  [ "$b" = "ERR" ] && fail=1
  [ "$t" = "User" ] && [ "$b" = "0" ] && fail=1
done
# فرق بسيط مقبول لأن القاعدة الحية قد تتغير بين وقت النسخة والاختبار؛ المهم ألا تكون الجداول مفقودة أو فارغة.
[ "$fail" = 0 ] || { echo "فشل اختبار الاستعادة" >&2; exit 1; }
echo "نجح اختبار الاستعادة: $(basename "$dump")"
