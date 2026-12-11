-- CreateEnum
CREATE TYPE "EligibilityOverride" AS ENUM ('ALLOW', 'DENY');

-- CreateTable
CREATE TABLE "ExamEligibility" (
    "id" TEXT NOT NULL,
    "enrollmentItemId" TEXT NOT NULL,
    "absencePercent" DECIMAL(65,30),
    "override" "EligibilityOverride",
    "overrideReason" TEXT,
    "updatedById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ExamEligibility_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "StudentFinancialHold" (
    "id" TEXT NOT NULL,
    "studentId" TEXT NOT NULL,
    "semesterId" TEXT NOT NULL,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "reason" TEXT NOT NULL,
    "setById" TEXT,
    "liftedById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "StudentFinancialHold_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "ExamEligibility_enrollmentItemId_key" ON "ExamEligibility"("enrollmentItemId");

-- CreateIndex
CREATE UNIQUE INDEX "StudentFinancialHold_studentId_semesterId_key" ON "StudentFinancialHold"("studentId", "semesterId");

