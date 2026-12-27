-- أقسام المكتبة: التصنيف والنسخ والحجوزات والمستفيدون والجرد والغرامات والإعلانات.
-- AlterTable
ALTER TABLE "LibraryItem" ADD COLUMN     "access" TEXT NOT NULL DEFAULT 'OPEN',
ADD COLUMN     "categoryId" TEXT,
ADD COLUMN     "keywords" TEXT,
ADD COLUMN     "lendable" BOOLEAN NOT NULL DEFAULT true;

-- AlterTable
ALTER TABLE "LibraryLoan" ADD COLUMN     "borrowerType" TEXT NOT NULL DEFAULT 'STUDENT',
ADD COLUMN     "copyId" TEXT;

-- AlterTable
ALTER TABLE "LibraryPolicy" ADD COLUMN     "blockFines" BOOLEAN NOT NULL DEFAULT true,
ADD COLUMN     "facultyDays" INTEGER NOT NULL DEFAULT 30,
ADD COLUMN     "facultyMax" INTEGER NOT NULL DEFAULT 3,
ADD COLUMN     "finePerDay" DECIMAL(12,2) NOT NULL DEFAULT 0,
ADD COLUMN     "finesOn" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "holdDays" INTEGER NOT NULL DEFAULT 3,
ADD COLUMN     "selfRenew" BOOLEAN NOT NULL DEFAULT true,
ADD COLUMN     "staffMax" INTEGER NOT NULL DEFAULT 3;

-- AlterTable
ALTER TABLE "LibraryRequest" ADD COLUMN     "accessUntil" DATE,
ADD COLUMN     "copyId" TEXT,
ADD COLUMN     "decidedBy" TEXT,
ADD COLUMN     "holdUntil" DATE,
ADD COLUMN     "kind" TEXT NOT NULL DEFAULT 'BORROW',
ADD COLUMN     "loanId" TEXT,
ADD COLUMN     "note" TEXT;

-- CreateTable
CREATE TABLE "LibraryCategory" (
    "id" TEXT NOT NULL,
    "nameAr" TEXT NOT NULL,
    "code" TEXT,
    "parentId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "LibraryCategory_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "LibraryTerm" (
    "id" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "nameAr" TEXT NOT NULL,
    "note" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "LibraryTerm_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "LibraryCopy" (
    "id" TEXT NOT NULL,
    "no" SERIAL NOT NULL,
    "barcode" TEXT,
    "itemId" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'AVAILABLE',
    "shelf" TEXT,
    "note" TEXT,
    "seenOn" DATE,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "LibraryCopy_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "LibraryCopyMove" (
    "id" TEXT NOT NULL,
    "copyId" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "note" TEXT,
    "byName" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "LibraryCopyMove_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "LibraryFine" (
    "id" TEXT NOT NULL,
    "loanId" TEXT NOT NULL,
    "studentId" TEXT,
    "userId" TEXT,
    "borrowerName" TEXT NOT NULL,
    "borrowerNo" TEXT,
    "reason" TEXT NOT NULL,
    "days" INTEGER NOT NULL DEFAULT 0,
    "amount" DECIMAL(12,2) NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'UNPAID',
    "note" TEXT,
    "settledAt" TIMESTAMP(3),
    "settledName" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "LibraryFine_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "LibraryBlock" (
    "id" TEXT NOT NULL,
    "studentId" TEXT,
    "userId" TEXT,
    "reason" TEXT NOT NULL,
    "until" DATE,
    "byName" TEXT,
    "liftedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "LibraryBlock_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "LibraryStocktake" (
    "id" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "categoryId" TEXT,
    "shelf" TEXT,
    "scopeLabel" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'OPEN',
    "result" JSONB,
    "byName" TEXT,
    "closedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "LibraryStocktake_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "LibraryStocktakeLine" (
    "id" TEXT NOT NULL,
    "stocktakeId" TEXT NOT NULL,
    "copyId" TEXT NOT NULL,
    "damaged" BOOLEAN NOT NULL DEFAULT false,
    "shelf" TEXT,
    "byName" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "LibraryStocktakeLine_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "LibraryNotice" (
    "id" TEXT NOT NULL,
    "kind" TEXT NOT NULL DEFAULT 'NOTICE',
    "title" TEXT NOT NULL,
    "body" TEXT,
    "onDate" DATE NOT NULL,
    "atTime" TEXT,
    "place" TEXT,
    "audience" TEXT NOT NULL DEFAULT 'ALL',
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "byName" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "LibraryNotice_pkey" PRIMARY KEY ("id")
);

-- نقل البيانات الموجودة: التصنيفات النصية تصير قائمة، وعدد النسخ يصير نسخاً مرقّمة.
INSERT INTO "LibraryCategory" ("id","nameAr")
SELECT gen_random_uuid(), c FROM (SELECT DISTINCT btrim("category") AS c FROM "LibraryItem" WHERE btrim(coalesce("category", '')) <> '') x ORDER BY c;
UPDATE "LibraryItem" i SET "categoryId" = c."id" FROM "LibraryCategory" c WHERE btrim(i."category") = c."nameAr";

INSERT INTO "LibraryCopy" ("id","itemId","createdAt")
SELECT gen_random_uuid(), i."id", i."createdAt" FROM "LibraryItem" i
CROSS JOIN LATERAL generate_series(1, greatest(i."copies", (SELECT count(*)::int FROM "LibraryLoan" l WHERE l."itemId" = i."id" AND l."status" = 'ACTIVE'))) n
WHERE NOT i."isDigital" ORDER BY i."createdAt", i."title", n;

-- كل إعارة مفتوحة تُربط بنسخة.
WITH l AS (SELECT "id", "itemId", row_number() OVER (PARTITION BY "itemId" ORDER BY "createdAt", "id") AS n FROM "LibraryLoan" WHERE "status" = 'ACTIVE'),
     c AS (SELECT "id", "itemId", row_number() OVER (PARTITION BY "itemId" ORDER BY "no") AS n FROM "LibraryCopy")
UPDATE "LibraryLoan" x SET "copyId" = c."id" FROM l JOIN c ON c."itemId" = l."itemId" AND c.n = l.n WHERE x."id" = l."id";
UPDATE "LibraryCopy" SET "status" = 'LOANED' WHERE "id" IN (SELECT "copyId" FROM "LibraryLoan" WHERE "status" = 'ACTIVE' AND "copyId" IS NOT NULL);
INSERT INTO "LibraryCopyMove" ("id","copyId","kind","createdAt") SELECT gen_random_uuid(), "id", 'ADDED', "createdAt" FROM "LibraryCopy";
INSERT INTO "LibraryCopyMove" ("id","copyId","kind","note","byName","createdAt") SELECT gen_random_uuid(), "copyId", 'LOANED', "borrowerName", "issuedByName", "createdAt" FROM "LibraryLoan" WHERE "copyId" IS NOT NULL;

UPDATE "LibraryLoan" SET "borrowerType" = CASE WHEN "userId" IN (SELECT "userId" FROM "Teacher" WHERE "userId" IS NOT NULL) THEN 'FACULTY' ELSE 'STAFF' END WHERE "studentId" IS NULL;
UPDATE "LibraryPolicy" SET "facultyDays" = "staffDays", "facultyMax" = "maxLoans", "staffMax" = "maxLoans";

ALTER TABLE "LibraryItem" DROP COLUMN "category", DROP COLUMN "copies";

-- CreateIndex
CREATE UNIQUE INDEX "LibraryTerm_kind_nameAr_key" ON "LibraryTerm"("kind", "nameAr");

-- CreateIndex
CREATE UNIQUE INDEX "LibraryCopy_no_key" ON "LibraryCopy"("no");

-- CreateIndex
CREATE UNIQUE INDEX "LibraryCopy_barcode_key" ON "LibraryCopy"("barcode");

-- CreateIndex
CREATE INDEX "LibraryCopy_itemId_status_idx" ON "LibraryCopy"("itemId", "status");

-- CreateIndex
CREATE INDEX "LibraryCopy_status_idx" ON "LibraryCopy"("status");

-- CreateIndex
CREATE INDEX "LibraryCopyMove_copyId_createdAt_idx" ON "LibraryCopyMove"("copyId", "createdAt");

-- CreateIndex
CREATE INDEX "LibraryFine_status_idx" ON "LibraryFine"("status");

-- CreateIndex
CREATE INDEX "LibraryFine_studentId_idx" ON "LibraryFine"("studentId");

-- CreateIndex
CREATE INDEX "LibraryFine_userId_idx" ON "LibraryFine"("userId");

-- CreateIndex
CREATE INDEX "LibraryBlock_studentId_idx" ON "LibraryBlock"("studentId");

-- CreateIndex
CREATE INDEX "LibraryBlock_userId_idx" ON "LibraryBlock"("userId");

-- CreateIndex
CREATE UNIQUE INDEX "LibraryStocktakeLine_stocktakeId_copyId_key" ON "LibraryStocktakeLine"("stocktakeId", "copyId");

-- CreateIndex
CREATE INDEX "LibraryNotice_onDate_idx" ON "LibraryNotice"("onDate");

-- CreateIndex
CREATE INDEX "LibraryItem_categoryId_idx" ON "LibraryItem"("categoryId");

-- CreateIndex
CREATE INDEX "LibraryLoan_loanedOn_idx" ON "LibraryLoan"("loanedOn");

-- CreateIndex
CREATE INDEX "LibraryLoan_closedOn_idx" ON "LibraryLoan"("closedOn");

-- AddForeignKey
ALTER TABLE "LibraryItem" ADD CONSTRAINT "LibraryItem_categoryId_fkey" FOREIGN KEY ("categoryId") REFERENCES "LibraryCategory"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LibraryCategory" ADD CONSTRAINT "LibraryCategory_parentId_fkey" FOREIGN KEY ("parentId") REFERENCES "LibraryCategory"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LibraryCopy" ADD CONSTRAINT "LibraryCopy_itemId_fkey" FOREIGN KEY ("itemId") REFERENCES "LibraryItem"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LibraryCopyMove" ADD CONSTRAINT "LibraryCopyMove_copyId_fkey" FOREIGN KEY ("copyId") REFERENCES "LibraryCopy"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LibraryLoan" ADD CONSTRAINT "LibraryLoan_copyId_fkey" FOREIGN KEY ("copyId") REFERENCES "LibraryCopy"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LibraryRequest" ADD CONSTRAINT "LibraryRequest_loanId_fkey" FOREIGN KEY ("loanId") REFERENCES "LibraryLoan"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LibraryRequest" ADD CONSTRAINT "LibraryRequest_copyId_fkey" FOREIGN KEY ("copyId") REFERENCES "LibraryCopy"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LibraryFine" ADD CONSTRAINT "LibraryFine_loanId_fkey" FOREIGN KEY ("loanId") REFERENCES "LibraryLoan"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LibraryStocktakeLine" ADD CONSTRAINT "LibraryStocktakeLine_stocktakeId_fkey" FOREIGN KEY ("stocktakeId") REFERENCES "LibraryStocktake"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LibraryStocktakeLine" ADD CONSTRAINT "LibraryStocktakeLine_copyId_fkey" FOREIGN KEY ("copyId") REFERENCES "LibraryCopy"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- صلاحيات أقسام المكتبة الجديدة. من كان يدير الفهرس (ومعه سياسة الإعارة) يحتفظ بعمله كاملاً.
INSERT INTO "Permission" ("id","key","nameAr","description","module","page","action","isSensitive","isEnforced","isActive","createdAt","updatedAt") VALUES
  (gen_random_uuid(), 'library.inventory.manage', 'الجرد وإدارة النسخ', 'النسخ وأرقامها ومواقعها وحركتها، والمفقود والتالف، وجلسات الجرد.', 'library', 'inventory', 'MANAGE', false, true, true, now(), now()),
  (gen_random_uuid(), 'library.reports.view', 'تقارير المكتبة', 'تقارير المقتنيات والإعارات والإرجاعات والأكثر والأقل استخداماً.', 'library', 'reports', 'VIEW', false, true, true, now(), now()),
  (gen_random_uuid(), 'library.settings.manage', 'إعدادات المكتبة', 'مدد الإعارة وحدودها والتجديد والحجز والغرامات.', 'library', 'settings', 'MANAGE', false, true, true, now(), now())
ON CONFLICT ("key") DO NOTHING;

INSERT INTO "JobRolePermission" ("jobRoleId","permissionId")
SELECT DISTINCT rp."jobRoleId", n."id" FROM "JobRolePermission" rp JOIN "Permission" o ON o."id" = rp."permissionId"
JOIN "Permission" n ON (o."key" = 'library.catalog.manage' AND n."key" IN ('library.inventory.manage', 'library.reports.view', 'library.settings.manage')) OR (o."key" = 'library.loans.manage' AND n."key" = 'library.reports.view')
ON CONFLICT DO NOTHING;
INSERT INTO "UserPermissionOverride" ("id","userId","permissionId","effect","scopeType","scopeId","reason","expiresAt","isActive","grantedById","createdAt")
SELECT gen_random_uuid(), x."userId", n."id", x."effect", x."scopeType", x."scopeId", x."reason", x."expiresAt", x."isActive", x."grantedById", now()
FROM "UserPermissionOverride" x JOIN "Permission" o ON o."id" = x."permissionId" AND o."key" = 'library.catalog.manage'
JOIN "Permission" n ON n."key" IN ('library.inventory.manage', 'library.reports.view', 'library.settings.manage') WHERE x."isActive";
