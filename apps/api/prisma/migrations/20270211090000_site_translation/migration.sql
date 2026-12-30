-- النص الإنجليزي الاختياري لمحتوى الموقع التعريفي. الأصل العربي يبقى في مكانه ولا يتغيّر.
CREATE TABLE IF NOT EXISTS "SiteTranslation" (
    "id" TEXT NOT NULL,
    "entity" TEXT NOT NULL,
    "refId" TEXT NOT NULL,
    "field" TEXT NOT NULL,
    "value" TEXT NOT NULL,
    "updatedById" TEXT,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "SiteTranslation_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX IF NOT EXISTS "SiteTranslation_entity_refId_field_key" ON "SiteTranslation"("entity", "refId", "field");
