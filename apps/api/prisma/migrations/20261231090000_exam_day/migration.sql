-- CreateEnum
CREATE TYPE "InvigilatorRole" AS ENUM ('HEAD', 'INVIGILATOR');

-- CreateEnum
CREATE TYPE "ExamAttendanceStatus" AS ENUM ('PRESENT', 'ABSENT');

-- CreateEnum
CREATE TYPE "ExamIncidentType" AS ENUM ('CHEATING', 'ILLNESS', 'DISRUPTION', 'ID_ISSUE', 'OTHER');

-- CreateTable
CREATE TABLE "ExamInvigilator" (
    "id" TEXT NOT NULL,
    "sessionId" TEXT NOT NULL,
    "classroomId" TEXT NOT NULL,
    "teacherId" TEXT NOT NULL,
    "role" "InvigilatorRole" NOT NULL DEFAULT 'INVIGILATOR',
    "assignedById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ExamInvigilator_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ExamAttendance" (
    "id" TEXT NOT NULL,
    "sessionId" TEXT NOT NULL,
    "enrollmentItemId" TEXT NOT NULL,
    "status" "ExamAttendanceStatus" NOT NULL,
    "note" TEXT,
    "recordedById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ExamAttendance_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ExamIncident" (
    "id" TEXT NOT NULL,
    "sessionId" TEXT NOT NULL,
    "classroomId" TEXT,
    "enrollmentItemId" TEXT,
    "type" "ExamIncidentType" NOT NULL,
    "description" TEXT NOT NULL,
    "reportedById" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ExamIncident_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "ExamInvigilator_teacherId_idx" ON "ExamInvigilator"("teacherId");

-- CreateIndex
CREATE UNIQUE INDEX "ExamInvigilator_sessionId_teacherId_key" ON "ExamInvigilator"("sessionId", "teacherId");

-- CreateIndex
CREATE UNIQUE INDEX "ExamAttendance_sessionId_enrollmentItemId_key" ON "ExamAttendance"("sessionId", "enrollmentItemId");

-- CreateIndex
CREATE INDEX "ExamIncident_sessionId_idx" ON "ExamIncident"("sessionId");

-- AddForeignKey
ALTER TABLE "ExamInvigilator" ADD CONSTRAINT "ExamInvigilator_sessionId_fkey" FOREIGN KEY ("sessionId") REFERENCES "ExamSession"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ExamInvigilator" ADD CONSTRAINT "ExamInvigilator_classroomId_fkey" FOREIGN KEY ("classroomId") REFERENCES "Classroom"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ExamInvigilator" ADD CONSTRAINT "ExamInvigilator_teacherId_fkey" FOREIGN KEY ("teacherId") REFERENCES "Teacher"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ExamIncident" ADD CONSTRAINT "ExamIncident_sessionId_fkey" FOREIGN KEY ("sessionId") REFERENCES "ExamSession"("id") ON DELETE CASCADE ON UPDATE CASCADE;

