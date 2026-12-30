# الترجمة ومصطلحاتها

- كل نص ظاهر له مفتاح واحد وقيمتان: `locales/ar/<ملف>.json` و`locales/en/<ملف>.json`. لا يُكتب أي نص داخل الصفحات.
- `common` للكلمات المشتركة، `nav` للقوائم وعناوين الصفحات، `auth` للدخول، `account` لـ«حسابي»، ولكل وحدة ملف باسمها (يُحمَّل عبر `loadModule`).
- الفحص: `pnpm --filter web i18n:check` و`pnpm --filter api i18n:check`. يعمل أيضاً مع كل build: أي نص جديد مكتوب مباشرة يوقف البناء.
- قيمة تُحفظ في القاعدة أو تُقارَن كما هي: يوضع `// i18n-data` على سطرها أو فوقه، وتُعرَض عبر `tTerm`.
- اللغة للعرض فقط: لا تُقارَن القيم المترجَمة ولا تُرسَل إلى الخادم.

| العربية | English |
| --- | --- |
| كلية | College |
| قسم (علمي) | Department |
| برنامج / اختصاص | Program / Specialization |
| خطة دراسية | Study plan |
| مقرر | Course |
| شعبة | Section |
| فصل دراسي | Semester |
| ساعة معتمدة | Credit hour |
| الرقم الجامعي | University ID |
| كشف علامات | Grade sheet |
| تظلّم | Appeal |
| مسجّل الجامعة | University Registrar |
| المرشد الأكاديمي | Academic Advisor |
| عضو هيئة تدريسية | Faculty member |
| مراقب امتحان | Invigilator |
| شؤون الطلاب | Student Affairs |
| الشؤون العلمية والأكاديمية | Scientific and Academic Affairs |
| ضمان الجودة | Quality Assurance |
| وحدة (إدارية) | Unit |
| طلب | Request |
| معاملة / إحالة | Transaction / Referral |
| اعتماد | Approval |
| تفويض | Delegation |
| إجازة / إذن | Leave / Permit |
| ذمم | Outstanding dues |
| سند قبض / دفع | Receipt / Payment voucher |
| عهدة | Custody |
| مستودع | Warehouse |
| إعارة | Loan |
| سجل التدقيق | Audit log |
| التقدير | Rating |
| العلامة | Grade |
| رقم الاكتتاب | Subscription number |
| مقرر | Course |
| المدرّس | Instructor |
| لجنة الرصد | Grade recording committee |
| حرمان | Barring / Barred |
| النصاب | Required load / Teaching load |
| كشف رواتب | Payroll sheet |
| سند | Voucher |
| الصندوق | Cashbox |
| جرد | Stocktake |
| معيار / محور / متطلب | Standard / Area / Requirement |
| تقييم (جودة) | Assessment |
| دليل (جودة / مساعدة) | Evidence / Guide |
