-- CreateEnum
CREATE TYPE "AssetStatus" AS ENUM ('IN_USE', 'MAINTENANCE', 'DISPOSED');

-- CreateTable
CREATE TABLE "Asset" (
    "id" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "category" TEXT NOT NULL,
    "location" TEXT,
    "custodian" TEXT,
    "serialNo" TEXT,
    "quantity" INTEGER NOT NULL DEFAULT 1,
    "unitCost" DECIMAL(14,2) NOT NULL,
    "acquiredAt" TIMESTAMP(3) NOT NULL,
    "usefulLifeYears" INTEGER,
    "status" "AssetStatus" NOT NULL DEFAULT 'IN_USE',
    "disposedAt" TIMESTAMP(3),
    "disposeReason" TEXT,
    "requestNumber" TEXT,
    "note" TEXT,
    "createdByName" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Asset_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "Asset_code_key" ON "Asset"("code");

-- CreateIndex
CREATE INDEX "Asset_category_idx" ON "Asset"("category");

-- CreateIndex
CREATE INDEX "Asset_status_idx" ON "Asset"("status");

