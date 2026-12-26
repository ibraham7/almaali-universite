-- CreateTable
CREATE TABLE "QaUnit" (
    "id" TEXT NOT NULL,
    "nameAr" TEXT NOT NULL,
    "moduleKey" TEXT,
    "collegeId" TEXT,
    "officerId" TEXT,
    "managerId" TEXT,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "position" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "QaUnit_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "QaStandard" (
    "id" TEXT NOT NULL,
    "parentId" TEXT,
    "level" INTEGER NOT NULL,
    "code" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "description" TEXT,
    "evidence" TEXT,
    "evidenceRequired" BOOLEAN NOT NULL DEFAULT false,
    "metric" TEXT,
    "weight" INTEGER NOT NULL DEFAULT 1,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "position" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "QaStandard_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "QaGoal" (
    "id" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "parentId" TEXT,
    "unitId" TEXT,
    "title" TEXT NOT NULL,
    "description" TEXT,
    "startsOn" DATE NOT NULL,
    "endsOn" DATE NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'ACTIVE',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "QaGoal_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "QaKpi" (
    "id" TEXT NOT NULL,
    "goalId" TEXT,
    "unitId" TEXT,
    "title" TEXT NOT NULL,
    "suffix" TEXT,
    "direction" TEXT NOT NULL DEFAULT 'UP',
    "baseline" DOUBLE PRECISION,
    "target" DOUBLE PRECISION NOT NULL,
    "metric" TEXT,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "QaKpi_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "QaKpiReading" (
    "id" TEXT NOT NULL,
    "kpiId" TEXT NOT NULL,
    "month" DATE NOT NULL,
    "value" DOUBLE PRECISION NOT NULL,
    "note" TEXT,
    "auto" BOOLEAN NOT NULL DEFAULT false,
    "byName" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "QaKpiReading_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "QaCycle" (
    "id" TEXT NOT NULL,
    "number" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "coverage" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "reason" TEXT,
    "periodFrom" DATE NOT NULL,
    "periodTo" DATE NOT NULL,
    "dueOn" DATE NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'DRAFT',
    "unitIds" TEXT[],
    "standardIds" TEXT[],
    "createdByName" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "launchedAt" TIMESTAMP(3),
    "closedAt" TIMESTAMP(3),
    "closeNote" TEXT,

    CONSTRAINT "QaCycle_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "QaRequirement" (
    "id" TEXT NOT NULL,
    "cycleId" TEXT NOT NULL,
    "standardId" TEXT,
    "code" TEXT NOT NULL,
    "standard" TEXT NOT NULL,
    "axis" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "evidence" TEXT,
    "evidenceRequired" BOOLEAN NOT NULL,
    "metric" TEXT,
    "weight" INTEGER NOT NULL,
    "position" INTEGER NOT NULL,

    CONSTRAINT "QaRequirement_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "QaAssessment" (
    "id" TEXT NOT NULL,
    "cycleId" TEXT NOT NULL,
    "unitId" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'OPEN',
    "originalDueOn" DATE NOT NULL,
    "dueOn" DATE NOT NULL,
    "note" TEXT,
    "snapshot" JSONB,
    "score" DOUBLE PRECISION,
    "submittedAt" TIMESTAMP(3),
    "firstSubmitAt" TIMESTAMP(3),
    "firstOnTime" BOOLEAN,
    "reviewedById" TEXT,
    "reviewedByName" TEXT,
    "reviewedAt" TIMESTAMP(3),
    "approvedByName" TEXT,
    "approvedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "QaAssessment_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "QaAnswer" (
    "assessmentId" TEXT NOT NULL,
    "requirementId" TEXT NOT NULL,
    "text" TEXT,
    "selfRating" TEXT,
    "rating" TEXT,
    "reviewNote" TEXT,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "QaAnswer_pkey" PRIMARY KEY ("assessmentId","requirementId")
);

-- CreateTable
CREATE TABLE "QaExtension" (
    "id" TEXT NOT NULL,
    "assessmentId" TEXT NOT NULL,
    "fromDay" DATE NOT NULL,
    "toDay" DATE NOT NULL,
    "reason" TEXT NOT NULL,
    "byId" TEXT,
    "byName" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "QaExtension_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "QaDocument" (
    "id" TEXT NOT NULL,
    "number" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "category" TEXT NOT NULL,
    "unitId" TEXT,
    "assessmentId" TEXT,
    "requirementId" TEXT,
    "actionId" TEXT,
    "status" TEXT NOT NULL DEFAULT 'PENDING',
    "createdById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "QaDocument_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "QaDocumentVersion" (
    "id" TEXT NOT NULL,
    "documentId" TEXT NOT NULL,
    "version" INTEGER NOT NULL,
    "fileName" TEXT NOT NULL,
    "mimeType" TEXT NOT NULL,
    "sizeBytes" INTEGER NOT NULL,
    "data" BYTEA NOT NULL,
    "note" TEXT,
    "status" TEXT NOT NULL DEFAULT 'PENDING',
    "uploadedByName" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "reviewedById" TEXT,
    "reviewedByName" TEXT,
    "reviewedAt" TIMESTAMP(3),
    "approvedByName" TEXT,
    "approvedAt" TIMESTAMP(3),
    "decisionNote" TEXT,

    CONSTRAINT "QaDocumentVersion_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "QaFinding" (
    "id" TEXT NOT NULL,
    "number" TEXT NOT NULL,
    "unitId" TEXT NOT NULL,
    "assessmentId" TEXT,
    "requirementId" TEXT,
    "kind" TEXT NOT NULL,
    "severity" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "description" TEXT,
    "status" TEXT NOT NULL DEFAULT 'OPEN',
    "createdByName" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "closedAt" TIMESTAMP(3),

    CONSTRAINT "QaFinding_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "QaAction" (
    "id" TEXT NOT NULL,
    "findingId" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "ownerId" TEXT,
    "ownerName" TEXT,
    "dueOn" DATE NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'PLANNED',
    "progress" INTEGER NOT NULL DEFAULT 0,
    "result" TEXT,
    "doneAt" TIMESTAMP(3),
    "verifiedByName" TEXT,
    "verifiedAt" TIMESTAMP(3),
    "verifyNote" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "QaAction_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "QaComplaint" (
    "id" TEXT NOT NULL,
    "number" TEXT NOT NULL,
    "trackHash" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "category" TEXT NOT NULL,
    "subject" TEXT NOT NULL,
    "body" TEXT NOT NULL,
    "anonymous" BOOLEAN NOT NULL DEFAULT false,
    "submitterId" TEXT,
    "submitterName" TEXT,
    "confidential" BOOLEAN NOT NULL DEFAULT true,
    "priority" TEXT NOT NULL DEFAULT 'NORMAL',
    "status" TEXT NOT NULL DEFAULT 'NEW',
    "unitId" TEXT,
    "reply" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "closedAt" TIMESTAMP(3),

    CONSTRAINT "QaComplaint_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "QaComplaintStep" (
    "id" TEXT NOT NULL,
    "complaintId" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "body" TEXT NOT NULL,
    "byName" TEXT,
    "visible" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "QaComplaintStep_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "QaReminder" (
    "key" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "QaReminder_pkey" PRIMARY KEY ("key")
);

-- CreateIndex
CREATE UNIQUE INDEX "QaUnit_nameAr_key" ON "QaUnit"("nameAr");

-- CreateIndex
CREATE INDEX "QaStandard_parentId_idx" ON "QaStandard"("parentId");

-- CreateIndex
CREATE UNIQUE INDEX "QaKpiReading_kpiId_month_key" ON "QaKpiReading"("kpiId", "month");

-- CreateIndex
CREATE UNIQUE INDEX "QaCycle_number_key" ON "QaCycle"("number");

-- CreateIndex
CREATE INDEX "QaRequirement_cycleId_idx" ON "QaRequirement"("cycleId");

-- CreateIndex
CREATE INDEX "QaAssessment_status_dueOn_idx" ON "QaAssessment"("status", "dueOn");

-- CreateIndex
CREATE UNIQUE INDEX "QaAssessment_cycleId_unitId_key" ON "QaAssessment"("cycleId", "unitId");

-- CreateIndex
CREATE INDEX "QaExtension_assessmentId_idx" ON "QaExtension"("assessmentId");

-- CreateIndex
CREATE UNIQUE INDEX "QaDocument_number_key" ON "QaDocument"("number");

-- CreateIndex
CREATE INDEX "QaDocument_assessmentId_idx" ON "QaDocument"("assessmentId");

-- CreateIndex
CREATE INDEX "QaDocument_unitId_idx" ON "QaDocument"("unitId");

-- CreateIndex
CREATE UNIQUE INDEX "QaDocumentVersion_documentId_version_key" ON "QaDocumentVersion"("documentId", "version");

-- CreateIndex
CREATE UNIQUE INDEX "QaFinding_number_key" ON "QaFinding"("number");

-- CreateIndex
CREATE INDEX "QaFinding_unitId_status_idx" ON "QaFinding"("unitId", "status");

-- CreateIndex
CREATE INDEX "QaAction_status_dueOn_idx" ON "QaAction"("status", "dueOn");

-- CreateIndex
CREATE UNIQUE INDEX "QaComplaint_number_key" ON "QaComplaint"("number");

-- CreateIndex
CREATE UNIQUE INDEX "QaComplaint_trackHash_key" ON "QaComplaint"("trackHash");

-- CreateIndex
CREATE INDEX "QaComplaint_status_createdAt_idx" ON "QaComplaint"("status", "createdAt");

-- CreateIndex
CREATE INDEX "QaComplaint_submitterId_idx" ON "QaComplaint"("submitterId");

-- CreateIndex
CREATE INDEX "QaComplaintStep_complaintId_createdAt_idx" ON "QaComplaintStep"("complaintId", "createdAt");

-- AddForeignKey
ALTER TABLE "QaStandard" ADD CONSTRAINT "QaStandard_parentId_fkey" FOREIGN KEY ("parentId") REFERENCES "QaStandard"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "QaGoal" ADD CONSTRAINT "QaGoal_parentId_fkey" FOREIGN KEY ("parentId") REFERENCES "QaGoal"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "QaKpi" ADD CONSTRAINT "QaKpi_goalId_fkey" FOREIGN KEY ("goalId") REFERENCES "QaGoal"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "QaKpiReading" ADD CONSTRAINT "QaKpiReading_kpiId_fkey" FOREIGN KEY ("kpiId") REFERENCES "QaKpi"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "QaRequirement" ADD CONSTRAINT "QaRequirement_cycleId_fkey" FOREIGN KEY ("cycleId") REFERENCES "QaCycle"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "QaAssessment" ADD CONSTRAINT "QaAssessment_cycleId_fkey" FOREIGN KEY ("cycleId") REFERENCES "QaCycle"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "QaAssessment" ADD CONSTRAINT "QaAssessment_unitId_fkey" FOREIGN KEY ("unitId") REFERENCES "QaUnit"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "QaAnswer" ADD CONSTRAINT "QaAnswer_assessmentId_fkey" FOREIGN KEY ("assessmentId") REFERENCES "QaAssessment"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "QaAnswer" ADD CONSTRAINT "QaAnswer_requirementId_fkey" FOREIGN KEY ("requirementId") REFERENCES "QaRequirement"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "QaExtension" ADD CONSTRAINT "QaExtension_assessmentId_fkey" FOREIGN KEY ("assessmentId") REFERENCES "QaAssessment"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "QaDocumentVersion" ADD CONSTRAINT "QaDocumentVersion_documentId_fkey" FOREIGN KEY ("documentId") REFERENCES "QaDocument"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "QaAction" ADD CONSTRAINT "QaAction_findingId_fkey" FOREIGN KEY ("findingId") REFERENCES "QaFinding"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "QaComplaintStep" ADD CONSTRAINT "QaComplaintStep_complaintId_fkey" FOREIGN KEY ("complaintId") REFERENCES "QaComplaint"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- صلاحيات مكتب الجودة
INSERT INTO "Permission" ("id","key","nameAr","description","module","page","action","isSensitive","isEnforced","isActive","createdAt","updatedAt") VALUES
  (gen_random_uuid(), 'quality.office.view', 'الاطلاع على مكتب الجودة', 'لوحة المكتب والتقييمات والمعايير والأدلة والتقارير وسجل الجودة، دون تعديل.', 'quality', 'office', 'VIEW', true, true, true, now(), now()),
  (gen_random_uuid(), 'quality.planning.manage', 'إدارة التخطيط والأداء', 'الأهداف الاستراتيجية والتشغيلية ومؤشرات الأداء وقياساتها.', 'quality', 'planning', 'MANAGE', false, true, true, now(), now()),
  (gen_random_uuid(), 'quality.standards.manage', 'إدارة المعايير والوحدات', 'معايير الجودة ومحاورها ومتطلباتها، والوحدات ومسؤول الجودة ومدير كل وحدة.', 'quality', 'standards', 'MANAGE', false, true, true, now(), now()),
  (gen_random_uuid(), 'quality.evaluations.manage', 'إدارة دورات التقييم', 'إنشاء دورات التقييم وإطلاقها وإغلاقها وتمديد مواعيد الوحدات.', 'quality', 'evaluations', 'MANAGE', false, true, true, now(), now()),
  (gen_random_uuid(), 'quality.review.update', 'مراجعة التقييمات والأدلة', 'تقييم استجابات الوحدات ومراجعة أدلتها وإعادتها لاستكمال النواقص. لا تشمل الاعتماد.', 'quality', 'review', 'UPDATE', false, true, true, now(), now()),
  (gen_random_uuid(), 'quality.approval.approve', 'اعتماد التقييمات والأدلة', 'الاعتماد النهائي بعد المراجعة وتثبيت نتيجة التقييم. من راجع لا يعتمد.', 'quality', 'approval', 'APPROVE', true, true, true, now(), now()),
  (gen_random_uuid(), 'quality.improvement.manage', 'إدارة التحسين المستمر', 'الملاحظات والفجوات وخطط التحسين والتحقق من فاعليتها.', 'quality', 'improvement', 'MANAGE', false, true, true, now(), now()),
  (gen_random_uuid(), 'quality.complaints.manage', 'معالجة الشكاوى والمقترحات', 'قراءة الشكاوى السرية وتصنيفها وإحالتها والرد عليها.', 'quality', 'complaints', 'MANAGE', true, true, true, now(), now())
ON CONFLICT ("key") DO NOTHING;

-- دور «مسؤول الجودة» القائم يأخذ كل أعمال المكتب عدا الاعتماد: الاعتماد لدور «مدير مكتب الجودة» الذي يُنشأ عند تشغيل الخادم.
INSERT INTO "JobRolePermission" ("jobRoleId","permissionId")
SELECT jr."id", p."id" FROM "JobRole" jr, "Permission" p WHERE jr."code" = 'QUALITY_OFFICER' AND p."module" = 'quality' AND p."key" <> 'quality.approval.approve' ON CONFLICT DO NOTHING;

-- الوحدات القابلة للتقييم: أقسام العمل الموجودة بالنظام ثم الكليات.
INSERT INTO "QaUnit" ("id","nameAr","moduleKey","position") VALUES
  (gen_random_uuid(), 'الشؤون الأكاديمية', 'academic', 1),
  (gen_random_uuid(), 'شؤون الطلاب', 'affairs', 2),
  (gen_random_uuid(), 'الامتحانات', 'exams', 3),
  (gen_random_uuid(), 'الموارد البشرية', 'hr', 4),
  (gen_random_uuid(), 'الشؤون المالية', 'finance', 5),
  (gen_random_uuid(), 'المكتبة والمستودعات', 'stores', 6),
  (gen_random_uuid(), 'الديوان والمراسلات', 'letters', 7),
  (gen_random_uuid(), 'الدعم والتواصل', 'support', 8)
ON CONFLICT DO NOTHING;
INSERT INTO "QaUnit" ("id","nameAr","collegeId","position")
SELECT gen_random_uuid(), CASE WHEN c."nameAr" LIKE '%كلية%' THEN c."nameAr" ELSE 'كلية ' || c."nameAr" END, c."id", 20 FROM "College" c WHERE c."isActive" ON CONFLICT DO NOTHING;
