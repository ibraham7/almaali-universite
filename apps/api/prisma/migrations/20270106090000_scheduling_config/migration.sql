-- CreateTable
CREATE TABLE "SchedulingConfig" (
    "id" TEXT NOT NULL DEFAULT 'default',
    "workDays" JSONB NOT NULL,
    "updatedById" TEXT,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "SchedulingConfig_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "TeacherAvailability" (
    "id" TEXT NOT NULL,
    "teacherKey" TEXT NOT NULL,
    "teacherName" TEXT NOT NULL,
    "teacherId" TEXT,
    "userId" TEXT,
    "availableDays" TEXT[],
    "preferredDays" TEXT[],
    "availableTimes" JSONB NOT NULL DEFAULT '[]',
    "preferredTimes" JSONB NOT NULL DEFAULT '[]',
    "blockedTimes" JSONB NOT NULL DEFAULT '[]',
    "note" TEXT,
    "source" TEXT NOT NULL DEFAULT 'ADMIN',
    "updatedById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "TeacherAvailability_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "TeacherAvailability_teacherKey_key" ON "TeacherAvailability"("teacherKey");
