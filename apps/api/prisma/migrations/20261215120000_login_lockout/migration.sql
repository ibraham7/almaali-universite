-- قفل مؤقت للحساب بعد محاولات دخول فاشلة متتالية (حماية من تخمين كلمات السر).
ALTER TABLE "User" ADD COLUMN "failedLoginCount" INTEGER NOT NULL DEFAULT 0;
ALTER TABLE "User" ADD COLUMN "lockedUntil" TIMESTAMP(3);
