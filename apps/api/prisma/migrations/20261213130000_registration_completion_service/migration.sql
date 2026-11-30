-- خدمة «إكمال التسجيل»: يقدّمها الطالب بعد إنشاء حسابه (البيانات والوثائق)، وتراجعها الجهة المختصة وتطلب النواقص، وتتابع حالتها من «طلباتي».
INSERT INTO "AffairsService" ("id", "code", "nameAr", "description", "isActive", "expectedDays", "attachmentsNote", "requiredData", "updatedAt")
SELECT gen_random_uuid(), 'REGISTRATION_COMPLETION', 'إكمال التسجيل',
  'استكمال بيانات الطالب المقبول مسبقًا ورفع الوثائق والثبوتيات المطلوبة للتسجيل. لا تغني هذه الخدمة عن إجراءات القبول والمفاضلة المعتمدة لدى الوزارة.',
  true, 5,
  'صورة الهوية أو جواز السفر، الشهادة الثانوية، صورة شخصية، وأي وثيقة تطلبها الجامعة.',
  'اكتب في التفاصيل أي معلومة ناقصة أو تغيّرت في بياناتك الشخصية.',
  CURRENT_TIMESTAMP
WHERE NOT EXISTS (SELECT 1 FROM "AffairsService" WHERE "code" = 'REGISTRATION_COMPLETION');
