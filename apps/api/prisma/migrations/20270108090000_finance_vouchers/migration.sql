-- CreateEnum
CREATE TYPE "VoucherKind" AS ENUM ('RECEIPT', 'PAYMENT', 'DUE', 'ADVANCE');

-- CreateTable
CREATE TABLE "FinanceParty" (
    "id" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "phone" TEXT,
    "refId" TEXT,
    "note" TEXT,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "FinanceParty_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "FinanceVoucher" (
    "id" TEXT NOT NULL,
    "number" TEXT NOT NULL,
    "kind" "VoucherKind" NOT NULL,
    "partyId" TEXT,
    "partyName" TEXT NOT NULL,
    "category" TEXT NOT NULL,
    "owedBy" TEXT,
    "amount" DECIMAL(14,2) NOT NULL,
    "method" TEXT NOT NULL DEFAULT 'CASH',
    "cashboxId" TEXT,
    "date" TIMESTAMP(3) NOT NULL,
    "description" TEXT NOT NULL,
    "status" "PaymentStatus" NOT NULL DEFAULT 'ACTIVE',
    "voidReason" TEXT,
    "createdById" TEXT,
    "createdByName" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "FinanceVoucher_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "FinanceParty_kind_name_idx" ON "FinanceParty"("kind", "name");

-- CreateIndex
CREATE UNIQUE INDEX "FinanceVoucher_number_key" ON "FinanceVoucher"("number");

-- CreateIndex
CREATE INDEX "FinanceVoucher_partyId_idx" ON "FinanceVoucher"("partyId");

-- CreateIndex
CREATE INDEX "FinanceVoucher_kind_date_idx" ON "FinanceVoucher"("kind", "date");

-- AddForeignKey
ALTER TABLE "FinanceVoucher" ADD CONSTRAINT "FinanceVoucher_partyId_fkey" FOREIGN KEY ("partyId") REFERENCES "FinanceParty"("id") ON DELETE SET NULL ON UPDATE CASCADE;
