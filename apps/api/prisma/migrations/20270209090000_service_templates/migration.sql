-- قالب الخدمة: سجل نسخه، وما يعبّئه الطالب عند تقديم الطلب.
ALTER TABLE "DocumentTemplate" ADD COLUMN "version" INTEGER, ADD COLUMN "note" TEXT, ADD COLUMN "activatedByName" TEXT, ADD COLUMN "stoppedAt" TIMESTAMP(3);
UPDATE "DocumentTemplate" t SET "version" = x.n FROM (SELECT "id", ROW_NUMBER() OVER (PARTITION BY "typeId" ORDER BY "activatedAt", "createdAt") AS n FROM "DocumentTemplate" WHERE "status" <> 'DRAFT') x WHERE x."id" = t."id";
CREATE UNIQUE INDEX "DocumentTemplate_typeId_version_key" ON "DocumentTemplate"("typeId", "version");
ALTER TABLE "StudentRequest" ADD COLUMN "formData" JSONB;
