-- دورة اعتماد الإعدادات الأكاديمية (إضافية فقط: جداول جديدة، ولا تمس نسخ الإعدادات الحالية).
CREATE TYPE "AcademicProposalStatus" AS ENUM ('PENDING', 'APPROVED', 'REJECTED');

CREATE TABLE "AcademicSettingProposal" (
  "id" TEXT NOT NULL,
  "key" TEXT NOT NULL,
  "scope" "AcademicSettingScope" NOT NULL DEFAULT 'UNIVERSITY',
  "scopeId" TEXT NOT NULL DEFAULT '',
  "value" JSONB NOT NULL,
  "effectiveFrom" DATE NOT NULL,
  "reason" TEXT NOT NULL,
  "status" "AcademicProposalStatus" NOT NULL DEFAULT 'PENDING',
  "proposedByUserId" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "decidedByUserId" TEXT,
  "decidedAt" TIMESTAMP(3),
  "decisionNote" TEXT,
  "valueId" TEXT,
  CONSTRAINT "AcademicSettingProposal_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "AcademicSettingProposal_status_createdAt_idx" ON "AcademicSettingProposal"("status", "createdAt");
CREATE INDEX "AcademicSettingProposal_key_idx" ON "AcademicSettingProposal"("key");
-- لا اقتراحان معلّقان لنفس الإعداد والنطاق وتاريخ السريان.
CREATE UNIQUE INDEX "AcademicSettingProposal_pending_unique" ON "AcademicSettingProposal"("key", "scope", "scopeId", "effectiveFrom") WHERE "status" = 'PENDING';

CREATE TABLE "AcademicApprovalRule" (
  "groupId" TEXT NOT NULL,
  "approverRole" TEXT NOT NULL,
  "updatedByUserId" TEXT,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "AcademicApprovalRule_pkey" PRIMARY KEY ("groupId")
);
