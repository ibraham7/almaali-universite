-- قياس يومي لتشغيل النظام: مدة التشغيل وعدد الطلبات ومجموع زمن الاستجابة (بلا أي بيانات مستخدمين).
CREATE TABLE "SystemDay" (
    "day" DATE NOT NULL,
    "firstAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "upSeconds" INTEGER NOT NULL DEFAULT 0,
    "requests" INTEGER NOT NULL DEFAULT 0,
    "totalMs" INTEGER NOT NULL DEFAULT 0,
    "errors" INTEGER NOT NULL DEFAULT 0,
    "quality" JSONB,

    CONSTRAINT "SystemDay_pkey" PRIMARY KEY ("day")
);

-- النسخ الاحتياطي: طلباته ونتائجه.
CREATE TABLE "BackupRun" (
    "id" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'REQUESTED',
    "requestedById" TEXT,
    "requestedByName" TEXT,
    "fileName" TEXT,
    "sizeBytes" BIGINT,
    "note" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "startedAt" TIMESTAMP(3),
    "finishedAt" TIMESTAMP(3),

    CONSTRAINT "BackupRun_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "BackupRun_createdAt_idx" ON "BackupRun"("createdAt");
