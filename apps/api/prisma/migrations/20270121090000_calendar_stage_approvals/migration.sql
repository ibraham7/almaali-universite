-- CreateEnum
CREATE TYPE "CalendarStageAction" AS ENUM ('PREPARING', 'READY', 'OPEN', 'EXAMS', 'GRADING', 'BACK', 'CLOSE', 'REOPEN', 'ARCHIVE');

-- CreateEnum
CREATE TYPE "CalendarStageRequestStatus" AS ENUM ('PENDING', 'APPROVED', 'REJECTED', 'CANCELLED', 'EXECUTED');

-- CreateTable
CREATE TABLE "CalendarStagePolicy" (
    "action" "CalendarStageAction" NOT NULL,
    "performRoleIds" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "requiresApproval" BOOLEAN NOT NULL DEFAULT false,
    "approveRoleIds" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "updatedById" TEXT,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "CalendarStagePolicy_pkey" PRIMARY KEY ("action")
);

-- CreateTable
CREATE TABLE "CalendarStageRequest" (
    "id" TEXT NOT NULL,
    "termId" TEXT NOT NULL,
    "action" "CalendarStageAction" NOT NULL,
    "fromStatus" "UniversityTermStatus" NOT NULL,
    "toStatus" "UniversityTermStatus" NOT NULL,
    "reason" TEXT,
    "requiresApproval" BOOLEAN NOT NULL DEFAULT false,
    "status" "CalendarStageRequestStatus" NOT NULL,
    "requestedById" TEXT,
    "requestedByName" TEXT NOT NULL,
    "requestedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "decidedById" TEXT,
    "decidedByName" TEXT,
    "decidedAt" TIMESTAMP(3),
    "decisionNote" TEXT,

    CONSTRAINT "CalendarStageRequest_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "CalendarStageRequest_termId_requestedAt_idx" ON "CalendarStageRequest"("termId", "requestedAt");

-- CreateIndex
CREATE INDEX "CalendarStageRequest_status_idx" ON "CalendarStageRequest"("status");

-- AddForeignKey
ALTER TABLE "CalendarStageRequest" ADD CONSTRAINT "CalendarStageRequest_termId_fkey" FOREIGN KEY ("termId") REFERENCES "UniversityTerm"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- طلب واحد قيد الاعتماد لكل فصل في الوقت نفسه.
CREATE UNIQUE INDEX "CalendarStageRequest_one_pending" ON "CalendarStageRequest"("termId") WHERE "status" = 'PENDING';

-- فصل صلاحيات المراحل: تُنشأ المفاتيح الجديدة (يكمل الخادم أسماءها عند التشغيل)،
-- وتُمنح للأدوار التي كانت تملك ما يقابلها قبل الفصل حتى لا يتغير سلوك أحد فجأة.
INSERT INTO "Permission" ("id", "key", "nameAr", "description", "module", "page", "action", "isSensitive", "isEnforced", "isActive", "updatedAt")
VALUES
  (gen_random_uuid()::text, 'calendar.stages.update', 'نقل الفصل بين مراحله', '', 'calendar', 'stages', 'UPDATE', false, true, true, CURRENT_TIMESTAMP),
  (gen_random_uuid()::text, 'calendar.reopening.approve', 'إعادة فتح فصل مغلق', '', 'calendar', 'reopening', 'APPROVE', true, true, true, CURRENT_TIMESTAMP),
  (gen_random_uuid()::text, 'calendar.archiving.approve', 'أرشفة الفصل', '', 'calendar', 'archiving', 'APPROVE', true, true, true, CURRENT_TIMESTAMP),
  (gen_random_uuid()::text, 'calendar.stage_requests.approve', 'اعتماد طلبات المراحل والإغلاق', '', 'calendar', 'stage_requests', 'APPROVE', true, true, true, CURRENT_TIMESTAMP)
ON CONFLICT ("key") DO NOTHING;

INSERT INTO "JobRolePermission" ("jobRoleId", "permissionId")
SELECT DISTINCT jrp."jobRoleId", np."id"
FROM "JobRolePermission" jrp
JOIN "Permission" op ON op."id" = jrp."permissionId"
JOIN "Permission" np ON (
  (op."key" IN ('calendar.terms.manage', 'academic.calendar.manage') AND np."key" = 'calendar.stages.update')
  OR (op."key" = 'calendar.terms.approve' AND np."key" IN ('calendar.reopening.approve', 'calendar.archiving.approve', 'calendar.stage_requests.approve'))
)
ON CONFLICT DO NOTHING;
