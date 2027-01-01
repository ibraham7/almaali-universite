-- استثناء الطالب من شرط الدفعة الأولى: يطلبه المشرف الأكاديمي بسبب مكتوب وتبتّ فيه المالية.
CREATE TYPE "PaymentExceptionStatus" AS ENUM ('PENDING', 'APPROVED', 'REJECTED');

CREATE TABLE "StudentPaymentException" (
    "id" TEXT NOT NULL,
    "studentId" TEXT NOT NULL,
    "semesterId" TEXT NOT NULL,
    "reason" TEXT NOT NULL,
    "status" "PaymentExceptionStatus" NOT NULL DEFAULT 'PENDING',
    "requestedById" TEXT NOT NULL,
    "decidedById" TEXT,
    "decidedAt" TIMESTAMP(3),
    "decisionNote" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "StudentPaymentException_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "StudentPaymentException_studentId_idx" ON "StudentPaymentException"("studentId");
CREATE INDEX "StudentPaymentException_semesterId_status_idx" ON "StudentPaymentException"("semesterId", "status");

-- يستفيد الطالب من الاستثناء مرة واحدة طوال دراسته. الطلب المرفوض لا يُحتسب.
CREATE UNIQUE INDEX "StudentPaymentException_once_per_student" ON "StudentPaymentException"("studentId") WHERE "status" IN ('PENDING', 'APPROVED');
