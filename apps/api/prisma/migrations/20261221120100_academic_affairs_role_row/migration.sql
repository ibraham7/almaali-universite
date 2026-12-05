INSERT INTO "Role" ("id", "code", "name", "description", "isActive", "createdAt", "updatedAt")
SELECT gen_random_uuid()::text, 'ACADEMIC_AFFAIRS', 'Academic Affairs', 'Academic settings, calendar, plans and decisions follow-up', true, now(), now()
WHERE NOT EXISTS (SELECT 1 FROM "Role" WHERE "code" = 'ACADEMIC_AFFAIRS');
