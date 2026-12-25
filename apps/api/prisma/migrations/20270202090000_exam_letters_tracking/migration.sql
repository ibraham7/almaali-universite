-- CreateTable
CREATE TABLE "ExamLetterTemplate" (
    "id" TEXT NOT NULL,
    "fileName" TEXT NOT NULL,
    "data" BYTEA NOT NULL,
    "uploadedById" TEXT,
    "uploadedByName" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ExamLetterTemplate_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ExamLetter" (
    "id" TEXT NOT NULL,
    "termId" TEXT NOT NULL,
    "termName" TEXT NOT NULL,
    "yearLabel" TEXT NOT NULL,
    "number" INTEGER NOT NULL,
    "teacherName" TEXT NOT NULL,
    "teacherKey" TEXT NOT NULL,
    "collegeId" TEXT,
    "collegeName" TEXT,
    "courses" JSONB NOT NULL,
    "dueDate" DATE NOT NULL,
    "templateId" TEXT,
    "status" TEXT NOT NULL DEFAULT 'ISSUED',
    "onPaper" BOOLEAN NOT NULL DEFAULT false,
    "issuedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "issuedById" TEXT,
    "issuedByName" TEXT,
    "sentAt" TIMESTAMP(3),
    "sentByName" TEXT,
    "receivedAt" TIMESTAMP(3),
    "receivedByName" TEXT,
    "cancelledAt" TIMESTAMP(3),
    "cancelledByName" TEXT,
    "cancelReason" TEXT,

    CONSTRAINT "ExamLetter_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ExamTrack" (
    "id" TEXT NOT NULL,
    "termId" TEXT NOT NULL,
    "rowKey" TEXT NOT NULL,
    "collegeId" TEXT,
    "collegeName" TEXT,
    "departmentId" TEXT,
    "specialty" TEXT,
    "yearLevel" INTEGER,
    "studyTrack" TEXT,
    "teacherName" TEXT NOT NULL,
    "courseName" TEXT NOT NULL,
    "courseCode" TEXT,
    "courseId" TEXT,
    "letterId" TEXT,
    "createdByName" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ExamTrack_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ExamTrackStep" (
    "id" TEXT NOT NULL,
    "trackId" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "dueDate" DATE,
    "doneDate" DATE,
    "skipped" BOOLEAN NOT NULL DEFAULT false,
    "note" TEXT,

    CONSTRAINT "ExamTrackStep_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ExamTrackLog" (
    "id" TEXT NOT NULL,
    "trackId" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "field" TEXT NOT NULL,
    "oldValue" TEXT,
    "newValue" TEXT,
    "reason" TEXT,
    "byId" TEXT,
    "byName" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ExamTrackLog_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "ExamLetter_termId_status_idx" ON "ExamLetter"("termId", "status");

-- CreateIndex
CREATE UNIQUE INDEX "ExamLetter_yearLabel_number_key" ON "ExamLetter"("yearLabel", "number");

-- CreateIndex
CREATE UNIQUE INDEX "ExamTrack_termId_rowKey_key" ON "ExamTrack"("termId", "rowKey");

-- CreateIndex
CREATE UNIQUE INDEX "ExamTrackStep_trackId_kind_key" ON "ExamTrackStep"("trackId", "kind");

-- CreateIndex
CREATE INDEX "ExamTrackLog_trackId_createdAt_idx" ON "ExamTrackLog"("trackId", "createdAt");

-- AddForeignKey
ALTER TABLE "ExamLetter" ADD CONSTRAINT "ExamLetter_templateId_fkey" FOREIGN KEY ("templateId") REFERENCES "ExamLetterTemplate"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ExamTrack" ADD CONSTRAINT "ExamTrack_letterId_fkey" FOREIGN KEY ("letterId") REFERENCES "ExamLetter"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ExamTrackStep" ADD CONSTRAINT "ExamTrackStep_trackId_fkey" FOREIGN KEY ("trackId") REFERENCES "ExamTrack"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ExamTrackLog" ADD CONSTRAINT "ExamTrackLog_trackId_fkey" FOREIGN KEY ("trackId") REFERENCES "ExamTrack"("id") ON DELETE CASCADE ON UPDATE CASCADE;


-- الصلاحيات الجديدة وربطها بدوري «موظف امتحانات» و«عميد».
INSERT INTO "Permission" ("id","key","nameAr","description","module","page","action","isSensitive","isEnforced","isActive","createdAt","updatedAt") VALUES
  (gen_random_uuid(), 'results.exam_letters.view', 'عرض خطابات التكليف', 'الاطلاع على أرشيف خطابات تكليف المدرّسين بإعداد الأسئلة وتنزيلها ضمن النطاق.', 'results', 'exam_letters', 'VIEW', false, true, true, now(), now()),
  (gen_random_uuid(), 'results.exam_letters.create', 'إصدار خطابات التكليف', 'إصدار خطابات التكليف وإرسالها للعمادة وإلغاؤها ضمن النطاق.', 'results', 'exam_letters', 'CREATE', false, true, true, now(), now()),
  (gen_random_uuid(), 'results.exam_letters.approve', 'استلام خطابات التكليف في العمادة', 'يصل الخطاب المرسل لكليته إلى صاحب هذه الصلاحية، ويؤكد استلامه.', 'results', 'exam_letters', 'APPROVE', false, true, true, now(), now()),
  (gen_random_uuid(), 'results.exam_letters.manage', 'إدارة قالب خطاب التكليف', 'رفع قالب Word المعتمد لخطابات التكليف.', 'results', 'exam_letters', 'MANAGE', true, true, true, now(), now()),
  (gen_random_uuid(), 'results.exam_tracking.view', 'عرض سجل متابعة العمليات الامتحانية', 'متابعة مراحل كل مادة ومواعيدها وتأخيرها وتقاريرها ضمن النطاق.', 'results', 'exam_tracking', 'VIEW', false, true, true, now(), now()),
  (gen_random_uuid(), 'results.exam_tracking.update', 'تحديث سجل متابعة العمليات الامتحانية', 'إضافة المواد وتحديد المواعيد وتسجيل التنفيذ ضمن النطاق.', 'results', 'exam_tracking', 'UPDATE', false, true, true, now(), now())
ON CONFLICT ("key") DO NOTHING;
INSERT INTO "JobRolePermission" ("jobRoleId","permissionId")
SELECT jr."id", p."id" FROM "JobRole" jr, "Permission" p
WHERE (jr."code" = 'EXAMS_OFFICER' AND p."key" IN ('results.exam_letters.view', 'results.exam_letters.create', 'results.exam_letters.manage', 'results.exam_tracking.view', 'results.exam_tracking.update'))
   OR (jr."code" = 'DEAN' AND p."key" IN ('results.exam_letters.view', 'results.exam_letters.approve', 'results.exam_tracking.view')) ON CONFLICT DO NOTHING;
