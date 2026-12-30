-- نص الإشعار بمفتاحه وقيمه ليُعرض بلغة المستخدم. النص العربي المحفوظ لا يتغيّر.
ALTER TABLE "AffairsNotification" ADD COLUMN IF NOT EXISTS "i18n" JSONB;
