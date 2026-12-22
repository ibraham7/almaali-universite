-- صلاحيات جديدة وربطها بالأدوار القائمة.
INSERT INTO "Permission" ("id","key","nameAr","description","module","page","action","isSensitive","isEnforced","isActive","createdAt","updatedAt") VALUES
  (gen_random_uuid(), 'oversight.kpi.view', 'مؤشرات الأداء والإنذارات المبكرة', 'نسب النجاح والحضور وسير الشعب والكشوف، والطلاب المحتاجون للمتابعة، ضمن النطاق ودون بيانات مالية.', 'oversight', 'kpi', 'VIEW', false, true, true, now(), now()),
  (gen_random_uuid(), 'oversight.early_warning.update', 'إرسال التنبيه المبكر', 'تنبيه الطالب ومرشده الأكاديمي بأسباب الإنذار.', 'oversight', 'early_warning', 'UPDATE', false, true, true, now(), now())
ON CONFLICT ("key") DO NOTHING;
INSERT INTO "JobRolePermission" ("jobRoleId","permissionId")
SELECT jr."id", p."id" FROM "JobRole" jr, "Permission" p
WHERE jr."code" IN ('DEPARTMENT_HEAD', 'DEAN', 'ACADEMIC_AFFAIRS') AND p."key" IN ('oversight.kpi.view', 'oversight.early_warning.update') ON CONFLICT DO NOTHING;
