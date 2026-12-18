-- CreateEnum
CREATE TYPE "UniversityTermStatus" AS ENUM ('DRAFT', 'PREPARING', 'READY', 'OPEN', 'EXAMS', 'GRADING', 'CLOSED', 'ARCHIVED');

-- CreateEnum
CREATE TYPE "CalendarEventType" AS ENUM ('REGISTRATION', 'ADD_DROP', 'TEACHING', 'MIDTERM_EXAMS', 'FINAL_EXAMS', 'GRADE_ENTRY', 'RESULTS', 'HOLIDAY', 'ACTIVITY', 'OTHER');

-- CreateEnum
CREATE TYPE "CalendarNotifyTiming" AS ENUM ('BEFORE_START', 'AT_START', 'BEFORE_END', 'AT_END');

-- CreateTable
CREATE TABLE "UniversityTerm" (
    "id" TEXT NOT NULL,
    "nameAr" TEXT NOT NULL,
    "yearLabel" TEXT NOT NULL,
    "term" "AcademicTerm" NOT NULL,
    "startDate" DATE NOT NULL,
    "endDate" DATE NOT NULL,
    "status" "UniversityTermStatus" NOT NULL DEFAULT 'DRAFT',
    "note" TEXT,
    "closedAt" TIMESTAMP(3),
    "closedById" TEXT,
    "closeNote" TEXT,
    "archivedAt" TIMESTAMP(3),
    "archivedById" TEXT,
    "archive" JSONB,
    "createdById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "UniversityTerm_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "UniversityTermSemester" (
    "termId" TEXT NOT NULL,
    "semesterId" TEXT NOT NULL,

    CONSTRAINT "UniversityTermSemester_pkey" PRIMARY KEY ("termId","semesterId")
);

-- CreateTable
CREATE TABLE "CalendarEvent" (
    "id" TEXT NOT NULL,
    "termId" TEXT NOT NULL,
    "type" "CalendarEventType" NOT NULL,
    "title" TEXT NOT NULL,
    "description" TEXT,
    "startAt" TIMESTAMP(3) NOT NULL,
    "endAt" TIMESTAMP(3) NOT NULL,
    "scope" "AcademicSettingScope" NOT NULL DEFAULT 'UNIVERSITY',
    "scopeId" TEXT NOT NULL DEFAULT '',
    "isCancelled" BOOLEAN NOT NULL DEFAULT false,
    "cancelReason" TEXT,
    "originalEndAt" TIMESTAMP(3),
    "extendedCount" INTEGER NOT NULL DEFAULT 0,
    "createdById" TEXT,
    "updatedById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "CalendarEvent_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CalendarEventPolicy" (
    "type" "CalendarEventType" NOT NULL,
    "createRoleIds" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "updateRoleIds" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "cancelRoleIds" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "updatedById" TEXT,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "CalendarEventPolicy_pkey" PRIMARY KEY ("type")
);

-- CreateTable
CREATE TABLE "CalendarNotificationRule" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "eventType" "CalendarEventType",
    "title" TEXT NOT NULL,
    "body" TEXT,
    "audiences" TEXT[],
    "timing" "CalendarNotifyTiming" NOT NULL,
    "offsetDays" INTEGER NOT NULL DEFAULT 0,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "CalendarNotificationRule_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "UniversityTerm_status_idx" ON "UniversityTerm"("status");

-- CreateIndex
CREATE UNIQUE INDEX "UniversityTerm_yearLabel_term_key" ON "UniversityTerm"("yearLabel", "term");

-- CreateIndex
CREATE INDEX "UniversityTermSemester_semesterId_idx" ON "UniversityTermSemester"("semesterId");

-- CreateIndex
CREATE INDEX "CalendarEvent_termId_idx" ON "CalendarEvent"("termId");

-- CreateIndex
CREATE INDEX "CalendarEvent_startAt_idx" ON "CalendarEvent"("startAt");

-- CreateIndex
CREATE INDEX "CalendarEvent_endAt_idx" ON "CalendarEvent"("endAt");

-- AddForeignKey
ALTER TABLE "UniversityTermSemester" ADD CONSTRAINT "UniversityTermSemester_termId_fkey" FOREIGN KEY ("termId") REFERENCES "UniversityTerm"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "UniversityTermSemester" ADD CONSTRAINT "UniversityTermSemester_semesterId_fkey" FOREIGN KEY ("semesterId") REFERENCES "Semester"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CalendarEvent" ADD CONSTRAINT "CalendarEvent_termId_fkey" FOREIGN KEY ("termId") REFERENCES "UniversityTerm"("id") ON DELETE CASCADE ON UPDATE CASCADE;
