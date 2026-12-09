-- تنبيهات المهل المتصاعدة: مستوى التنبيه، ومفتاح يمنع تكرار نفس المستوى لنفس (الكيان، المستخدم).
-- أعمدة جديدة فارغة وفهرس فريد (القيم الفارغة لا تتعارض في PostgreSQL): لا تغيير على الإشعارات القائمة، والجدول محمي أصلًا من الحذف بالـ triggers.
ALTER TABLE "AffairsNotification" ADD COLUMN "level" TEXT;
ALTER TABLE "AffairsNotification" ADD COLUMN "dedupeKey" TEXT;
CREATE UNIQUE INDEX "AffairsNotification_userId_dedupeKey_key" ON "AffairsNotification"("userId", "dedupeKey");
CREATE INDEX "AffairsNotification_userId_createdAt_idx" ON "AffairsNotification"("userId", "createdAt");
