-- قياس يومي لتشغيل النظام: مدة التشغيل وعدد الطلبات ومجموع زمن الاستجابة (بلا أي بيانات مستخدمين).
CREATE TABLE "SystemDay" (
    "day" DATE NOT NULL,
    "firstAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "upSeconds" INTEGER NOT NULL DEFAULT 0,
    "requests" INTEGER NOT NULL DEFAULT 0,
    "totalMs" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "SystemDay_pkey" PRIMARY KEY ("day")
);
