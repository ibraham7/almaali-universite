-- المصادقة الثنائية (TOTP). كل الأعمدة اختيارية فلا تتأثر الحسابات الحالية، والكود القديم يعمل على هذا الشكل.
ALTER TABLE "User" ADD COLUMN "mfaSecretEnc" TEXT;
ALTER TABLE "User" ADD COLUMN "mfaEnabledAt" TIMESTAMP(3);
ALTER TABLE "User" ADD COLUMN "mfaLastStep" INTEGER;
ALTER TABLE "User" ADD COLUMN "mfaRecoveryHashes" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[];
