INSERT INTO "Role" ("id", "code", "name", "description", "isActive", "createdAt", "updatedAt")
SELECT gen_random_uuid()::text, 'FINANCE_STAFF', 'Finance Staff', 'Finance employee; detailed finance permissions are granted through job roles', true, now(), now()
WHERE NOT EXISTS (SELECT 1 FROM "Role" WHERE "code" = 'FINANCE_STAFF');
