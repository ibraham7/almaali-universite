-- دور «مدرّس مقررات» لإدخال علامات شعبه فقط: «عرض كشوف العلامات» كانت تفتح له كشوف كل الشعب ضمن النطاق.
DELETE FROM "JobRolePermission" jp
USING "JobRole" jr, "Permission" p
WHERE jp."jobRoleId" = jr."id" AND jp."permissionId" = p."id"
  AND jr."code" = 'FACULTY_MEMBER' AND p."key" = 'results.sheets.view';
