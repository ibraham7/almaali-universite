-- CreateTable
CREATE TABLE "Letter" (
    "id" TEXT NOT NULL,
    "direction" TEXT NOT NULL,
    "year" INTEGER NOT NULL,
    "seq" INTEGER NOT NULL,
    "date" DATE NOT NULL,
    "externalNo" TEXT,
    "externalDate" DATE,
    "party" TEXT NOT NULL,
    "subject" TEXT NOT NULL,
    "summary" TEXT,
    "category" TEXT,
    "priority" TEXT NOT NULL DEFAULT 'NORMAL',
    "confidential" BOOLEAN NOT NULL DEFAULT false,
    "dueOn" DATE,
    "status" TEXT NOT NULL DEFAULT 'OPEN',
    "archiveRef" TEXT,
    "closedAt" TIMESTAMP(3),
    "replyToId" TEXT,
    "createdById" TEXT,
    "createdByName" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Letter_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "LetterReferral" (
    "id" TEXT NOT NULL,
    "letterId" TEXT NOT NULL,
    "toUserId" TEXT NOT NULL,
    "toName" TEXT NOT NULL,
    "fromName" TEXT,
    "instruction" TEXT NOT NULL,
    "dueOn" DATE,
    "status" TEXT NOT NULL DEFAULT 'PENDING',
    "response" TEXT,
    "respondedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "LetterReferral_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Survey" (
    "id" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "intro" TEXT,
    "kind" TEXT NOT NULL DEFAULT 'GENERAL',
    "audience" TEXT NOT NULL DEFAULT 'STUDENTS',
    "collegeId" TEXT,
    "opensOn" DATE,
    "closesOn" DATE,
    "status" TEXT NOT NULL DEFAULT 'DRAFT',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Survey_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SurveyQuestion" (
    "id" TEXT NOT NULL,
    "surveyId" TEXT NOT NULL,
    "position" INTEGER NOT NULL,
    "type" TEXT NOT NULL,
    "text" TEXT NOT NULL,
    "options" TEXT[],
    "required" BOOLEAN NOT NULL DEFAULT true,

    CONSTRAINT "SurveyQuestion_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SurveyTicket" (
    "surveyId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "target" TEXT NOT NULL DEFAULT '',

    CONSTRAINT "SurveyTicket_pkey" PRIMARY KEY ("surveyId","userId","target")
);

-- CreateTable
CREATE TABLE "SurveyResponse" (
    "id" TEXT NOT NULL,
    "surveyId" TEXT NOT NULL,
    "sectionId" TEXT,

    CONSTRAINT "SurveyResponse_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SurveyAnswer" (
    "responseId" TEXT NOT NULL,
    "questionId" TEXT NOT NULL,
    "score" INTEGER,
    "value" TEXT,

    CONSTRAINT "SurveyAnswer_pkey" PRIMARY KEY ("responseId","questionId")
);

-- CreateTable
CREATE TABLE "Reminder" (
    "id" TEXT NOT NULL,
    "kind" TEXT NOT NULL DEFAULT 'DHIKR',
    "text" TEXT NOT NULL,
    "source" TEXT,
    "audience" TEXT NOT NULL DEFAULT 'ALL',
    "period" TEXT NOT NULL DEFAULT 'ANY',
    "startsOn" DATE,
    "endsOn" DATE,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Reminder_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "Letter_status_idx" ON "Letter"("status");

-- CreateIndex
CREATE INDEX "Letter_date_idx" ON "Letter"("date");

-- CreateIndex
CREATE UNIQUE INDEX "Letter_direction_year_seq_key" ON "Letter"("direction", "year", "seq");

-- CreateIndex
CREATE INDEX "LetterReferral_letterId_idx" ON "LetterReferral"("letterId");

-- CreateIndex
CREATE INDEX "LetterReferral_toUserId_status_idx" ON "LetterReferral"("toUserId", "status");

-- CreateIndex
CREATE INDEX "SurveyResponse_surveyId_sectionId_idx" ON "SurveyResponse"("surveyId", "sectionId");

-- CreateIndex
CREATE INDEX "SurveyAnswer_questionId_idx" ON "SurveyAnswer"("questionId");

-- AddForeignKey
ALTER TABLE "Letter" ADD CONSTRAINT "Letter_replyToId_fkey" FOREIGN KEY ("replyToId") REFERENCES "Letter"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LetterReferral" ADD CONSTRAINT "LetterReferral_letterId_fkey" FOREIGN KEY ("letterId") REFERENCES "Letter"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SurveyQuestion" ADD CONSTRAINT "SurveyQuestion_surveyId_fkey" FOREIGN KEY ("surveyId") REFERENCES "Survey"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SurveyTicket" ADD CONSTRAINT "SurveyTicket_surveyId_fkey" FOREIGN KEY ("surveyId") REFERENCES "Survey"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SurveyResponse" ADD CONSTRAINT "SurveyResponse_surveyId_fkey" FOREIGN KEY ("surveyId") REFERENCES "Survey"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SurveyAnswer" ADD CONSTRAINT "SurveyAnswer_responseId_fkey" FOREIGN KEY ("responseId") REFERENCES "SurveyResponse"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SurveyAnswer" ADD CONSTRAINT "SurveyAnswer_questionId_fkey" FOREIGN KEY ("questionId") REFERENCES "SurveyQuestion"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- أذكار ابتدائية ثابتة المصدر، تُعدَّل أو تُوقف من صفحة «الأذكار والتذكيرات».
INSERT INTO "Reminder" ("id","kind","text","source","updatedAt") VALUES
  (gen_random_uuid(), 'DHIKR', 'سبحان الله وبحمده، سبحان الله العظيم', 'متفق عليه', now()),
  (gen_random_uuid(), 'DHIKR', 'لا حول ولا قوة إلا بالله', 'متفق عليه', now()),
  (gen_random_uuid(), 'DHIKR', 'رَبِّ زِدْنِي عِلْمًا', 'سورة طه: 114', now()),
  (gen_random_uuid(), 'DHIKR', 'حَسْبُنَا اللَّهُ وَنِعْمَ الْوَكِيلُ', 'سورة آل عمران: 173', now()),
  (gen_random_uuid(), 'DHIKR', 'اللهم صلِّ وسلِّم على نبينا محمد', NULL, now()),
  (gen_random_uuid(), 'DHIKR', 'أستغفر الله وأتوب إليه', NULL, now());
