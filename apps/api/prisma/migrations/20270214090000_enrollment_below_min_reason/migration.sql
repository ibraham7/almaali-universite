-- سبب التسجيل بأقل من الحد الأدنى للساعات (يكتبه الطالب أو من سجّل له، ويراه المشرف الأكاديمي).
ALTER TABLE "StudentEnrollment" ADD COLUMN "belowMinReason" TEXT;
