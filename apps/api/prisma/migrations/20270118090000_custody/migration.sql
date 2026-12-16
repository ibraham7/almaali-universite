-- CreateEnum
CREATE TYPE "CustodyKind" AS ENUM ('CASH', 'PURCHASE');

-- CreateEnum
CREATE TYPE "CustodyStatus" AS ENUM ('OPEN', 'SETTLED', 'CANCELLED');

-- CreateTable
CREATE TABLE "Custody" (
    "id" TEXT NOT NULL,
    "number" TEXT NOT NULL,
    "kind" "CustodyKind" NOT NULL,
    "partyId" TEXT NOT NULL,
    "partyName" TEXT NOT NULL,
    "purpose" TEXT NOT NULL,
    "amount" DECIMAL(14,2) NOT NULL,
    "issuedAt" TIMESTAMP(3) NOT NULL,
    "dueDate" TIMESTAMP(3) NOT NULL,
    "status" "CustodyStatus" NOT NULL DEFAULT 'OPEN',
    "issueVoucherNumber" TEXT,
    "spent" DECIMAL(14,2) NOT NULL DEFAULT 0,
    "returned" DECIMAL(14,2) NOT NULL DEFAULT 0,
    "shortage" DECIMAL(14,2) NOT NULL DEFAULT 0,
    "overspend" DECIMAL(14,2) NOT NULL DEFAULT 0,
    "settledAt" TIMESTAMP(3),
    "settledByName" TEXT,
    "settleNote" TEXT,
    "alertKey" TEXT,
    "createdById" TEXT,
    "createdByName" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Custody_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "Custody_number_key" ON "Custody"("number");

-- CreateIndex
CREATE INDEX "Custody_status_dueDate_idx" ON "Custody"("status", "dueDate");

-- CreateIndex
CREATE INDEX "Custody_partyId_idx" ON "Custody"("partyId");

