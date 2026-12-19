-- أنواع الحسابات الأساسية: مدير النظام الأعلى، مدير النظام، مشرف النظام، موظف، طالب، عضو هيئة تدريسية.
-- الأدوار الأخرى (المسجّل، الشؤون، المرشد، المالية...) صارت أدوارًا وظيفية تُسند للحساب.

INSERT INTO "Role" ("id", "code", "name", "description", "isActive", "createdAt", "updatedAt") VALUES
  (gen_random_uuid()::text, 'SUPER_ADMIN', 'مدير النظام الأعلى', 'البنية العامة للمنظومة والإعدادات الحساسة والأمان وإدارة الصلاحيات.', true, now(), now()),
  (gen_random_uuid()::text, 'SYSTEM_SUPERVISOR', 'مشرف النظام', 'متابعة المنظومة والاطلاع على سجلاتها وتقاريرها.', true, now(), now()),
  (gen_random_uuid()::text, 'EMPLOYEE', 'موظف', 'حساب موظف؛ صلاحياته من أدواره الوظيفية.', true, now(), now())
ON CONFLICT ("code") DO NOTHING;

UPDATE "Role" SET "name" = 'مدير النظام' WHERE "code" = 'SYSTEM_ADMIN';
UPDATE "Role" SET "name" = 'طالب' WHERE "code" = 'STUDENT';
UPDATE "Role" SET "name" = 'عضو هيئة تدريسية' WHERE "code" = 'FACULTY_STAFF';

-- 1) من كان نوع حسابه دورًا وظيفيًا: يُسند له الدور الوظيفي المقابل (على مستوى الجامعة) فلا يخسر شيئًا.
INSERT INTO "RoleAssignment" ("id", "userId", "jobRoleId", "scopeType", "startsAt", "isActive", "createdAt")
SELECT gen_random_uuid()::text, u."id", jr."id", 'UNIVERSITY', now(), true, now()
FROM "User" u
JOIN "Role" r ON r."id" = u."roleId"
JOIN "JobRole" jr ON jr."legacyRole" = r."code"
WHERE r."code" IN ('REGISTRAR', 'ACADEMIC_AFFAIRS', 'AFFAIRS_STAFF', 'ADVISOR', 'SITE_EDITOR', 'FINANCE_STAFF', 'HR_STAFF', 'LIBRARY_STAFF', 'QUALITY_OFFICE', 'SECRETARIAT')
  AND NOT EXISTS (
    SELECT 1 FROM "RoleAssignment" ra
    WHERE ra."userId" = u."id" AND ra."jobRoleId" = jr."id" AND ra."isActive" = true AND ra."scopeType" = 'UNIVERSITY'
  );

-- 2) ثم يصبح نوع حسابه: عضو هيئة تدريسية للمرشد، وموظف للبقية (فقط إن وُجد دوره الوظيفي المقابل).
UPDATE "User" u SET "roleId" = (SELECT "id" FROM "Role" WHERE "code" = 'FACULTY_STAFF')
FROM "Role" r
WHERE r."id" = u."roleId" AND r."code" = 'ADVISOR'
  AND EXISTS (SELECT 1 FROM "JobRole" jr WHERE jr."legacyRole" = 'ADVISOR');

UPDATE "User" u SET "roleId" = (SELECT "id" FROM "Role" WHERE "code" = 'EMPLOYEE')
FROM "Role" r
WHERE r."id" = u."roleId"
  AND r."code" IN ('REGISTRAR', 'ACADEMIC_AFFAIRS', 'AFFAIRS_STAFF', 'SITE_EDITOR', 'FINANCE_STAFF', 'HR_STAFF', 'LIBRARY_STAFF', 'QUALITY_OFFICE', 'SECRETARIAT')
  AND EXISTS (SELECT 1 FROM "JobRole" jr WHERE jr."legacyRole" = r."code");

-- 3) مدراء النظام الحاليون يصبحون «مدير النظام الأعلى» فلا يفقدون إدارة الصلاحيات.
UPDATE "User" SET "roleId" = (SELECT "id" FROM "Role" WHERE "code" = 'SUPER_ADMIN')
WHERE "roleId" = (SELECT "id" FROM "Role" WHERE "code" = 'SYSTEM_ADMIN');

-- الدور الوظيفي الجاهز «عضو هيئة تدريسية» (إدخال العلامات) كان يحمل اسم نوع الحساب نفسه؛ يُميَّز إن بقي باسمه الافتراضي.
UPDATE "JobRole" SET "nameAr" = 'مدرّس مقررات (إدخال العلامات)', "updatedAt" = CURRENT_TIMESTAMP
WHERE "code" = 'FACULTY_MEMBER' AND "nameAr" = 'عضو هيئة تدريسية';
