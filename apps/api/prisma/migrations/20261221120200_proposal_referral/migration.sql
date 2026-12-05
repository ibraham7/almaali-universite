ALTER TABLE "AcademicSettingProposal"
  ADD COLUMN "referredToRole" TEXT,
  ADD COLUMN "referredToUserId" TEXT,
  ADD COLUMN "referredByUserId" TEXT,
  ADD COLUMN "referredAt" TIMESTAMP(3),
  ADD COLUMN "referralNote" TEXT;
-- المسجّل أصبح اطلاعاً فقط على الإعدادات الأكاديمية: ننقل أي فئة كانت جهة اعتمادها المسجّل إلى مدير النظام.
UPDATE "AcademicApprovalRule" SET "approverRole" = 'SYSTEM_ADMIN' WHERE "approverRole" = 'REGISTRAR';
