-- CreateTable
CREATE TABLE "LibraryItem" (
    "id" TEXT NOT NULL,
    "kind" TEXT NOT NULL DEFAULT 'BOOK',
    "title" TEXT NOT NULL,
    "author" TEXT,
    "publisher" TEXT,
    "year" INTEGER,
    "isbn" TEXT,
    "category" TEXT,
    "callNumber" TEXT,
    "location" TEXT,
    "url" TEXT,
    "summary" TEXT,
    "copies" INTEGER NOT NULL DEFAULT 1,
    "isDigital" BOOLEAN NOT NULL DEFAULT false,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "LibraryItem_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "LibraryLoan" (
    "id" TEXT NOT NULL,
    "itemId" TEXT NOT NULL,
    "studentId" TEXT,
    "userId" TEXT,
    "borrowerName" TEXT NOT NULL,
    "borrowerNo" TEXT,
    "loanedOn" DATE NOT NULL,
    "dueOn" DATE NOT NULL,
    "closedOn" DATE,
    "status" TEXT NOT NULL DEFAULT 'ACTIVE',
    "renewals" INTEGER NOT NULL DEFAULT 0,
    "note" TEXT,
    "issuedByName" TEXT,
    "remindedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "LibraryLoan_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "LibraryRequest" (
    "id" TEXT NOT NULL,
    "itemId" TEXT NOT NULL,
    "studentId" TEXT,
    "userId" TEXT NOT NULL,
    "borrowerName" TEXT NOT NULL,
    "borrowerNo" TEXT,
    "status" TEXT NOT NULL DEFAULT 'PENDING',
    "reply" TEXT,
    "decidedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "LibraryRequest_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "LibraryPolicy" (
    "id" INTEGER NOT NULL DEFAULT 1,
    "studentDays" INTEGER NOT NULL DEFAULT 14,
    "staffDays" INTEGER NOT NULL DEFAULT 30,
    "maxLoans" INTEGER NOT NULL DEFAULT 3,
    "maxRenewals" INTEGER NOT NULL DEFAULT 1,

    CONSTRAINT "LibraryPolicy_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Warehouse" (
    "id" TEXT NOT NULL,
    "nameAr" TEXT NOT NULL,
    "location" TEXT,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Warehouse_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "StoreItem" (
    "id" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "nameAr" TEXT NOT NULL,
    "unit" TEXT NOT NULL,
    "category" TEXT,
    "minQty" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "StoreItem_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "StoreBalance" (
    "warehouseId" TEXT NOT NULL,
    "itemId" TEXT NOT NULL,
    "qty" DECIMAL(12,2) NOT NULL DEFAULT 0,

    CONSTRAINT "StoreBalance_pkey" PRIMARY KEY ("warehouseId","itemId")
);

-- CreateTable
CREATE TABLE "StoreVoucher" (
    "id" TEXT NOT NULL,
    "number" SERIAL NOT NULL,
    "kind" TEXT NOT NULL,
    "warehouseId" TEXT NOT NULL,
    "toWarehouseId" TEXT,
    "date" DATE NOT NULL,
    "party" TEXT,
    "refNo" TEXT,
    "note" TEXT,
    "reversesId" TEXT,
    "requestId" TEXT,
    "createdById" TEXT,
    "createdByName" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "StoreVoucher_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "StoreLine" (
    "id" TEXT NOT NULL,
    "voucherId" TEXT NOT NULL,
    "itemId" TEXT NOT NULL,
    "qty" DECIMAL(12,2) NOT NULL,
    "counted" DECIMAL(12,2),

    CONSTRAINT "StoreLine_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "StoreRequest" (
    "id" TEXT NOT NULL,
    "number" SERIAL NOT NULL,
    "requesterId" TEXT NOT NULL,
    "requesterName" TEXT NOT NULL,
    "purpose" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'PENDING',
    "reply" TEXT,
    "decidedByName" TEXT,
    "decidedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "StoreRequest_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "StoreRequestLine" (
    "id" TEXT NOT NULL,
    "requestId" TEXT NOT NULL,
    "itemId" TEXT NOT NULL,
    "qty" DECIMAL(12,2) NOT NULL,

    CONSTRAINT "StoreRequestLine_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "LibraryItem_title_idx" ON "LibraryItem"("title");

-- CreateIndex
CREATE INDEX "LibraryLoan_itemId_status_idx" ON "LibraryLoan"("itemId", "status");

-- CreateIndex
CREATE INDEX "LibraryLoan_studentId_status_idx" ON "LibraryLoan"("studentId", "status");

-- CreateIndex
CREATE INDEX "LibraryLoan_userId_status_idx" ON "LibraryLoan"("userId", "status");

-- CreateIndex
CREATE INDEX "LibraryRequest_status_idx" ON "LibraryRequest"("status");

-- CreateIndex
CREATE INDEX "LibraryRequest_userId_idx" ON "LibraryRequest"("userId");

-- CreateIndex
CREATE UNIQUE INDEX "Warehouse_nameAr_key" ON "Warehouse"("nameAr");

-- CreateIndex
CREATE UNIQUE INDEX "StoreItem_code_key" ON "StoreItem"("code");

-- CreateIndex
CREATE UNIQUE INDEX "StoreVoucher_number_key" ON "StoreVoucher"("number");

-- CreateIndex
CREATE UNIQUE INDEX "StoreVoucher_reversesId_key" ON "StoreVoucher"("reversesId");

-- CreateIndex
CREATE UNIQUE INDEX "StoreVoucher_requestId_key" ON "StoreVoucher"("requestId");

-- CreateIndex
CREATE INDEX "StoreVoucher_date_idx" ON "StoreVoucher"("date");

-- CreateIndex
CREATE INDEX "StoreLine_itemId_idx" ON "StoreLine"("itemId");

-- CreateIndex
CREATE UNIQUE INDEX "StoreRequest_number_key" ON "StoreRequest"("number");

-- CreateIndex
CREATE INDEX "StoreRequest_requesterId_idx" ON "StoreRequest"("requesterId");

-- CreateIndex
CREATE INDEX "StoreRequest_status_idx" ON "StoreRequest"("status");

-- AddForeignKey
ALTER TABLE "LibraryLoan" ADD CONSTRAINT "LibraryLoan_itemId_fkey" FOREIGN KEY ("itemId") REFERENCES "LibraryItem"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LibraryRequest" ADD CONSTRAINT "LibraryRequest_itemId_fkey" FOREIGN KEY ("itemId") REFERENCES "LibraryItem"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "StoreBalance" ADD CONSTRAINT "StoreBalance_warehouseId_fkey" FOREIGN KEY ("warehouseId") REFERENCES "Warehouse"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "StoreBalance" ADD CONSTRAINT "StoreBalance_itemId_fkey" FOREIGN KEY ("itemId") REFERENCES "StoreItem"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "StoreVoucher" ADD CONSTRAINT "StoreVoucher_warehouseId_fkey" FOREIGN KEY ("warehouseId") REFERENCES "Warehouse"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "StoreVoucher" ADD CONSTRAINT "StoreVoucher_toWarehouseId_fkey" FOREIGN KEY ("toWarehouseId") REFERENCES "Warehouse"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "StoreVoucher" ADD CONSTRAINT "StoreVoucher_reversesId_fkey" FOREIGN KEY ("reversesId") REFERENCES "StoreVoucher"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "StoreVoucher" ADD CONSTRAINT "StoreVoucher_requestId_fkey" FOREIGN KEY ("requestId") REFERENCES "StoreRequest"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "StoreLine" ADD CONSTRAINT "StoreLine_voucherId_fkey" FOREIGN KEY ("voucherId") REFERENCES "StoreVoucher"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "StoreLine" ADD CONSTRAINT "StoreLine_itemId_fkey" FOREIGN KEY ("itemId") REFERENCES "StoreItem"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "StoreRequestLine" ADD CONSTRAINT "StoreRequestLine_requestId_fkey" FOREIGN KEY ("requestId") REFERENCES "StoreRequest"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "StoreRequestLine" ADD CONSTRAINT "StoreRequestLine_itemId_fkey" FOREIGN KEY ("itemId") REFERENCES "StoreItem"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
