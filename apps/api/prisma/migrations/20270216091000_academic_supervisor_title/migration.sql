-- تسمية الجامعة: «المشرف الأكاديمي» بدل «المرشد الأكاديمي». تغيير اسم فقط، الصلاحيات كما هي.
-- النصوص الثابتة تُترجم بمطابقة نصها العربي، فيجب أن تطابق القاعدة ملفات اللغة.
UPDATE "JobRole" SET "nameAr" = 'مشرف أكاديمي' WHERE "code" = 'ADVISOR' AND "nameAr" = 'مرشد أكاديمي';
UPDATE "JobRole" SET "description" = REPLACE("description", 'المرشَدين', 'التابعين له') WHERE "code" = 'ADVISOR';
UPDATE "Permission" SET "nameAr" = REPLACE("nameAr", 'مرشد', 'مشرف'), "description" = REPLACE("description", 'مرشد', 'مشرف') WHERE "nameAr" LIKE '%مرشد%' OR "description" LIKE '%مرشد%';
UPDATE "HelpGuide" SET "title" = REPLACE("title", 'مرشد', 'مشرف'), "summary" = REPLACE("summary", 'مرشد', 'مشرف') WHERE "title" LIKE '%مرشد%' OR "summary" LIKE '%مرشد%';
UPDATE "HelpTopic" SET "title" = REPLACE("title", 'مرشد', 'مشرف'), "body" = REPLACE("body", 'مرشد', 'مشرف') WHERE "title" LIKE '%مرشد%' OR "body" LIKE '%مرشد%';
UPDATE "HelpGuideVersion" SET "snapshot" = REPLACE("snapshot"::text, 'مرشد', 'مشرف')::jsonb WHERE "snapshot"::text LIKE '%مرشد%';
