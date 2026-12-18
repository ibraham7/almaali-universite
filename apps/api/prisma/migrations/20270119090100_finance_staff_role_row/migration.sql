INSERT INTO "Role" ("id", "code", "name", "description", "isActive", "createdAt", "updatedAt")
SELECT gen_random_uuid()::text, v.code::"RoleCode", v.name, v.description, true, now(), now()
FROM (
  SELECT 'FINANCE_STAFF', 'Finance Staff', 'Finance employee; detailed permissions are granted through job roles'
  UNION ALL SELECT 'HR_STAFF', 'HR Staff', 'Human resources employee; detailed permissions are granted through job roles'
  UNION ALL SELECT 'LIBRARY_STAFF', 'Library Staff', 'Library employee; detailed permissions are granted through job roles'
  UNION ALL SELECT 'QUALITY_OFFICE', 'Quality Office', 'Quality office employee; detailed permissions are granted through job roles'
  UNION ALL SELECT 'SECRETARIAT', 'Secretariat', 'Secretariat employee; detailed permissions are granted through job roles'
  UNION ALL SELECT 'FACULTY_STAFF', 'Faculty Staff', 'Faculty member; detailed permissions are granted through job roles'
) AS v(code, name, description)
WHERE NOT EXISTS (SELECT 1 FROM "Role" r WHERE r."code" = v.code::"RoleCode");
