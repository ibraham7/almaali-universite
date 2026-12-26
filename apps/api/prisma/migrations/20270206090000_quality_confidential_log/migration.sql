-- سجل العمليات كان يكتب اسم صاحب الشكوى السرّية، ويراه غير مكتب الجودة. يُزال الاسم من الأسطر السابقة ويبقى حدوث العملية.
UPDATE "AuditLog" l
SET "userId" = NULL, "details" = json_build_object('number', c."number", 'صاحبها', 'سرّي')::text
FROM "QaComplaint" c
WHERE l."action" = 'QA_COMPLAINT_SENT' AND l."entity" = 'QaComplaint' AND l."entityId" = c."id" AND c."confidential";
