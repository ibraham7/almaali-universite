-- CreateTable
CREATE TABLE "ExamTrackFile" (
    "id" TEXT NOT NULL,
    "trackId" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "fileName" TEXT NOT NULL,
    "mimeType" TEXT NOT NULL,
    "sizeBytes" INTEGER NOT NULL,
    "data" BYTEA NOT NULL,
    "uploadedById" TEXT,
    "uploadedByName" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ExamTrackFile_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "ExamTrackFile_trackId_idx" ON "ExamTrackFile"("trackId");

-- AddForeignKey
ALTER TABLE "ExamTrackFile" ADD CONSTRAINT "ExamTrackFile_trackId_fkey" FOREIGN KEY ("trackId") REFERENCES "ExamTrack"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- صلاحية ملفات الأسئلة والسلالم، وربطها بدور «موظف امتحانات» وحده.
INSERT INTO "Permission" ("id","key","nameAr","description","module","page","action","isSensitive","isEnforced","isActive","createdAt","updatedAt") VALUES
  (gen_random_uuid(), 'results.exam_files.manage', 'ملفات الأسئلة وسلالم التصحيح', 'رفع وثائق المواد الامتحانية وتنزيلها وحذفها ضمن النطاق. تشمل نماذج الأسئلة قبل الامتحان.', 'results', 'exam_files', 'MANAGE', true, true, true, now(), now())
ON CONFLICT ("key") DO NOTHING;
INSERT INTO "JobRolePermission" ("jobRoleId","permissionId")
SELECT jr."id", p."id" FROM "JobRole" jr, "Permission" p WHERE jr."code" = 'EXAMS_OFFICER' AND p."key" = 'results.exam_files.manage' ON CONFLICT DO NOTHING;
