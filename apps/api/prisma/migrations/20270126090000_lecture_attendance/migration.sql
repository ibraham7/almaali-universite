-- CreateEnum
CREATE TYPE "LectureMarkStatus" AS ENUM ('PRESENT', 'LATE', 'ABSENT', 'EXCUSED');

-- CreateTable
CREATE TABLE "Lecture" (
    "id" TEXT NOT NULL,
    "sectionId" TEXT NOT NULL,
    "date" DATE NOT NULL,
    "startTime" TEXT NOT NULL,
    "endTime" TEXT NOT NULL,
    "topic" TEXT,
    "recordedById" TEXT,
    "recordedByName" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Lecture_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "LectureMark" (
    "lectureId" TEXT NOT NULL,
    "enrollmentItemId" TEXT NOT NULL,
    "status" "LectureMarkStatus" NOT NULL,

    CONSTRAINT "LectureMark_pkey" PRIMARY KEY ("lectureId","enrollmentItemId")
);

-- CreateIndex
CREATE UNIQUE INDEX "Lecture_sectionId_date_startTime_key" ON "Lecture"("sectionId", "date", "startTime");

-- CreateIndex
CREATE INDEX "LectureMark_enrollmentItemId_idx" ON "LectureMark"("enrollmentItemId");

-- AddForeignKey
ALTER TABLE "Lecture" ADD CONSTRAINT "Lecture_sectionId_fkey" FOREIGN KEY ("sectionId") REFERENCES "CourseSection"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LectureMark" ADD CONSTRAINT "LectureMark_lectureId_fkey" FOREIGN KEY ("lectureId") REFERENCES "Lecture"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LectureMark" ADD CONSTRAINT "LectureMark_enrollmentItemId_fkey" FOREIGN KEY ("enrollmentItemId") REFERENCES "EnrollmentItem"("id") ON DELETE CASCADE ON UPDATE CASCADE;
