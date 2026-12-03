-- الإعدادات الأكاديمية بنسخ مؤرخة: كل تعديل صف جديد، ولا يُعدَّل صف سابق ولا يُحذف (حفظ الأثر التاريخي).
CREATE TYPE "AcademicSettingScope" AS ENUM ('UNIVERSITY', 'COLLEGE', 'PROGRAM');

CREATE TABLE "AcademicSettingValue" (
  "id" TEXT NOT NULL,
  "key" TEXT NOT NULL,
  "scope" "AcademicSettingScope" NOT NULL DEFAULT 'UNIVERSITY',
  "scopeId" TEXT NOT NULL DEFAULT '',
  "value" JSONB NOT NULL,
  "effectiveFrom" DATE NOT NULL,
  "reason" TEXT NOT NULL,
  "createdByUserId" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "AcademicSettingValue_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "AcademicSettingValue_key_scope_scopeId_effectiveFrom_key" ON "AcademicSettingValue"("key", "scope", "scopeId", "effectiveFrom");
CREATE INDEX "AcademicSettingValue_key_effectiveFrom_idx" ON "AcademicSettingValue"("key", "effectiveFrom");

CREATE OR REPLACE FUNCTION prevent_academic_setting_change() RETURNS trigger AS $$
BEGIN
  RAISE EXCEPTION 'نسخ الإعدادات الأكاديمية لا تُعدَّل ولا تُحذف؛ أضف نسخة جديدة بدلاً منها.';
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER immutable_academic_setting BEFORE UPDATE OR DELETE ON "AcademicSettingValue" FOR EACH ROW EXECUTE FUNCTION prevent_academic_setting_change();
