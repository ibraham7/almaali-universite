#!/usr/bin/env bash
# يعيد النظام فوراً إلى النسخة السابقة للتحديثات الأمنية (قبل الحماية والمصادقة الثنائية).
# الهجرات (migrations) إضافية فقط، فالكود القديم يعمل على قاعدة البيانات الحالية بلا استعادة نسخة.
# الاستخدام:  sudo ./deploy/rollback.sh            (يعود إلى cd68783)
#             sudo ./deploy/rollback.sh <commit>   (يعود إلى أي إصدار آخر)
set -euo pipefail

TARGET="${1:-cd68783}"
APP_DIR="${APP_DIR:-/opt/almaali}"
cd "$APP_DIR"

echo "الإصدار الحالي: $(git log -1 --format='%h %s')"
git fetch -q origin
git cat-file -e "$TARGET^{commit}" || { echo "الإصدار $TARGET غير موجود"; exit 1; }

# يمنع update.sh (إن كان مجدولاً) من إعادة نشر الإصدار الجديد فوراً.
git checkout -q --detach "$TARGET"
echo "العودة إلى: $(git log -1 --format='%h %s')"

docker compose up -d --build api web
docker compose ps
echo "تم. للعودة للإصدار الأحدث لاحقاً: git checkout main && git pull --ff-only && docker compose up -d --build api web"
