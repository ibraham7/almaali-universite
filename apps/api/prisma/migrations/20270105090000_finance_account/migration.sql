-- CreateEnum
CREATE TYPE "PriceScope" AS ENUM ('UNIVERSITY', 'COLLEGE', 'DEPARTMENT', 'PROGRAM');

-- CreateEnum
CREATE TYPE "ChargeKind" AS ENUM ('TUITION', 'FEE', 'OTHER');

-- CreateEnum
CREATE TYPE "RecordStatus" AS ENUM ('ACTIVE', 'VOIDED');

-- CreateEnum
CREATE TYPE "AdjustmentType" AS ENUM ('EXEMPTION_FULL', 'EXEMPTION_PARTIAL', 'DISCOUNT', 'SETTLEMENT');

-- CreateEnum
CREATE TYPE "AdjustmentStatus" AS ENUM ('PENDING', 'APPLIED', 'REJECTED', 'VOIDED');

-- AlterTable
ALTER TABLE "StudentPayment" ADD COLUMN     "cashboxId" TEXT,
ADD COLUMN     "channel" TEXT NOT NULL DEFAULT 'DIRECT',
ADD COLUMN     "externalRef" TEXT,
ADD COLUMN     "method" TEXT NOT NULL DEFAULT 'CASH',
ADD COLUMN     "provider" TEXT;

-- CreateTable
CREATE TABLE "CreditHourPrice" (
    "id" TEXT NOT NULL,
    "scopeType" "PriceScope" NOT NULL,
    "scopeId" TEXT,
    "levelNumber" INTEGER,
    "pricePerHour" DECIMAL(12,2) NOT NULL,
    "effectiveFrom" DATE NOT NULL,
    "note" TEXT,
    "cancelled" BOOLEAN NOT NULL DEFAULT false,
    "cancelReason" TEXT,
    "createdById" TEXT,
    "cancelledById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "CreditHourPrice_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "StudentCharge" (
    "id" TEXT NOT NULL,
    "studentId" TEXT NOT NULL,
    "semesterId" TEXT NOT NULL,
    "kind" "ChargeKind" NOT NULL,
    "description" TEXT NOT NULL,
    "credits" INTEGER,
    "unitPrice" DECIMAL(12,2),
    "amount" DECIMAL(14,2) NOT NULL,
    "priceId" TEXT,
    "status" "RecordStatus" NOT NULL DEFAULT 'ACTIVE',
    "voidReason" TEXT,
    "createdById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "StudentCharge_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "FinancialAdjustment" (
    "id" TEXT NOT NULL,
    "studentId" TEXT NOT NULL,
    "semesterId" TEXT NOT NULL,
    "type" "AdjustmentType" NOT NULL,
    "amount" DECIMAL(14,2) NOT NULL,
    "percent" DECIMAL(5,2),
    "reason" TEXT NOT NULL,
    "approvedByBody" TEXT NOT NULL,
    "approvalRef" TEXT,
    "approvedAt" DATE NOT NULL,
    "status" "AdjustmentStatus" NOT NULL DEFAULT 'PENDING',
    "requestedById" TEXT,
    "appliedById" TEXT,
    "appliedAt" TIMESTAMP(3),
    "decisionNote" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "FinancialAdjustment_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "FinanceCashbox" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "FinanceCashbox_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "CreditHourPrice_scopeType_scopeId_effectiveFrom_idx" ON "CreditHourPrice"("scopeType", "scopeId", "effectiveFrom");

-- CreateIndex
CREATE INDEX "StudentCharge_studentId_semesterId_idx" ON "StudentCharge"("studentId", "semesterId");

-- CreateIndex
CREATE INDEX "FinancialAdjustment_studentId_semesterId_idx" ON "FinancialAdjustment"("studentId", "semesterId");

-- CreateIndex
CREATE INDEX "FinancialAdjustment_status_idx" ON "FinancialAdjustment"("status");

-- CreateIndex
CREATE UNIQUE INDEX "FinanceCashbox_name_key" ON "FinanceCashbox"("name");
