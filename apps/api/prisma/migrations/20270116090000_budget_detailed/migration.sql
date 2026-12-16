-- CreateEnum
CREATE TYPE "BudgetYearStatus" AS ENUM ('DRAFT', 'APPROVED');

-- DropIndex
DROP INDEX "BudgetLine_year_kind_category_key";

-- AlterTable
ALTER TABLE "BudgetLine" ADD COLUMN     "alertLevel" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "ceiling" DECIMAL(14,2),
ADD COLUMN     "unitId" TEXT NOT NULL DEFAULT '';

-- AlterTable
ALTER TABLE "FinanceVoucher" ADD COLUMN     "unitId" TEXT;

-- CreateTable
CREATE TABLE "BudgetYear" (
    "year" INTEGER NOT NULL,
    "status" "BudgetYearStatus" NOT NULL DEFAULT 'DRAFT',
    "alertPercent" INTEGER NOT NULL DEFAULT 80,
    "createdByName" TEXT,
    "approvedByName" TEXT,
    "approvedAt" TIMESTAMP(3),
    "note" TEXT,

    CONSTRAINT "BudgetYear_pkey" PRIMARY KEY ("year")
);

-- CreateTable
CREATE TABLE "BudgetUnit" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "collegeId" TEXT,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "BudgetUnit_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "BudgetUnit_name_key" ON "BudgetUnit"("name");

-- CreateIndex
CREATE UNIQUE INDEX "BudgetLine_year_kind_category_unitId_key" ON "BudgetLine"("year", "kind", "category", "unitId");

