-- بُعد «الفصل» (الأول/الثاني/الصيفي) للإعدادات التي تختلف بين الفصول. إضافي فقط: كل النسخ الحالية تصير «كل الفصول».
CREATE TYPE "AcademicTerm" AS ENUM ('ALL', 'FIRST', 'SECOND', 'SUMMER');

ALTER TABLE "AcademicSettingValue" ADD COLUMN "term" "AcademicTerm" NOT NULL DEFAULT 'ALL';
ALTER TABLE "AcademicSettingProposal" ADD COLUMN "term" "AcademicTerm" NOT NULL DEFAULT 'ALL';

DROP INDEX "AcademicSettingValue_key_scope_scopeId_effectiveFrom_key";
CREATE UNIQUE INDEX "AcademicSettingValue_key_scope_scopeId_term_effectiveFrom_key" ON "AcademicSettingValue"("key", "scope", "scopeId", "term", "effectiveFrom");

DROP INDEX "AcademicSettingProposal_pending_unique";
CREATE UNIQUE INDEX "AcademicSettingProposal_pending_unique" ON "AcademicSettingProposal"("key", "scope", "scopeId", "term", "effectiveFrom") WHERE "status" = 'PENDING';
