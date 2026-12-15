-- CreateEnum
CREATE TYPE "PaymentStatus" AS ENUM ('ACTIVE', 'VOIDED');

-- CreateTable
CREATE TABLE "SemesterInstallment" (
    "id" TEXT NOT NULL,
    "semesterId" TEXT NOT NULL,
    "number" INTEGER NOT NULL,
    "minAmount" DECIMAL(14,2) NOT NULL,
    "maxAmount" DECIMAL(14,2) NOT NULL,
    "dueDate" DATE NOT NULL,
    "requiredForRegistration" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "SemesterInstallment_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "SemesterInstallment_semesterId_number_key" ON "SemesterInstallment"("semesterId", "number");

CREATE TABLE "StudentPayment" (
    "id" TEXT NOT NULL,
    "studentId" TEXT NOT NULL,
    "semesterId" TEXT NOT NULL,
    "installmentNo" INTEGER NOT NULL,
    "amount" DECIMAL(14,2) NOT NULL,
    "paidAt" TIMESTAMP(3) NOT NULL,
    "receiptNo" TEXT,
    "note" TEXT,
    "late" BOOLEAN NOT NULL DEFAULT false,
    "status" "PaymentStatus" NOT NULL DEFAULT 'ACTIVE',
    "recordedById" TEXT,
    "voidedById" TEXT,
    "voidReason" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "StudentPayment_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "StudentPayment_studentId_semesterId_idx" ON "StudentPayment"("studentId", "semesterId");
CREATE INDEX "StudentPayment_semesterId_installmentNo_status_idx" ON "StudentPayment"("semesterId", "installmentNo", "status");
