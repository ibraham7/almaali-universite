-- CreateEnum
CREATE TYPE "FormType" AS ENUM ('SUPPLEMENTARY_EXAM', 'PRACTICAL_RETAKE', 'GRADUATION_CEREMONY', 'COURSE_DROP', 'CLEARANCE');

-- CreateEnum
CREATE TYPE "FormStatus" AS ENUM ('SUBMITTED', 'APPROVED', 'REJECTED', 'CANCELLED');

-- CreateEnum
CREATE TYPE "FormStepStatus" AS ENUM ('PENDING', 'APPROVED', 'REJECTED');

-- CreateTable
CREATE TABLE "StudentForm" (
    "id" TEXT NOT NULL,
    "number" TEXT NOT NULL,
    "type" "FormType" NOT NULL,
    "studentId" TEXT NOT NULL,
    "semesterId" TEXT,
    "data" JSONB NOT NULL,
    "note" TEXT,
    "status" "FormStatus" NOT NULL DEFAULT 'SUBMITTED',
    "decidedAt" TIMESTAMP(3),
    "appliedNote" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "StudentForm_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "StudentFormStep" (
    "id" TEXT NOT NULL,
    "requestId" TEXT NOT NULL,
    "dept" TEXT NOT NULL,
    "status" "FormStepStatus" NOT NULL DEFAULT 'PENDING',
    "decidedById" TEXT,
    "decidedByName" TEXT,
    "decidedAt" TIMESTAMP(3),
    "note" TEXT,

    CONSTRAINT "StudentFormStep_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "StudentForm_number_key" ON "StudentForm"("number");

-- CreateIndex
CREATE INDEX "StudentForm_studentId_idx" ON "StudentForm"("studentId");

-- CreateIndex
CREATE INDEX "StudentForm_type_status_idx" ON "StudentForm"("type", "status");

-- CreateIndex
CREATE UNIQUE INDEX "StudentFormStep_requestId_dept_key" ON "StudentFormStep"("requestId", "dept");

-- AddForeignKey
ALTER TABLE "StudentFormStep" ADD CONSTRAINT "StudentFormStep_requestId_fkey" FOREIGN KEY ("requestId") REFERENCES "StudentForm"("id") ON DELETE CASCADE ON UPDATE CASCADE;
