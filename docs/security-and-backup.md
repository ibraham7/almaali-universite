# الأمان والنسخ الاحتياطي

## ما هو مطبّق في الكود
- ترويسات أمان على الـ API (helmet: HSTS، منع التضمين، منع تخمين نوع الملف) وعلى الواجهة (سياسة محتوى CSP تسمح بسكربتات الموقع نفسه فقط، X-Frame-Options، Permissions-Policy).
- حد للطلبات: 600 دقيقة لكل عنوان عاماً، 30 للدخول، 10 للتسجيل، 5 لتهيئة المدير. ومثلها في nginx (انظر `deploy/nginx-almaali.conf`).
- قفل الحساب 15 دقيقة بعد 5 محاولات دخول فاشلة متتالية، ويُسجَّل `ACCOUNT_LOCKED` في سجل العمليات.
- كل طلب يتحقق من المستخدم في قاعدة البيانات (كاش 30 ثانية): إيقاف حساب أو تغيير دوره يسري خلال نصف دقيقة بدل ساعة.
- التوقيع HS256 فقط، والتشغيل في الإنتاج يتوقف إن كان `JWT_SECRET` أقصر من 32 حرفاً.
- تساوي زمن الرد للحساب غير الموجود (لا كشف للحسابات بالتوقيت).
- مصادقة ثنائية (TOTP، تطبيق Google/Microsoft Authenticator) إلزامية لأدوار مدير النظام والمسجّل ومحرر الموقع وموظف الشؤون، واختيارية للطالب والمشرف (صفحة «الأمان»). أسرار TOTP مشفّرة AES-256-GCM، ورموز الطوارئ (10) مخزّنة مجزّأة وتُستعمل مرة واحدة، والرمز الخاطئ يُحسب ضمن قفل الحساب. مدير النظام يستطيع تصفير مصادقة مستخدم فقد هاتفه (`POST /auth/mfa/reset/:userId`).
- «تذكّر هذا الجهاز 30 يوماً»: خيار عند إدخال الرمز يعطي المتصفح رمزاً موقّعاً يتخطى خطوة الرمز 30 يوماً. يبطل تلقائياً عند تغيير كلمة السر أو إيقاف المصادقة أو تصفيرها أو إعادة تفعيلها. لا يُنصح به على أجهزة مشتركة.
- متغيرات البيئة في `.env` للـ API: `MFA_DISABLED=true` مفتاح طوارئ يعطّل المصادقة الثنائية كلياً (يعود الدخول بكلمة المرور فقط)، و`MFA_REQUIRED_ROLES` قائمة أدوار مفصولة بفواصل لتغيير الأدوار الإلزامية (افتراضياً SYSTEM_ADMIN,REGISTRAR,SITE_EDITOR,AFFAIRS_STAFF). بعد تغييرها: `docker compose up -d api`.

## التراجع الفوري عن التحديثات الأمنية
الهجرات إضافية فقط (أعمدة جديدة)، فالإصدار القديم يعمل على قاعدة البيانات الحالية دون استعادة نسخة. آخر إصدار قبل التحديثات الأمنية: `cd68783`.
```bash
cd /opt/almaali && sudo ./deploy/rollback.sh        # يرجع إلى cd68783 ويعيد بناء api وweb
```
للعودة إلى الأحدث لاحقاً: `git checkout main && git pull --ff-only && docker compose up -d --build api web`.
إن أردت فقط إلغاء المصادقة الثنائية مع إبقاء بقية الحماية: ضع `MFA_DISABLED=true` في `.env` ثم `docker compose up -d api`.
استعادة قاعدة البيانات من النسخة (`pg_dump` قبل النشر) لازمة فقط عند تلف بيانات، وليست جزءاً من التراجع العادي.

## خدمة النسخ الاحتياطي (`backup` في docker compose)
- تبدأ مع `docker compose up -d`: نسخة كل يوم بعد الثالثة صباحاً بتوقيت دمشق في `/opt/almaali/backups`، ونسخ يدوية واختبارات استعادة من صفحة «النسخ الاحتياطي» لمدير النظام الأعلى.
- تحذف بعد 14 يوماً ملفاتها هي فقط (`almaali-auto-*.dump` و`almaali-manual-*.dump`)، ولا تلمس أي ملف آخر في المجلد.
- تحتاج أن تصل إلى قاعدة البيانات بـ `DATABASE_URL` نفسه من شبكة `almaali_internal`. إن ظهر في الصفحة أنها لا تعمل: `docker compose logs --tail 30 backup`.
- الاستعادة فوق البيانات الحالية من الخادم فقط، وتمحو كل ما أُدخل بعد النسخة. خذ نسخة جديدة أولاً، ثم:
```bash
cd /opt/almaali && docker compose stop api backup
sudo cat backups/<اسم الملف>.dump | docker compose exec -T db sh -c 'pg_restore -U "$POSTGRES_USER" -d "$POSTGRES_DB" --clean --if-exists --no-owner --single-transaction'
docker compose up -d
```

## على الخادم (يدوياً، مرة واحدة)
1. بديل عن الخدمة أعلاه عند الحاجة، نسخة احتياطية يومية بـ cron: `sudo cp deploy/backup.sh deploy/restore-test.sh /opt/almaali/deploy/` ثم
   `echo '30 3 * * * root /opt/almaali/deploy/backup.sh >> /var/log/almaali-backup.log 2>&1' | sudo tee /etc/cron.d/almaali-backup`
2. اختبار استعادة شهرياً على الأقل: `sudo /opt/almaali/deploy/restore-test.sh` (يستعيد آخر نسخة في قاعدة مؤقتة داخل حاوية db ثم يحذفها، ويقارن الأعداد). السكربتان يعملان عبر `docker compose exec` على خدمة `db` (غيّرها بـ `DB_SERVICE` إن اختلف الاسم).
3. نسخة خارج الخادم: عرّف `OFFSITE_CMD` في `/etc/almaali-deploy.conf` (مثلاً rclone إلى تخزين خارجي). نسخة على الخادم نفسه لا تحمي من فقدان الخادم.
4. لا حاجة لـ `DATABASE_URL` ولا لصورة postgres منفصلة: النسخ يستخدم أدوات حاوية db نفسها (نفس الإصدار).
5. جدار ناري: افتح 22 و80 و443 فقط (`ufw`)، والدخول عبر SSH بمفتاح فقط، وثبّت fail2ban.
6. طبّق `deploy/nginx-almaali.conf` على nginx الخادم، واختبر `sudo nginx -t` قبل `systemctl reload nginx`.
7. تأكد أن `ENABLE_TEST_LOGINS` و`ALLOW_TEST_DELETE` غير معرّفين، وأن `JWT_SECRET` عشوائي طوله 64 حرفاً.

## فك قفل حساب (طارئ)
```sql
UPDATE "User" SET "lockedUntil" = NULL, "failedLoginCount" = 0 WHERE username = '...';
```
