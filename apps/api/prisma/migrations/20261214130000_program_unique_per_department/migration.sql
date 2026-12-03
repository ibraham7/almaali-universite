-- اسم البرنامج مشتق من نوعه (بكالوريوس/دبلوم...)، وكل برنامج يحمل كلية قسمه، فكان الفريد على (الكلية، الاسم)
-- يمنع إضافة بكالوريوس لقسم ثانٍ في الكلية نفسها. الفرادة الصحيحة: (القسم، الاسم) وهي قائمة أصلاً.
DROP INDEX IF EXISTS "Program_collegeId_nameAr_key";

-- برامج الكلية التي بلا قسم تبقى فريدة بالاسم داخل الكلية.
CREATE UNIQUE INDEX "Program_collegeId_nameAr_no_department_key" ON "Program"("collegeId", "nameAr") WHERE "departmentId" IS NULL;
