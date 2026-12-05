-- تصنيف الفصل إلزامي/اختياري يُشتق من رقمه (الأول والثاني إلزاميان). تحديث بيانات فقط بلا تغيير بنية.
UPDATE "Semester" SET "requireMandatoryCourses" = ("semesterNumber" IN (1, 2));
