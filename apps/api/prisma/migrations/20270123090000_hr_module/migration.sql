-- AlterTable
ALTER TABLE "PayrollLine" ADD COLUMN     "details" JSONB;

-- CreateTable
CREATE TABLE "HrLookup" (
    "id" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "nameAr" TEXT NOT NULL,
    "meta" JSONB NOT NULL DEFAULT '{}',
    "position" INTEGER NOT NULL DEFAULT 0,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "HrLookup_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "HrEmployee" (
    "id" TEXT NOT NULL,
    "number" TEXT NOT NULL,
    "fullName" TEXT NOT NULL,
    "fatherName" TEXT,
    "motherName" TEXT,
    "nationalId" TEXT,
    "nationality" TEXT,
    "gender" TEXT,
    "maritalStatus" TEXT,
    "birthDate" DATE,
    "birthPlace" TEXT,
    "phone" TEXT,
    "email" TEXT,
    "address" TEXT,
    "emergencyContact" TEXT,
    "category" TEXT NOT NULL,
    "classificationId" TEXT,
    "jobTitleId" TEXT,
    "rankId" TEXT,
    "statusId" TEXT NOT NULL,
    "collegeId" TEXT,
    "departmentId" TEXT,
    "unitId" TEXT,
    "managerId" TEXT,
    "scheduleId" TEXT,
    "hireDate" DATE,
    "startDate" DATE,
    "endDate" DATE,
    "attendanceCode" TEXT,
    "note" TEXT,
    "generalSpecialty" TEXT,
    "fineSpecialty" TEXT,
    "quotaHours" DECIMAL(5,2),
    "userId" TEXT,
    "teacherId" TEXT,
    "partyId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "HrEmployee_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "HrQualification" (
    "id" TEXT NOT NULL,
    "employeeId" TEXT NOT NULL,
    "degreeId" TEXT,
    "title" TEXT NOT NULL,
    "generalSpecialty" TEXT,
    "fineSpecialty" TEXT,
    "institution" TEXT,
    "country" TEXT,
    "grantedAt" DATE,
    "grade" TEXT,
    "note" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "HrQualification_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "HrCareerRecord" (
    "id" TEXT NOT NULL,
    "employeeId" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "organization" TEXT,
    "fromDate" DATE,
    "toDate" DATE,
    "details" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "HrCareerRecord_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "HrDecision" (
    "id" TEXT NOT NULL,
    "employeeId" TEXT NOT NULL,
    "typeId" TEXT NOT NULL,
    "number" TEXT,
    "decidedAt" DATE NOT NULL,
    "effectiveAt" DATE NOT NULL,
    "before" JSONB NOT NULL,
    "after" JSONB NOT NULL,
    "appliedAt" TIMESTAMP(3),
    "note" TEXT,
    "createdById" TEXT,
    "createdByName" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "HrDecision_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "HrContract" (
    "id" TEXT NOT NULL,
    "number" TEXT NOT NULL,
    "employeeId" TEXT NOT NULL,
    "typeId" TEXT NOT NULL,
    "statusId" TEXT NOT NULL,
    "startDate" DATE NOT NULL,
    "endDate" DATE,
    "weeklyHours" DECIMAL(5,2),
    "note" TEXT,
    "alertDays" INTEGER NOT NULL DEFAULT 30,
    "alertedFor" DATE,
    "renewedFromId" TEXT,
    "createdByName" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "HrContract_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "HrLoadAssignment" (
    "id" TEXT NOT NULL,
    "termId" TEXT NOT NULL,
    "employeeId" TEXT NOT NULL,
    "sectionId" TEXT,
    "typeId" TEXT,
    "title" TEXT NOT NULL,
    "hours" DECIMAL(5,2) NOT NULL,
    "note" TEXT,
    "createdByName" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "HrLoadAssignment_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "HrLeaveType" (
    "id" TEXT NOT NULL,
    "nameAr" TEXT NOT NULL,
    "unit" TEXT NOT NULL DEFAULT 'DAY',
    "annualBalance" DECIMAL(6,2),
    "maxPerRequest" DECIMAL(6,2),
    "maxTimesPerYear" INTEGER,
    "minServiceMonths" INTEGER NOT NULL DEFAULT 0,
    "maxCarryOver" DECIMAL(6,2) NOT NULL DEFAULT 0,
    "payPercent" INTEGER NOT NULL DEFAULT 100,
    "countHolidays" BOOLEAN NOT NULL DEFAULT false,
    "requiresAttachment" BOOLEAN NOT NULL DEFAULT false,
    "category" TEXT,
    "gender" TEXT,
    "conditions" TEXT,
    "approvalPath" TEXT[],
    "position" INTEGER NOT NULL DEFAULT 0,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "HrLeaveType_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "HrLeaveBalance" (
    "id" TEXT NOT NULL,
    "employeeId" TEXT NOT NULL,
    "typeId" TEXT NOT NULL,
    "year" INTEGER NOT NULL,
    "granted" DECIMAL(6,2) NOT NULL,
    "carried" DECIMAL(6,2) NOT NULL DEFAULT 0,
    "note" TEXT,

    CONSTRAINT "HrLeaveBalance_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "HrLeaveRequest" (
    "id" TEXT NOT NULL,
    "number" TEXT NOT NULL,
    "employeeId" TEXT NOT NULL,
    "typeId" TEXT NOT NULL,
    "fromDate" DATE NOT NULL,
    "toDate" DATE NOT NULL,
    "fromTime" TEXT,
    "toTime" TEXT,
    "amount" DECIMAL(6,2) NOT NULL,
    "reason" TEXT,
    "status" TEXT NOT NULL DEFAULT 'SUBMITTED',
    "steps" JSONB NOT NULL,
    "currentStep" INTEGER NOT NULL DEFAULT 0,
    "history" JSONB NOT NULL DEFAULT '[]',
    "createdById" TEXT,
    "createdByName" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "HrLeaveRequest_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "HrWorkSchedule" (
    "id" TEXT NOT NULL,
    "nameAr" TEXT NOT NULL,
    "days" JSONB NOT NULL,
    "graceMinutes" INTEGER NOT NULL DEFAULT 15,
    "appliesTo" TEXT[],
    "isDefault" BOOLEAN NOT NULL DEFAULT false,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "HrWorkSchedule_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "HrHoliday" (
    "id" TEXT NOT NULL,
    "nameAr" TEXT NOT NULL,
    "fromDate" DATE NOT NULL,
    "toDate" DATE NOT NULL,

    CONSTRAINT "HrHoliday_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "HrAttendance" (
    "id" TEXT NOT NULL,
    "employeeId" TEXT NOT NULL,
    "date" DATE NOT NULL,
    "checkIn" TEXT,
    "checkOut" TEXT,
    "absent" BOOLEAN NOT NULL DEFAULT false,
    "excused" BOOLEAN NOT NULL DEFAULT false,
    "source" TEXT NOT NULL DEFAULT 'MANUAL',
    "note" TEXT,
    "createdByName" TEXT,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "HrAttendance_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "HrPayItem" (
    "id" TEXT NOT NULL,
    "employeeId" TEXT NOT NULL,
    "typeId" TEXT NOT NULL,
    "mode" TEXT NOT NULL DEFAULT 'AMOUNT',
    "value" DECIMAL(14,2) NOT NULL,
    "fromMonth" TEXT NOT NULL,
    "toMonth" TEXT,
    "note" TEXT,
    "createdByName" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "HrPayItem_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "HrSetting" (
    "key" TEXT NOT NULL,
    "value" JSONB NOT NULL,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "HrSetting_pkey" PRIMARY KEY ("key")
);

-- CreateIndex
CREATE UNIQUE INDEX "HrLookup_kind_nameAr_key" ON "HrLookup"("kind", "nameAr");

-- CreateIndex
CREATE UNIQUE INDEX "HrEmployee_number_key" ON "HrEmployee"("number");

-- CreateIndex
CREATE UNIQUE INDEX "HrEmployee_nationalId_key" ON "HrEmployee"("nationalId");

-- CreateIndex
CREATE UNIQUE INDEX "HrEmployee_attendanceCode_key" ON "HrEmployee"("attendanceCode");

-- CreateIndex
CREATE UNIQUE INDEX "HrEmployee_userId_key" ON "HrEmployee"("userId");

-- CreateIndex
CREATE UNIQUE INDEX "HrEmployee_teacherId_key" ON "HrEmployee"("teacherId");

-- CreateIndex
CREATE UNIQUE INDEX "HrEmployee_partyId_key" ON "HrEmployee"("partyId");

-- CreateIndex
CREATE INDEX "HrEmployee_category_statusId_idx" ON "HrEmployee"("category", "statusId");

-- CreateIndex
CREATE INDEX "HrEmployee_collegeId_departmentId_idx" ON "HrEmployee"("collegeId", "departmentId");

-- CreateIndex
CREATE INDEX "HrQualification_employeeId_idx" ON "HrQualification"("employeeId");

-- CreateIndex
CREATE INDEX "HrCareerRecord_employeeId_kind_idx" ON "HrCareerRecord"("employeeId", "kind");

-- CreateIndex
CREATE INDEX "HrDecision_employeeId_effectiveAt_idx" ON "HrDecision"("employeeId", "effectiveAt");

-- CreateIndex
CREATE INDEX "HrDecision_effectiveAt_idx" ON "HrDecision"("effectiveAt");

-- CreateIndex
CREATE UNIQUE INDEX "HrContract_number_key" ON "HrContract"("number");

-- CreateIndex
CREATE UNIQUE INDEX "HrContract_renewedFromId_key" ON "HrContract"("renewedFromId");

-- CreateIndex
CREATE INDEX "HrContract_employeeId_idx" ON "HrContract"("employeeId");

-- CreateIndex
CREATE INDEX "HrContract_endDate_idx" ON "HrContract"("endDate");

-- CreateIndex
CREATE UNIQUE INDEX "HrLoadAssignment_termId_employeeId_sectionId_key" ON "HrLoadAssignment"("termId", "employeeId", "sectionId");

-- CreateIndex
CREATE UNIQUE INDEX "HrLeaveType_nameAr_key" ON "HrLeaveType"("nameAr");

-- CreateIndex
CREATE UNIQUE INDEX "HrLeaveBalance_employeeId_typeId_year_key" ON "HrLeaveBalance"("employeeId", "typeId", "year");

-- CreateIndex
CREATE UNIQUE INDEX "HrLeaveRequest_number_key" ON "HrLeaveRequest"("number");

-- CreateIndex
CREATE INDEX "HrLeaveRequest_employeeId_fromDate_idx" ON "HrLeaveRequest"("employeeId", "fromDate");

-- CreateIndex
CREATE INDEX "HrLeaveRequest_status_idx" ON "HrLeaveRequest"("status");

-- CreateIndex
CREATE UNIQUE INDEX "HrWorkSchedule_nameAr_key" ON "HrWorkSchedule"("nameAr");

-- CreateIndex
CREATE INDEX "HrHoliday_fromDate_idx" ON "HrHoliday"("fromDate");

-- CreateIndex
CREATE INDEX "HrAttendance_date_idx" ON "HrAttendance"("date");

-- CreateIndex
CREATE UNIQUE INDEX "HrAttendance_employeeId_date_key" ON "HrAttendance"("employeeId", "date");

-- CreateIndex
CREATE INDEX "HrPayItem_employeeId_idx" ON "HrPayItem"("employeeId");

-- AddForeignKey
ALTER TABLE "HrEmployee" ADD CONSTRAINT "HrEmployee_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "HrEmployee" ADD CONSTRAINT "HrEmployee_teacherId_fkey" FOREIGN KEY ("teacherId") REFERENCES "Teacher"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "HrEmployee" ADD CONSTRAINT "HrEmployee_partyId_fkey" FOREIGN KEY ("partyId") REFERENCES "FinanceParty"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "HrEmployee" ADD CONSTRAINT "HrEmployee_collegeId_fkey" FOREIGN KEY ("collegeId") REFERENCES "College"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "HrEmployee" ADD CONSTRAINT "HrEmployee_departmentId_fkey" FOREIGN KEY ("departmentId") REFERENCES "Department"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "HrEmployee" ADD CONSTRAINT "HrEmployee_managerId_fkey" FOREIGN KEY ("managerId") REFERENCES "HrEmployee"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "HrEmployee" ADD CONSTRAINT "HrEmployee_scheduleId_fkey" FOREIGN KEY ("scheduleId") REFERENCES "HrWorkSchedule"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "HrQualification" ADD CONSTRAINT "HrQualification_employeeId_fkey" FOREIGN KEY ("employeeId") REFERENCES "HrEmployee"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "HrCareerRecord" ADD CONSTRAINT "HrCareerRecord_employeeId_fkey" FOREIGN KEY ("employeeId") REFERENCES "HrEmployee"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "HrDecision" ADD CONSTRAINT "HrDecision_employeeId_fkey" FOREIGN KEY ("employeeId") REFERENCES "HrEmployee"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "HrContract" ADD CONSTRAINT "HrContract_employeeId_fkey" FOREIGN KEY ("employeeId") REFERENCES "HrEmployee"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "HrContract" ADD CONSTRAINT "HrContract_renewedFromId_fkey" FOREIGN KEY ("renewedFromId") REFERENCES "HrContract"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "HrLoadAssignment" ADD CONSTRAINT "HrLoadAssignment_termId_fkey" FOREIGN KEY ("termId") REFERENCES "UniversityTerm"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "HrLoadAssignment" ADD CONSTRAINT "HrLoadAssignment_employeeId_fkey" FOREIGN KEY ("employeeId") REFERENCES "HrEmployee"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "HrLeaveBalance" ADD CONSTRAINT "HrLeaveBalance_employeeId_fkey" FOREIGN KEY ("employeeId") REFERENCES "HrEmployee"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "HrLeaveBalance" ADD CONSTRAINT "HrLeaveBalance_typeId_fkey" FOREIGN KEY ("typeId") REFERENCES "HrLeaveType"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "HrLeaveRequest" ADD CONSTRAINT "HrLeaveRequest_employeeId_fkey" FOREIGN KEY ("employeeId") REFERENCES "HrEmployee"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "HrLeaveRequest" ADD CONSTRAINT "HrLeaveRequest_typeId_fkey" FOREIGN KEY ("typeId") REFERENCES "HrLeaveType"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "HrAttendance" ADD CONSTRAINT "HrAttendance_employeeId_fkey" FOREIGN KEY ("employeeId") REFERENCES "HrEmployee"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "HrPayItem" ADD CONSTRAINT "HrPayItem_employeeId_fkey" FOREIGN KEY ("employeeId") REFERENCES "HrEmployee"("id") ON DELETE CASCADE ON UPDATE CASCADE;

