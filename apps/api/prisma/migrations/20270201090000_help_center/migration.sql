-- مركز التوثيق والمساعدة: لوحات المنظومة وأدلتها وموضوعاتها وإصداراتها وصورها وطلبات تحديثها.
CREATE TYPE "HelpGuideStatus" AS ENUM ('DRAFT', 'PUBLISHED', 'ARCHIVED');
CREATE TYPE "HelpRequestStatus" AS ENUM ('NEW', 'IN_PROGRESS', 'DONE', 'REJECTED');

CREATE TABLE "HelpPanel" (
  "key" TEXT PRIMARY KEY,
  "reviewedPages" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  "isExcluded" BOOLEAN NOT NULL DEFAULT false,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE "HelpCategory" (
  "id" TEXT PRIMARY KEY,
  "nameAr" TEXT NOT NULL,
  "sortOrder" INTEGER NOT NULL DEFAULT 0
);
CREATE TABLE "HelpGuide" (
  "id" TEXT PRIMARY KEY,
  "panelKey" TEXT NOT NULL,
  "categoryId" TEXT REFERENCES "HelpCategory"("id") ON DELETE SET NULL ON UPDATE CASCADE,
  "title" TEXT NOT NULL,
  "summary" TEXT NOT NULL DEFAULT '',
  "audience" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  "status" "HelpGuideStatus" NOT NULL DEFAULT 'DRAFT',
  "version" INTEGER NOT NULL DEFAULT 0,
  "hasChanges" BOOLEAN NOT NULL DEFAULT true,
  "publishedAt" TIMESTAMP(3),
  "updatedByName" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL
);
CREATE INDEX "HelpGuide_panelKey_status_idx" ON "HelpGuide"("panelKey", "status");
CREATE TABLE "HelpTopic" (
  "id" TEXT PRIMARY KEY,
  "guideId" TEXT NOT NULL REFERENCES "HelpGuide"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  "title" TEXT NOT NULL,
  "body" TEXT NOT NULL DEFAULT '',
  "videoUrl" TEXT,
  "mediaIds" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  "sortOrder" INTEGER NOT NULL DEFAULT 0,
  "updatedAt" TIMESTAMP(3) NOT NULL
);
CREATE INDEX "HelpTopic_guideId_sortOrder_idx" ON "HelpTopic"("guideId", "sortOrder");
CREATE TABLE "HelpGuideVersion" (
  "id" TEXT PRIMARY KEY,
  "guideId" TEXT NOT NULL REFERENCES "HelpGuide"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  "version" INTEGER NOT NULL,
  "note" TEXT NOT NULL DEFAULT '',
  "snapshot" JSONB NOT NULL,
  "publishedByName" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE UNIQUE INDEX "HelpGuideVersion_guideId_version_key" ON "HelpGuideVersion"("guideId", "version");
CREATE TABLE "HelpMedia" (
  "id" TEXT PRIMARY KEY,
  "fileName" TEXT NOT NULL,
  "mimeType" TEXT NOT NULL,
  "sizeBytes" INTEGER NOT NULL,
  "data" BYTEA NOT NULL,
  "uploadedByName" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE "HelpUpdateRequest" (
  "id" TEXT PRIMARY KEY,
  "panelKey" TEXT NOT NULL,
  "guideId" TEXT REFERENCES "HelpGuide"("id") ON DELETE SET NULL ON UPDATE CASCADE,
  "text" TEXT NOT NULL,
  "status" "HelpRequestStatus" NOT NULL DEFAULT 'NEW',
  "reply" TEXT,
  "createdById" TEXT NOT NULL,
  "createdByName" TEXT,
  "handledByName" TEXT,
  "handledAt" TIMESTAMP(3),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX "HelpUpdateRequest_status_createdAt_idx" ON "HelpUpdateRequest"("status", "createdAt");
CREATE INDEX "HelpUpdateRequest_createdById_idx" ON "HelpUpdateRequest"("createdById");
