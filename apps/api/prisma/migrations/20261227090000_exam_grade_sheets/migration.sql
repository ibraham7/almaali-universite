
-- CreateEnum
CREATE TYPE "GradeSheetStatus" AS ENUM ('DRAFT', 'SUBMITTED', 'DEPT_APPROVED', 'DEAN_APPROVED', 'FINAL_APPROVED', 'PUBLISHED', 'RETURNED');

-- CreateEnum
CREATE TYPE "GradeEntryStatus" AS ENUM ('NORMAL', 'ABSENT', 'DEPRIVED', 'POSTPONED', 'WITHDRAWN');

-- AlterTable
ALTER TABLE "Teacher" ADD COLUMN     "userId" TEXT;

-- AlterTable
ALTER TABLE "CourseResult" ADD COLUMN     "sourceSheetId" TEXT;

-- CreateTable
CREATE TABLE "ExamType" (
    "id" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "nameAr" TEXT NOT NULL,
    "defaultMax" DECIMAL(65,30),
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ExamType_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "GradeSheet" (
    "id" TEXT NOT NULL,
    "sectionId" TEXT NOT NULL,
    "status" "GradeSheetStatus" NOT NULL DEFAULT 'DRAFT',
    "components" JSONB NOT NULL,
    "entryDeadline" TIMESTAMP(3),
    "returnNote" TEXT,
    "submittedById" TEXT,
    "submittedAt" TIMESTAMP(3),
    "publishedAt" TIMESTAMP(3),
    "createdById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "GradeSheet_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "GradeEntry" (
    "id" TEXT NOT NULL,
    "sheetId" TEXT NOT NULL,
    "enrollmentItemId" TEXT NOT NULL,
    "status" "GradeEntryStatus" NOT NULL DEFAULT 'NORMAL',
    "scores" JSONB NOT NULL DEFAULT '{}',
    "total" DECIMAL(65,30),
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "GradeEntry_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "GradeSheetEvent" (
    "id" TEXT NOT NULL,
    "sheetId" TEXT NOT NULL,
    "action" TEXT NOT NULL,
    "fromStatus" "GradeSheetStatus",
    "toStatus" "GradeSheetStatus",
    "userId" TEXT,
    "note" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "GradeSheetEvent_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "ExamType_code_key" ON "ExamType"("code");

-- CreateIndex
CREATE UNIQUE INDEX "GradeSheet_sectionId_key" ON "GradeSheet"("sectionId");

-- CreateIndex
CREATE UNIQUE INDEX "GradeEntry_sheetId_enrollmentItemId_key" ON "GradeEntry"("sheetId", "enrollmentItemId");

-- CreateIndex
CREATE INDEX "GradeSheetEvent_sheetId_createdAt_idx" ON "GradeSheetEvent"("sheetId", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "Teacher_userId_key" ON "Teacher"("userId");

-- AddForeignKey
ALTER TABLE "Teacher" ADD CONSTRAINT "Teacher_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "GradeSheet" ADD CONSTRAINT "GradeSheet_sectionId_fkey" FOREIGN KEY ("sectionId") REFERENCES "CourseSection"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "GradeEntry" ADD CONSTRAINT "GradeEntry_sheetId_fkey" FOREIGN KEY ("sheetId") REFERENCES "GradeSheet"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "GradeEntry" ADD CONSTRAINT "GradeEntry_enrollmentItemId_fkey" FOREIGN KEY ("enrollmentItemId") REFERENCES "EnrollmentItem"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "GradeSheetEvent" ADD CONSTRAINT "GradeSheetEvent_sheetId_fkey" FOREIGN KEY ("sheetId") REFERENCES "GradeSheet"("id") ON DELETE CASCADE ON UPDATE CASCADE;

