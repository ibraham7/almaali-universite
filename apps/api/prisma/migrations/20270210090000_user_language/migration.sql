-- لغة واجهة المستخدم (ar أو en). تؤثر على العرض فقط، ولا علاقة لها بالبيانات أو الصلاحيات.
ALTER TABLE "User" ADD COLUMN IF NOT EXISTS "language" TEXT NOT NULL DEFAULT 'ar';
