#!/usr/bin/env bash
# اختبار استعادة: يستعيد آخر نسخة (أو الملف المعطى) في قاعدة مؤقتة داخل حاوية db نفسها
# ثم يقارن أعداد السجلات مع القاعدة الحية ويحذف القاعدة المؤقتة. لا يلمس القاعدة الحية بغير القراءة.
# الاستعمال:  sudo /opt/almaali/deploy/restore-test.sh [/var/backups/almaali/almaali-....dump]
set -euo pipefail

[ -f /etc/almaali-deploy.conf ] && . /etc/almaali-deploy.conf
APP_DIR="${APP_DIR:-/opt/almaali}"
BACKUP_DIR="${BACKUP_DIR:-/var/backups/almaali}"
DB_SERVICE="${DB_SERVICE:-db}"
DB_EXEC="${DB_EXEC:-docker compose exec -T $DB_SERVICE}"
cd "$APP_DIR"

dump="${1:-$(ls -1t "$BACKUP_DIR"/almaali-*.dump 2>/dev/null | head -1)}"
[ -s "${dump:-}" ] || { echo "لا توجد نسخة للاختبار" >&2; exit 1; }
if [ -f "$dump.sha256" ]; then ( cd "$(dirname "$dump")" && sha256sum -c "$(basename "$dump").sha256" ); fi

TABLES=(User Student Course StudyPlan StudentEnrollment CourseResult StudentRequest AuditLog)
tmpdb="almaali_restore_test_$$"

$DB_EXEC sh -c "psql -U \"\$POSTGRES_USER\" -d postgres -qc 'create database $tmpdb'"
trap '$DB_EXEC sh -c "psql -U \"\$POSTGRES_USER\" -d postgres -qc \"drop database if exists $tmpdb\"" >/dev/null 2>&1 || true' EXIT
$DB_EXEC sh -c "pg_restore -U \"\$POSTGRES_USER\" -d $tmpdb --no-owner --no-privileges" < "$dump"

count() { # $1=قاعدة (live|tmp) $2=جدول
  local db='"$POSTGRES_DB"'; [ "$1" = tmp ] && db="$tmpdb"
  $DB_EXEC sh -c "psql -U \"\$POSTGRES_USER\" -d $db -tAc 'select count(*) from \"$2\"'" 2>/dev/null | tr -d '[:space:]' || true
}

fail=0
printf '%-20s %-12s %-12s\n' الجدول الحية المستعادة
for t in "${TABLES[@]}"; do
  a="$(count live "$t")"; b="$(count tmp "$t")"
  [ -n "$a" ] || a=ERR; [ -n "$b" ] || b=ERR
  printf '%-20s %-12s %-12s\n' "$t" "$a" "$b"
  [ "$b" = "ERR" ] && fail=1
  [ "$t" = "User" ] && [ "$b" = "0" ] && fail=1
done
# فرق بسيط مقبول لأن القاعدة الحية قد تتغير بين وقت النسخة والاختبار؛ المهم ألا تكون الجداول مفقودة أو فارغة.
[ "$fail" = 0 ] || { echo "فشل اختبار الاستعادة" >&2; exit 1; }
echo "نجح اختبار الاستعادة: $(basename "$dump")"
