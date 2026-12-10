-- CreateEnum
CREATE TYPE "ExamSessionStatus" AS ENUM ('DRAFT', 'PUBLISHED', 'CANCELLED');

-- CreateTable
CREATE TABLE "ExamSession" (
    "id" TEXT NOT NULL,
    "courseId" TEXT NOT NULL,
    "semesterId" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "date" DATE NOT NULL,
    "startTime" TEXT NOT NULL,
    "endTime" TEXT NOT NULL,
    "status" "ExamSessionStatus" NOT NULL DEFAULT 'DRAFT',
    "note" TEXT,
    "createdById" TEXT,
    "publishedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ExamSession_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ExamSessionRoom" (
    "id" TEXT NOT NULL,
    "sessionId" TEXT NOT NULL,
    "classroomId" TEXT NOT NULL,

    CONSTRAINT "ExamSessionRoom_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ExamSeat" (
    "id" TEXT NOT NULL,
    "sessionId" TEXT NOT NULL,
    "enrollmentItemId" TEXT NOT NULL,
    "classroomId" TEXT NOT NULL,
    "seatNumber" INTEGER NOT NULL,

    CONSTRAINT "ExamSeat_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "ExamSession_semesterId_idx" ON "ExamSession"("semesterId");

-- CreateIndex
CREATE INDEX "ExamSession_date_idx" ON "ExamSession"("date");

-- CreateIndex
CREATE UNIQUE INDEX "ExamSession_courseId_semesterId_title_key" ON "ExamSession"("courseId", "semesterId", "title");

-- CreateIndex
CREATE UNIQUE INDEX "ExamSessionRoom_sessionId_classroomId_key" ON "ExamSessionRoom"("sessionId", "classroomId");

-- CreateIndex
CREATE UNIQUE INDEX "ExamSeat_sessionId_enrollmentItemId_key" ON "ExamSeat"("sessionId", "enrollmentItemId");

-- CreateIndex
CREATE UNIQUE INDEX "ExamSeat_sessionId_classroomId_seatNumber_key" ON "ExamSeat"("sessionId", "classroomId", "seatNumber");

-- AddForeignKey
ALTER TABLE "ExamSessionRoom" ADD CONSTRAINT "ExamSessionRoom_sessionId_fkey" FOREIGN KEY ("sessionId") REFERENCES "ExamSession"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ExamSessionRoom" ADD CONSTRAINT "ExamSessionRoom_classroomId_fkey" FOREIGN KEY ("classroomId") REFERENCES "Classroom"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ExamSeat" ADD CONSTRAINT "ExamSeat_sessionId_fkey" FOREIGN KEY ("sessionId") REFERENCES "ExamSession"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ExamSeat" ADD CONSTRAINT "ExamSeat_classroomId_fkey" FOREIGN KEY ("classroomId") REFERENCES "Classroom"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

