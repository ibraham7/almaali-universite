-- CreateEnum
CREATE TYPE "HrRequestType" AS ENUM ('PAPER_MISSION', 'LEAVE', 'OVERTIME', 'SECONDARY_WORK');

-- CreateTable
CREATE TABLE "HrRequest" (
    "id" TEXT NOT NULL,
    "number" TEXT NOT NULL,
    "type" "HrRequestType" NOT NULL,
    "userId" TEXT NOT NULL,
    "userName" TEXT NOT NULL,
    "data" JSONB NOT NULL,
    "note" TEXT,
    "amount" DECIMAL(14,2),
    "status" "FormStatus" NOT NULL DEFAULT 'SUBMITTED',
    "decidedAt" TIMESTAMP(3),
    "appliedNote" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "HrRequest_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "HrRequestStep" (
    "id" TEXT NOT NULL,
    "requestId" TEXT NOT NULL,
    "dept" TEXT NOT NULL,
    "status" "FormStepStatus" NOT NULL DEFAULT 'PENDING',
    "decidedById" TEXT,
    "decidedByName" TEXT,
    "decidedAt" TIMESTAMP(3),
    "note" TEXT,

    CONSTRAINT "HrRequestStep_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "HrRequest_number_key" ON "HrRequest"("number");

-- CreateIndex
CREATE INDEX "HrRequest_userId_idx" ON "HrRequest"("userId");

-- CreateIndex
CREATE INDEX "HrRequest_type_status_idx" ON "HrRequest"("type", "status");

-- CreateIndex
CREATE UNIQUE INDEX "HrRequestStep_requestId_dept_key" ON "HrRequestStep"("requestId", "dept");

-- AddForeignKey
ALTER TABLE "HrRequestStep" ADD CONSTRAINT "HrRequestStep_requestId_fkey" FOREIGN KEY ("requestId") REFERENCES "HrRequest"("id") ON DELETE CASCADE ON UPDATE CASCADE;
