-- تصنيف الكلية (نظرية/تطبيقية) ونطاق إعدادات جديد بحسب هذا التصنيف. إضافي فقط: الكليات الحالية بلا تصنيف حتى تحدده الجامعة.
CREATE TYPE "CollegeType" AS ENUM ('THEORETICAL', 'APPLIED');
ALTER TABLE "College" ADD COLUMN "type" "CollegeType";
ALTER TYPE "AcademicSettingScope" ADD VALUE IF NOT EXISTS 'COLLEGE_TYPE';
