-- قوالب Word المعتمدة للوثائق وربط خاناتها بمصادر البيانات.
CREATE TABLE "DocumentTemplate" (
    "id" TEXT NOT NULL,
    "typeId" TEXT NOT NULL,
    "fileName" TEXT NOT NULL,
    "data" BYTEA NOT NULL,
    "slots" JSONB NOT NULL,
    "fields" JSONB NOT NULL,
    "addVerify" BOOLEAN NOT NULL DEFAULT true,
    "status" TEXT NOT NULL DEFAULT 'DRAFT',
    "uploadedById" TEXT,
    "uploadedByName" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "activatedAt" TIMESTAMP(3),
    CONSTRAINT "DocumentTemplate_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "DocumentTemplate_typeId_status_idx" ON "DocumentTemplate"("typeId", "status");
ALTER TABLE "DocumentTemplate" ADD CONSTRAINT "DocumentTemplate_typeId_fkey" FOREIGN KEY ("typeId") REFERENCES "DocumentType"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "IssuedDocument" ADD COLUMN "templateId" TEXT;
ALTER TABLE "IssuedDocument" ADD CONSTRAINT "IssuedDocument_templateId_fkey" FOREIGN KEY ("templateId") REFERENCES "DocumentTemplate"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
