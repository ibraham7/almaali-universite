# الأمان والنسخ الاحتياطي

## ما هو مطبّق في الكود
- ترويسات أمان على الـ API (helmet: HSTS، منع التضمين، منع تخمين نوع الملف) وعلى الواجهة (سياسة محتوى CSP تسمح بسكربتات الموقع نفسه فقط، X-Frame-Options، Permissions-Policy).
- حد للطلبات: 600 دقيقة لكل عنوان عاماً، 30 للدخول، 10 للتسجيل، 5 لتهيئة المدير. ومثلها في nginx (انظر `deploy/nginx-almaali.conf`).
- قفل الحساب 15 دقيقة بعد 5 محاولات دخول فاشلة متتالية، ويُسجَّل `ACCOUNT_LOCKED` في سجل العمليات.
- كل طلب يتحقق من المستخدم في قاعدة البيانات (كاش 30 ثانية): إيقاف حساب أو تغيير دوره يسري خلال نصف دقيقة بدل ساعة.
- التوقيع HS256 فقط، والتشغيل في الإنتاج يتوقف إن كان `JWT_SECRET` أقصر من 32 حرفاً.
- تساوي زمن الرد للحساب غير الموجود (لا كشف للحسابات بالتوقيت).

## على الخادم (يدوياً، مرة واحدة)
1. نسخة احتياطية يومية: `sudo cp deploy/backup.sh deploy/restore-test.sh /opt/almaali/deploy/` ثم
   `echo '30 3 * * * root /opt/almaali/deploy/backup.sh >> /var/log/almaali-backup.log 2>&1' | sudo tee /etc/cron.d/almaali-backup`
2. اختبار استعادة شهرياً على الأقل: `sudo /opt/almaali/deploy/restore-test.sh` (يستعيد آخر نسخة في حاوية مؤقتة ويقارن الأعداد).
3. نسخة خارج الخادم: عرّف `OFFSITE_CMD` في `/etc/almaali-deploy.conf` (مثلاً rclone إلى تخزين خارجي). نسخة على الخادم نفسه لا تحمي من فقدان الخادم.
4. إن كان إصدار PostgreSQL أعلى من 16 اضبط `PG_IMAGE` في الملف نفسه.
5. جدار ناري: افتح 22 و80 و443 فقط (`ufw`)، والدخول عبر SSH بمفتاح فقط، وثبّت fail2ban.
6. طبّق `deploy/nginx-almaali.conf` على nginx الخادم، واختبر `sudo nginx -t` قبل `systemctl reload nginx`.
7. تأكد أن `ENABLE_TEST_LOGINS` و`ALLOW_TEST_DELETE` غير معرّفين، وأن `JWT_SECRET` عشوائي طوله 64 حرفاً.

## فك قفل حساب (طارئ)
```sql
UPDATE "User" SET "lockedUntil" = NULL, "failedLoginCount" = 0 WHERE username = '...';
```
