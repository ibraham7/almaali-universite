-- المقرر يُضاف إلى الخطة أولاً (بنوعه وساعاته ومتطلباته السابقة) ثم يوزَّع على الفصول.
-- لا يتغير أي مقرر موجود: كلها تبقى في فصولها.
ALTER TABLE "StudyPlanCourse" ALTER COLUMN "academicYearId" DROP NOT NULL;
ALTER TABLE "StudyPlanCourse" ALTER COLUMN "semesterId" DROP NOT NULL;

-- المستوى والفصل معاً أو لا شيء، والمقرر غير الموزَّع لا يتكرر في الخطة.
ALTER TABLE "StudyPlanCourse" ADD CONSTRAINT "StudyPlanCourse_placement_check" CHECK (("academicYearId" IS NULL) = ("semesterId" IS NULL));
CREATE UNIQUE INDEX "StudyPlanCourse_unplaced_key" ON "StudyPlanCourse"("studyPlanId", "courseId") WHERE "semesterId" IS NULL AND "status" = 'ACTIVE';
