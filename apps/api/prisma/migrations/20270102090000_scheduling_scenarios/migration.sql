-- CreateEnum
CREATE TYPE "SchedulingKind" AS ENUM ('LECTURES', 'EXAMS');
CREATE TYPE "SchedulingStatus" AS ENUM ('DRAFT', 'PUBLISHED', 'ARCHIVED');

-- AlterTable
ALTER TABLE "Classroom" ADD COLUMN "roomType" TEXT, ADD COLUMN "features" TEXT[] DEFAULT ARRAY[]::TEXT[];

-- CreateTable
CREATE TABLE "SchedulingScenario" (
    "id" TEXT NOT NULL,
    "kind" "SchedulingKind" NOT NULL,
    "name" TEXT NOT NULL,
    "status" "SchedulingStatus" NOT NULL DEFAULT 'DRAFT',
    "semesterId" TEXT,
    "problem" JSONB NOT NULL,
    "placements" JSONB NOT NULL,
    "report" JSONB NOT NULL,
    "createdById" TEXT,
    "publishedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "SchedulingScenario_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "SchedulingScenario_kind_status_idx" ON "SchedulingScenario"("kind", "status");
