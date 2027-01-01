-- سبب بقاء الطالب في سنة أعلى مما تسمح به ساعات نجاحه (معادلة أو سجل سابق خارج النظام). فارغ للجميع افتراضياً.
ALTER TABLE "Student" ADD COLUMN "levelExceptionReason" TEXT;
