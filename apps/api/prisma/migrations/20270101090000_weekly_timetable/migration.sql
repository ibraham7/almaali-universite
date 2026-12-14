-- البرنامج الأسبوعي (جدول المحاضرات المستورد)
CREATE TABLE "TimetableBatch" (
    "id" TEXT NOT NULL,
    "termLabel" TEXT NOT NULL,
    "sourceName" TEXT,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "TimetableBatch_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "TimetableEntry" (
    "id" TEXT NOT NULL,
    "batchId" TEXT NOT NULL,
    "groupLabel" TEXT NOT NULL,
    "collegeId" TEXT,
    "departmentId" TEXT,
    "yearLevel" INTEGER NOT NULL,
    "track" TEXT,
    "courseName" TEXT NOT NULL,
    "teacherNames" TEXT[],
    "teacherKeys" TEXT[],
    "teacherIds" TEXT[],
    "roomName" TEXT,
    "day" TEXT NOT NULL,
    "slot" INTEGER NOT NULL,
    "startTime" TEXT NOT NULL,
    "endTime" TEXT NOT NULL,
    "sourceRow" INTEGER,

    CONSTRAINT "TimetableEntry_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "TimetableEntry_batchId_collegeId_yearLevel_idx" ON "TimetableEntry"("batchId", "collegeId", "yearLevel");

CREATE INDEX "TimetableEntry_batchId_groupLabel_idx" ON "TimetableEntry"("batchId", "groupLabel");

ALTER TABLE "TimetableEntry" ADD CONSTRAINT "TimetableEntry_batchId_fkey" FOREIGN KEY ("batchId") REFERENCES "TimetableBatch"("id") ON DELETE CASCADE ON UPDATE CASCADE;
