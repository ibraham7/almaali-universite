import type { PermissionAction, RoleCode } from '../generated/prisma/client.js';

// السجل المركزي للصلاحيات: المصدر الوحيد. يُزامَن مع قاعدة البيانات عند تشغيل الخادم،
// فأي موديول جديد يضيف صلاحياته هنا فتظهر تلقائياً في شاشة الأدوار. لا تُنشأ الصلاحيات من الواجهة.
// المفتاح التقني ثابت بصيغة: الموديول.الصفحة.العملية ولا يُغيَّر بعد اعتماده.

export interface PermissionDef {
  key: string;
  nameAr: string;
  description: string;
  module: string;
  page: string;
  action: PermissionAction;
  sensitive?: boolean;
  // true فقط للصلاحيات التي يفرضها الخادم فعلياً بـ @RequirePermission. البقية موثّقة وتُفرض بعد ترحيل الصفحات.
  enforced?: boolean;
}

export const MODULE_LABELS: Record<string, string> = {
  access: 'الأدوار والصلاحيات',
  users: 'المستخدمون',
  academic: 'الهيكل الأكاديمي',
  calendar: 'التقويم الجامعي',
  registration: 'القبول والتسجيل',
  students: 'شؤون الطلاب',
  teaching: 'التدريس والحضور',
  results: 'النتائج والدرجات',
  finance: 'الشؤون المالية',
  hr: 'الموارد البشرية',
  library: 'المكتبة',
  stores: 'المستودعات',
  correspondence: 'المراسلات والأرشفة',
  quality: 'الجودة والاستبيانات',
  reminders: 'الأذكار والتذكيرات',
  requests: 'طلبات الطلاب',
  settings: 'الإعدادات',
  site: 'الموقع الإلكتروني',
  oversight: 'المتابعة والرقابة',
  help: 'مركز التوثيق والمساعدة',
  central: 'الإدارة المركزية',
};

const d = (module: string, page: string, action: PermissionAction, nameAr: string, description: string, opts: { sensitive?: boolean; enforced?: boolean } = {}): PermissionDef => ({
  key: `${module}.${page}.${action.toLowerCase()}`, nameAr, description, module, page, action, ...opts,
});

export const PERMISSIONS: PermissionDef[] = [
  // --- الأدوار والصلاحيات (مفروضة فعلياً على مسارات شاشة الحوكمة) ---
  d('access', 'roles', 'VIEW', 'عرض الأدوار الوظيفية', 'استعراض الأدوار وصلاحياتها والمستخدمين المرتبطين بها.', { enforced: true }),
  d('access', 'roles', 'MANAGE', 'إنشاء الأدوار وتعديلها وتعطيلها', 'إنشاء دور جديد وتعديل بياناته وتفعيله أو تعطيله دون حذف.', { sensitive: true, enforced: true }),
  d('access', 'role_permissions', 'UPDATE', 'تعديل صلاحيات الدور', 'إضافة صلاحيات لدور أو سحبها منه، وينعكس ذلك على كل شاغليه.', { sensitive: true, enforced: true }),
  d('access', 'permissions', 'VIEW', 'عرض سجل الصلاحيات', 'استعراض السجل المركزي للصلاحيات والبحث فيه.', { enforced: true }),
  d('access', 'assignments', 'MANAGE', 'إسناد الأدوار للمستخدمين', 'إسناد دور لمستخدم بنطاق ومدة وسحبه، ضمن حدود نطاق المنفّذ.', { sensitive: true, enforced: true }),
  d('access', 'overrides', 'MANAGE', 'منح أو سحب صلاحية لمستخدم', 'منح صلاحية لمستخدم محدد أو سحبها منه دون التأثير على بقية شاغلي الدور.', { sensitive: true, enforced: true }),
  d('access', 'delegations', 'MANAGE', 'إدارة التفويضات', 'تفويض صلاحية أو مهام دور لمستخدم لفترة محددة وإلغاؤه.', { enforced: true }),
  d('access', 'profile', 'VIEW', 'عرض ملف صلاحيات مستخدم', 'عرض الصلاحيات الفعلية لمستخدم ومصدر كل صلاحية.', { enforced: true }),
  d('access', 'conflicts', 'VIEW', 'عرض تعارض الصلاحيات', 'اكتشاف المستخدمين الذين يجمعون صلاحيات متعارضة.', { enforced: true }),
  d('access', 'audit', 'VIEW', 'عرض سجل عمليات الصلاحيات', 'استعراض سجل كل تعديلات الأدوار والإسناد والتفويض.', { sensitive: true, enforced: true }),

  // --- المستخدمون (صفحة المستخدمين مُرحَّلة كمثال حي) ---
  d('users', 'accounts', 'VIEW', 'عرض الحسابات', 'استعراض حسابات المستخدمين وحالاتها.', { sensitive: true, enforced: true }),
  d('users', 'accounts', 'CREATE', 'إنشاء حساب إداري', 'إنشاء حسابات الموظفين والإداريين.', { sensitive: true, enforced: true }),
  d('users', 'accounts', 'UPDATE', 'تعديل الحسابات', 'تفعيل الحسابات وإيقافها وتغيير دور الدخول.', { sensitive: true, enforced: true }),
  d('users', 'accounts', 'DELETE', 'حذف الحسابات غير المرتبطة', 'حذف نهائي لحسابات غير مرتبطة بأي سجل في النظام. الحسابات المرتبطة تُعطَّل ولا تُحذف.', { sensitive: true, enforced: true }),
  d('users', 'import', 'MANAGE', 'استيراد بيانات الطلاب', 'إدارة بيانات الطلاب واستيرادها.', { sensitive: true }),

  // --- التدريس وحضور المحاضرات ---
  d('teaching', 'attendance', 'UPDATE', 'تسجيل حضور محاضراته', 'المدرّس يسجّل حضور طلاب شعبه فقط (بعد ربط اسمه بحسابه).', { enforced: true }),
  d('teaching', 'attendance', 'VIEW', 'عرض حضور المحاضرات', 'الاطلاع على حضور الشعب ونسب الغياب ضمن النطاق.', { enforced: true }),
  d('teaching', 'attendance', 'MANAGE', 'تسجيل الحضور نيابة عن المدرّس', 'تسجيل حضور أي شعبة ضمن النطاق وتصحيحه.', { sensitive: true, enforced: true }),

  // --- الهيكل الأكاديمي ---
  d('academic', 'structure', 'VIEW', 'عرض الهيكل الأكاديمي', 'استعراض الكليات والأقسام والبرامج.'),
  d('academic', 'structure', 'MANAGE', 'إدارة الهيكل الأكاديمي', 'إضافة الكليات والأقسام والبرامج وتعديلها.'),
  d('academic', 'courses', 'VIEW', 'عرض المقررات', 'استعراض المقررات الدراسية.'),
  d('academic', 'courses', 'MANAGE', 'إدارة المقررات', 'إضافة المقررات وتعديلها واستيرادها.'),
  d('academic', 'study_plans', 'VIEW', 'عرض الخطط الدراسية', 'استعراض الخطط الدراسية ومقرراتها.'),
  d('academic', 'study_plans', 'MANAGE', 'إدارة الخطط الدراسية', 'إنشاء الخطط الدراسية وتعديلها ونشرها.'),
  d('academic', 'calendar', 'MANAGE', 'إدارة التقويم الأكاديمي', 'إدارة السنوات والفصول الدراسية.'),
  d('academic', 'facilities', 'MANAGE', 'إدارة القاعات والمدرّسين', 'إدارة القاعات الدراسية وبيانات المدرّسين.'),

  // --- التقويم الجامعي: الفصول وحالاتها والمواعيد المركزية وإشعاراتها والإغلاق والأرشفة ---
  d('calendar', 'terms', 'VIEW', 'عرض التقويم الجامعي', 'استعراض الفصول الأكاديمية ومواعيدها وأرشيفها.', { enforced: true }),
  d('calendar', 'terms', 'MANAGE', 'إدارة الفصول الأكاديمية', 'إنشاء الفصول وتعديل بياناتها وربط فصول الخطط بها (تجهيز الفصل). لا تشمل نقله بين المراحل ولا إغلاقه.', { enforced: true }),
  d('calendar', 'stages', 'UPDATE', 'نقل الفصل بين مراحله', 'نقل الفصل للمرحلة التالية أو إرجاعه لمرحلة سابقة، أو طلب ذلك إن كانت المرحلة تحتاج اعتمادًا.', { enforced: true }),
  d('calendar', 'terms', 'APPROVE', 'الإغلاق الأكاديمي', 'إغلاق الفصل أكاديميًا بعد استكمال متطلباته، أو طلب إغلاقه إن كان الإغلاق يحتاج اعتمادًا.', { sensitive: true, enforced: true }),
  d('calendar', 'reopening', 'APPROVE', 'إعادة فتح فصل مغلق', 'إعادة فتح فصل مغلق أكاديميًا مع ذكر السبب، أو طلب ذلك إن احتاج اعتمادًا.', { sensitive: true, enforced: true }),
  d('calendar', 'archiving', 'APPROVE', 'أرشفة الفصل', 'أرشفة فصل مغلق وحفظ لقطة ثابتة من بياناته، أو طلب ذلك إن احتاج اعتمادًا.', { sensitive: true, enforced: true }),
  d('calendar', 'stage_requests', 'APPROVE', 'اعتماد طلبات المراحل والإغلاق', 'اعتماد طلبات نقل الفصل وإغلاقه وإعادة فتحه وأرشفته أو رفضها، حسب ما تحدده صلاحيات المراحل.', { sensitive: true, enforced: true }),
  d('calendar', 'events', 'CREATE', 'إنشاء المواعيد', 'إضافة مواعيد للتقويم الجامعي ضمن الأنواع المسموحة.', { enforced: true }),
  d('calendar', 'events', 'UPDATE', 'تعديل المواعيد وتمديدها', 'تعديل مواعيد التقويم أو تمديدها ضمن الأنواع المسموحة.', { enforced: true }),
  d('calendar', 'events', 'DELETE', 'إلغاء المواعيد', 'إلغاء موعد من التقويم مع ذكر السبب.', { enforced: true }),
  d('calendar', 'notifications', 'MANAGE', 'إدارة إشعارات التقويم', 'ضبط الإشعارات المرتبطة بالمواعيد: المحتوى والفئات والتوقيت.', { enforced: true }),
  d('calendar', 'policies', 'MANAGE', 'صلاحيات أنواع المواعيد', 'تحديد الأدوار المخوّلة بإنشاء كل نوع من المواعيد وتعديله وإلغائه.', { sensitive: true, enforced: true }),

  // --- القبول والتسجيل ---
  d('registration', 'periods', 'VIEW', 'عرض فترات التسجيل', 'استعراض فترات التسجيل.'),
  d('registration', 'periods', 'MANAGE', 'إدارة فترات التسجيل', 'فتح فترات التسجيل وإغلاقها وتعديلها.'),
  d('registration', 'sections', 'MANAGE', 'إدارة الشعب والجداول', 'إدارة الشعب الدراسية وجداولها.'),
  d('registration', 'enrollments', 'VIEW', 'عرض تسجيلات الطلاب', 'استعراض تسجيلات الطلاب ومتابعتها.'),
  d('registration', 'enrollments', 'CREATE', 'تسجيل الطالب لمقرراته', 'تسجيل الطالب بنفسه ضمن فترات التسجيل.'),
  d('registration', 'enrollments', 'APPROVE', 'اعتماد التسجيل (الإرشاد)', 'اعتماد أو رفض تسجيلات الطلاب التابعين له.'),
  d('registration', 'monitor', 'VIEW', 'متابعة التسجيل الأكاديمي', 'متابعة التسجيل على مستوى الجامعة.'),

  // --- شؤون الطلاب ---
  d('students', 'records', 'VIEW', 'عرض سجلات الطلاب', 'استعراض بيانات الطلاب.'),
  d('students', 'records', 'UPDATE', 'تعديل سجلات الطلاب', 'تعديل بيانات الطلاب ونقلهم وحالاتهم.'),
  d('students', 'requests', 'VIEW', 'عرض طلبات الطلاب', 'استعراض طلبات الخدمات.'),
  d('students', 'requests', 'UPDATE', 'معالجة طلبات الطلاب', 'استلام الطلبات ومعالجتها والرد عليها.'),
  d('students', 'services', 'MANAGE', 'إدارة خدمات الشؤون', 'إضافة خدمات الشؤون وتفعيلها وإيقافها.'),
  d('students', 'staff', 'MANAGE', 'إدارة موظفي الشؤون', 'توزيع المهام على موظفي الشؤون ومتابعتهم.'),

  // --- النتائج والدرجات ---
  d('results', 'grades', 'VIEW', 'عرض الدرجات', 'استعراض نتائج الطلاب ودرجاتهم.', { sensitive: true }),
  d('results', 'grades', 'CREATE', 'إدخال الدرجات', 'إدخال درجات المقررات.', { sensitive: true, enforced: true }),
  d('results', 'grades', 'APPROVE', 'اعتماد الدرجات', 'اعتماد النتائج وإعلانها.', { sensitive: true }),
  d('results', 'grades', 'EXPORT', 'تصدير الدرجات', 'تصدير كشوف الدرجات.', { sensitive: true }),
  d('results', 'sheets', 'VIEW', 'عرض كشوف العلامات', 'استعراض كشوف علامات الشعب وحالتها ضمن النطاق.', { sensitive: true, enforced: true }),
  d('results', 'sheets', 'UPDATE', 'إدارة كشوف العلامات', 'إنشاء الكشوف وتعريف مكوّناتها وموعد القفل وإعادة فتحها والإدخال نيابة عن الأستاذ وربط الأساتذة بحساباتهم.', { sensitive: true, enforced: true }),
  d('results', 'exam_types', 'MANAGE', 'إدارة أنواع الامتحانات', 'تعريف أنواع الامتحانات (أعمال فصل، نصفي، نهائي، عملي...) التي تُبنى منها مكوّنات العلامة.', { enforced: true }),
  d('results', 'department_approval', 'APPROVE', 'اعتماد رئيس القسم للعلامات', 'مرحلة اعتماد رئيس القسم لكشوف العلامات ضمن قسمه.', { sensitive: true, enforced: true }),
  d('results', 'dean_approval', 'APPROVE', 'اعتماد العميد للعلامات', 'مرحلة اعتماد العميد لكشوف العلامات ضمن كليته.', { sensitive: true, enforced: true }),
  d('results', 'final_approval', 'APPROVE', 'الاعتماد النهائي للعلامات', 'المرحلة الأخيرة من الاعتماد (قسم الامتحانات) قبل النشر.', { sensitive: true, enforced: true }),
  d('results', 'publication', 'MANAGE', 'نشر النتائج وسحبها', 'نشر النتائج المعتمدة للطلاب أو سحبها من النشر.', { sensitive: true, enforced: true }),
  d('results', 'appeals', 'VIEW', 'عرض تظلّمات الطلاب', 'الاطلاع على تظلّمات الطلاب على النتائج ومراجعتها ضمن نطاقه.', { enforced: true }),
  d('results', 'appeals', 'APPROVE', 'البتّ في تظلّمات الطلاب', 'قبول التظلّم وتعديل النتيجة المنشورة أو رفضه.', { sensitive: true, enforced: true }),
  d('results', 'special_status', 'UPDATE', 'استكمال الحالات الخاصة بعد النشر', 'إدخال علامة طالب كان غائباً أو مؤجّلاً أو محروماً وإصدار نتيجته بعد نشر الكشف.', { sensitive: true, enforced: true }),
  d('results', 'eligibility', 'VIEW', 'عرض أهلية الطلاب للامتحان', 'الاطلاع على أهلية الطلاب (الغياب، المنع المالي) وبطاقات الامتحان ضمن نطاقه.', { enforced: true }),
  d('results', 'eligibility', 'UPDATE', 'إدخال نسب الغياب', 'إدخال نسبة غياب الطالب في المقرر ليُحسب الحرمان.', { enforced: true }),
  d('results', 'eligibility', 'APPROVE', 'استثناء الطالب من الحرمان أو منعه', 'السماح للمحروم بدخول الامتحان أو منع طالب بقرار مسجّل بسبب.', { sensitive: true, enforced: true }),
  d('requests', 'queue', 'VIEW', 'عرض كل طلبات الطلاب', 'الاطلاع على جميع طلبات الطلاب وحالتها (دون البتّ).', { enforced: true }),
  d('requests', 'exams', 'APPROVE', 'البتّ في طلبات الطلاب — الامتحانات', 'الموافقة أو الرفض على بند قسم الامتحانات في طلبات الطلاب.', { sensitive: true, enforced: true }),
  d('requests', 'finance', 'APPROVE', 'البتّ في طلبات الطلاب — المالية', 'الموافقة أو الرفض على بند الشؤون المالية في طلبات الطلاب.', { sensitive: true, enforced: true }),
  d('requests', 'dean', 'APPROVE', 'البتّ في طلبات الطلاب — العمادة', 'الموافقة أو الرفض على بند العمادة في طلبات الطلاب.', { sensitive: true, enforced: true }),
  d('requests', 'affairs', 'APPROVE', 'البتّ في طلبات الطلاب — شؤون الطلاب', 'الموافقة أو الرفض على بند شؤون الطلاب في طلبات الطلاب.', { sensitive: true, enforced: true }),
  d('requests', 'hr', 'APPROVE', 'البتّ في طلبات الموظفين — الموارد البشرية', 'الموافقة أو الرفض على بند الموارد البشرية في طلبات الموظفين (مهمة ورقية، إجازة، عمل إضافي/ثانوي).', { sensitive: true, enforced: true }),
  d('requests', 'director', 'APPROVE', 'البتّ في طلبات الموظفين — الإدارة', 'الموافقة أو الرفض على بند الإدارة في طلبات الموظفين (إجازات، أعمال إضافية وثانوية).', { sensitive: true, enforced: true }),
  d('requests', 'registry', 'APPROVE', 'البتّ في طلبات الطلاب — القبول والتسجيل', 'الموافقة أو الرفض على بند القبول والتسجيل في طلبات الطلاب.', { sensitive: true, enforced: true }),
  d('finance', 'installments', 'MANAGE', 'إعداد الدفعات المالية للفصول', 'تحديد دفعات الفصل وحدّها الأدنى والأعلى وموعدها الأقصى وهل تُشترط للتسجيل.', { sensitive: true, enforced: true }),
  d('finance', 'payments', 'VIEW', 'عرض دفعات الطلاب', 'عرض حالة سداد الدفعات للطلاب.', { enforced: true }),
  d('finance', 'payments', 'CREATE', 'تسجيل دفعة طالب', 'تسجيل سداد دفعة لطالب وإلغاؤها بسبب.', { sensitive: true, enforced: true }),
  d('finance', 'late_payment', 'APPROVE', 'قبول دفعة بعد الموعد الأقصى', 'تسجيل دفعة بعد انتهاء موعدها الأقصى.', { sensitive: true, enforced: true }),
  d('finance', 'prices', 'VIEW', 'عرض أسعار الساعات', 'عرض أسعار الساعة المعتمدة وسجلها التاريخي.', { enforced: true }),
  d('finance', 'prices', 'MANAGE', 'تحديد أسعار الساعات', 'إضافة سعر ساعة جديد بتاريخ سريان لجامعة/كلية/قسم/برنامج/مستوى وإلغاء سعر.', { sensitive: true, enforced: true }),
  d('finance', 'accounts', 'VIEW', 'عرض الحسابات المالية للطلاب', 'عرض الحساب المالي وكشف الحساب للطالب.', { enforced: true }),
  d('finance', 'charges', 'MANAGE', 'إدارة الاستحقاقات المالية', 'احتساب رسوم الساعات وإضافة رسوم أخرى وإلغاؤها بسبب.', { sensitive: true, enforced: true }),
  d('finance', 'adjustments', 'CREATE', 'تسجيل إعفاء أو تخفيض', 'تسجيل طلب إعفاء/تخفيض/تسوية بعد صدور الموافقة الرسمية (لا يسري قبل الاعتماد).', { sensitive: true, enforced: true }),
  d('finance', 'adjustments', 'APPROVE', 'اعتماد الإعفاءات والتخفيضات', 'اعتماد أو رفض الإعفاءات والتخفيضات والتسويات (الجهة المخوّلة، وليس موظف المالية).', { sensitive: true, enforced: true }),
  d('finance', 'indicators', 'VIEW', 'الاطلاع على المؤشرات المالية العامة', 'لوحة متابعة وحدة المالية للاطلاع فقط: الإجماليات والطلبات المعلّقة والمتأخرة، بلا تفاصيل العمليات ولا أي تعديل.', { enforced: true }),
  d('finance', 'reports', 'VIEW', 'التقارير والإحصاءات المالية', 'لوحة الإحصاءات المالية وتقارير التحصيل وحركة الصناديق.', { enforced: true }),
  d('finance', 'vouchers', 'VIEW', 'عرض السندات المالية', 'عرض سندات القبض والدفع والمستحقات والسلف وكشوف حسابات الأطراف.', { enforced: true }),
  d('finance', 'vouchers', 'CREATE', 'إصدار سندات مالية', 'إصدار سند قبض أو دفع أو مستحق أو سلفة لطرف.', { sensitive: true, enforced: true }),
  d('finance', 'vouchers', 'DELETE', 'إلغاء سند مالي', 'إلغاء سند مالي بسبب (يبقى في السجل).', { sensitive: true, enforced: true }),
  d('finance', 'orders', 'VIEW', 'عرض أوامر الصرف', 'عرض أوامر صرف المنح والمكافآت وحالتها.', { enforced: true }),
  d('finance', 'orders', 'CREATE', 'إنشاء أوامر صرف', 'إنشاء أمر صرف منحة أو مكافأة (لا يُصرف قبل تفعيل الإدارة).', { sensitive: true, enforced: true }),
  d('finance', 'orders', 'APPROVE', 'تفعيل أوامر الصرف (موافقة الإدارة)', 'تفعيل أمر الصرف أو رفضه. لا يفعّل المرء أمراً أنشأه بنفسه.', { sensitive: true, enforced: true }),
  d('finance', 'order_pay', 'CREATE', 'صرف أوامر الصرف المفعّلة', 'تنفيذ الصرف لأمر مفعّل وإصدار سند الدفع.', { sensitive: true, enforced: true }),
  d('finance', 'parties', 'MANAGE', 'إدارة الأطراف المالية', 'إضافة وتعديل الموظفين والمدرسين والعملاء والممولين كأطراف مالية.', { enforced: true }),
  d('finance', 'budget', 'VIEW', 'عرض الموازنة والتدفق المالي', 'عرض بنود الموازنة والفعلي والتدفق النقدي.', { enforced: true }),
  d('finance', 'budget', 'MANAGE', 'إدارة بنود الموازنة', 'إضافة بنود الإيرادات والمصروفات وتعديل قيمها المخططة.', { sensitive: true, enforced: true }),
  d('finance', 'budget', 'APPROVE', 'اعتماد الموازنة والإذن بتجاوز السقف', 'اعتماد موازنة السنة وإعادة فتحها، والإذن بصرف يتجاوز سقف بند. لا يعتمد المرء موازنة أنشأها.', { sensitive: true, enforced: true }),
  d('finance', 'payroll', 'VIEW', 'عرض الرواتب وكشوفها', 'عرض الرواتب وكشوف الرواتب وبيان الضرائب وكشف السلف والقروض.', { sensitive: true, enforced: true }),
  d('finance', 'payroll', 'MANAGE', 'إعداد الرواتب وكشوفها', 'تعريف رواتب العاملين وإنشاء كشف الشهر وتعديل استقطاعاته.', { sensitive: true, enforced: true }),
  d('finance', 'payroll', 'APPROVE', 'اعتماد كشف الرواتب', 'اعتماد كشف الشهر وإصدار مستحقات الرواتب. لا يعتمد المرء كشفاً أنشأه.', { sensitive: true, enforced: true }),
  d('finance', 'assets', 'VIEW', 'عرض سجل الموجودات', 'عرض أصول الجامعة وقيمها وكشفها.', { enforced: true }),
  d('finance', 'assets', 'MANAGE', 'إدارة سجل الموجودات', 'تسجيل الأصول وتعديلها واستبعادها.', { sensitive: true, enforced: true }),
  d('finance', 'suppliers', 'VIEW', 'عرض الموردين', 'عرض الموردين وأوامر الشراء والفواتير وكشف حساب المورّد ومرفقاته.', { enforced: true }),
  d('finance', 'suppliers', 'MANAGE', 'إدارة الموردين', 'إضافة الموردين وتعديلهم وتسجيل أوامر الشراء والفواتير والتقييم ورفع المرفقات.', { sensitive: true, enforced: true }),
  d('finance', 'custody', 'VIEW', 'عرض العهد', 'عرض العهد المالية ومواعيد تسويتها وفواتيرها.', { enforced: true }),
  d('finance', 'custody', 'MANAGE', 'إدارة العهد', 'صرف عهدة لموظف وتسويتها بفواتير وإلغاؤها.', { sensitive: true, enforced: true }),
  d('finance', 'expenses', 'VIEW', 'عرض المصروفات', 'عرض سجل المصروفات والمستحقات وتقارير المصروفات.', { enforced: true }),
  d('finance', 'expenses', 'CREATE', 'تسجيل طلبات مصروف', 'تسجيل مصروف وإرفاق فواتيره ومستنداته وإلغاء ما سجّله قبل الصرف.', { sensitive: true, enforced: true }),
  d('finance', 'expenses', 'APPROVE', 'اعتماد المصروفات', 'اعتماد المصروف أو رفضه. لا يعتمد المرء مصروفاً سجّله بنفسه.', { sensitive: true, enforced: true }),
  d('finance', 'expenses', 'MANAGE', 'تنفيذ صرف المصروفات', 'صرف المصروف المعتمد (كلياً أو على دفعات) وإصدار سند الدفع.', { sensitive: true, enforced: true }),
  d('finance', 'contracts', 'VIEW', 'عرض العقود', 'الاطلاع على العقود والاتفاقيات ومرفقاتها والتنبيهات.', { enforced: true }),
  d('finance', 'contracts', 'MANAGE', 'إدارة العقود', 'إنشاء العقود كمسودات وتعديلها وإضافة الدفعات والمرفقات.', { sensitive: true, enforced: true }),
  d('finance', 'contracts', 'APPROVE', 'اعتماد العقود', 'اعتماد العقد وتجديده وتعديل قيمته أو مدته وفسخه. لا يعتمد المرء عقداً أنشأه.', { sensitive: true, enforced: true }),
  d('finance', 'cashboxes', 'MANAGE', 'إدارة الصناديق المالية', 'إضافة الصناديق وتعطيلها.', { enforced: true }),
  d('results', 'financial_hold', 'MANAGE', 'المنع المالي من الامتحانات', 'وضع منع مالي على طالب في فصل ورفعه.', { sensitive: true, enforced: true }),
  d('results', 'exam_schedule', 'VIEW', 'عرض جدول الامتحانات', 'الاطلاع على مواعيد الامتحانات وقاعاتها وتوزيع الطلاب ضمن نطاقه.', { enforced: true }),
  d('results', 'exam_schedule', 'UPDATE', 'إعداد جدول الامتحانات والقاعات', 'تحديد مواعيد الامتحانات وقاعاتها وتوزيع الطلاب على المقاعد وإدارة القاعات.', { enforced: true }),
  d('results', 'exam_schedule', 'MANAGE', 'نشر جدول الامتحانات وإلغاؤه', 'نشر جدول الامتحانات للطلاب أو سحبه أو إلغاء موعد.', { sensitive: true, enforced: true }),
  d('results', 'invigilation', 'MANAGE', 'تعيين المراقبين', 'تعيين مراقبي الامتحانات على القاعات وإزالتهم، وتسجيل الحضور والوقائع نيابة عن المراقبين.', { enforced: true }),
  d('results', 'exam_day', 'UPDATE', 'تسجيل حضور الامتحان والوقائع', 'فتح صفحة يوم الامتحان؛ يسجّل المراقب حضور طلاب قاعته والوقائع التي حدثت فيها.', { enforced: true }),
  d('results', 'exam_letters', 'VIEW', 'عرض خطابات التكليف', 'الاطلاع على أرشيف خطابات تكليف المدرّسين بإعداد الأسئلة وتنزيلها ضمن النطاق.', { enforced: true }),
  d('results', 'exam_letters', 'CREATE', 'إصدار خطابات التكليف', 'إصدار خطابات التكليف وإرسالها للعمادة وإلغاؤها ضمن النطاق.', { enforced: true }),
  d('results', 'exam_letters', 'APPROVE', 'استلام خطابات التكليف في العمادة', 'يصل الخطاب المرسل لكليته إلى صاحب هذه الصلاحية، ويؤكد استلامه.', { enforced: true }),
  d('results', 'exam_letters', 'MANAGE', 'إدارة قالب خطاب التكليف', 'رفع قالب Word المعتمد لخطابات التكليف.', { sensitive: true, enforced: true }),
  d('results', 'exam_tracking', 'VIEW', 'عرض سجل متابعة العمليات الامتحانية', 'متابعة مراحل كل مادة ومواعيدها وتأخيرها وتقاريرها ضمن النطاق.', { enforced: true }),
  d('results', 'exam_tracking', 'UPDATE', 'تحديث سجل متابعة العمليات الامتحانية', 'إضافة المواد وتحديد المواعيد وتسجيل التنفيذ ضمن النطاق.', { enforced: true }),
  d('results', 'exam_files', 'MANAGE', 'ملفات الأسئلة وسلالم التصحيح', 'رفع وثائق المواد الامتحانية وتنزيلها وحذفها ضمن النطاق. تشمل نماذج الأسئلة قبل الامتحان.', { sensitive: true, enforced: true }),
  d('results', 'reports', 'VIEW', 'تقارير النتائج وكشف الدرجات', 'إحصائيات المقررات، الوضع الأكاديمي للطلاب، وكشف درجات الطالب لبرامج نطاقه.', { enforced: true }),
  d('results', 'scales', 'MANAGE', 'إدارة سلالم الدرجات', 'ضبط سلالم الدرجات والتقديرات.', { sensitive: true }),

  // --- الموارد البشرية (T082–T092) ---
  d('hr', 'employees', 'VIEW', 'عرض ملفات الموظفين', 'استعراض الملفات الوظيفية والأكاديمية للموظفين ضمن النطاق.', { sensitive: true, enforced: true }),
  d('hr', 'employees', 'MANAGE', 'إدارة ملفات الموظفين', 'إنشاء الملفات الوظيفية وتعديلها ومرفقاتها ومؤهلاتها وخبراتها.', { sensitive: true, enforced: true }),
  d('hr', 'accounts', 'MANAGE', 'ربط الملف بحساب دخول', 'ربط الملف الوظيفي بحساب مستخدم موجود أو فكّ الربط (لا ينشئ حساباً ولا يغيّر صلاحياته).', { sensitive: true, enforced: true }),
  d('hr', 'contracts', 'VIEW', 'عرض العقود والقرارات الوظيفية', 'استعراض العقود والتعيينات والترقيات والتنقلات.', { enforced: true }),
  d('hr', 'contracts', 'MANAGE', 'إدارة العقود والقرارات الوظيفية', 'تسجيل العقود وتجديدها وقرارات التعيين والمباشرة والترقية والنقل وانتهاء الخدمة.', { sensitive: true, enforced: true }),
  d('hr', 'load', 'VIEW', 'عرض العبء التدريسي', 'استعراض نصاب أعضاء الهيئة التدريسية وعبئهم لكل فصل.', { enforced: true }),
  d('hr', 'load', 'MANAGE', 'إدارة العبء التدريسي', 'تعديل ساعات التكليف وإضافة تكليفات وتحديد النصاب.', { enforced: true }),
  d('hr', 'leaves', 'VIEW', 'عرض الإجازات والأذونات', 'استعراض طلبات الإجازات والأرصدة.', { enforced: true }),
  d('hr', 'leaves', 'APPROVE', 'اعتماد الإجازات — الموارد البشرية', 'البتّ في خطوة الموارد البشرية من طلبات الإجازات والأذونات.', { sensitive: true, enforced: true }),
  d('hr', 'leaves', 'MANAGE', 'إدارة أرصدة الإجازات', 'تعديل الأرصدة وترحيلها وتقديم طلب نيابة عن موظف وإلغاء إجازة معتمدة.', { sensitive: true, enforced: true }),
  d('hr', 'attendance', 'VIEW', 'عرض الحضور والانصراف', 'استعراض سجل الدوام وخلاصته الشهرية.', { enforced: true }),
  d('hr', 'attendance', 'MANAGE', 'إدارة الحضور والانصراف', 'تسجيل الدخول والخروج والغياب واستيراد سجلات الدوام.', { enforced: true }),
  d('hr', 'payroll', 'VIEW', 'عرض رواتب الموظفين', 'عرض الراتب الأساسي والبدلات والحسميات واحتساب الشهر. لا تُفتح لمدير النظام تلقائياً، بل بالمنح الصريح.', { sensitive: true, enforced: true }),
  d('hr', 'payroll', 'MANAGE', 'إعداد رواتب الموظفين', 'تحديد الراتب الأساسي والبدلات والمكافآت والحسميات وقواعد الاحتساب. الاعتماد يبقى للمالية.', { sensitive: true, enforced: true }),
  d('hr', 'reports', 'VIEW', 'عرض تقارير الموارد البشرية', 'لوحة إحصائيات الموارد البشرية وتقاريرها.', { enforced: true }),
  d('hr', 'settings', 'MANAGE', 'إدارة إعدادات الموارد البشرية', 'إدارة التصنيفات والمسميات وأنواع العقود والإجازات وأنظمة الدوام والعطل.', { sensitive: true, enforced: true }),
  d('hr', 'audit', 'VIEW', 'عرض سجل تعديلات الموارد البشرية', 'استعراض من عدّل ماذا ومتى في وحدة الموارد البشرية.', { sensitive: true, enforced: true }),

  // --- الإعدادات ---
  d('settings', 'university', 'VIEW', 'عرض إعدادات النظام', 'استعراض بيانات الجامعة وقواعد التسجيل.'),
  d('settings', 'university', 'UPDATE', 'تعديل إعدادات النظام', 'تعديل بيانات الجامعة وقواعد التسجيل العامة.', { sensitive: true }),
  d('settings', 'academic', 'VIEW', 'عرض الإعدادات الأكاديمية', 'استعراض قيم الإعدادات الأكاديمية وتاريخها.'),
  d('settings', 'academic', 'CREATE', 'اقتراح تعديل إعداد أكاديمي', 'رفع اقتراح لتعديل إعداد أكاديمي.'),
  d('settings', 'academic', 'APPROVE', 'اعتماد الإعدادات الأكاديمية', 'اعتماد اقتراحات الإعدادات الأكاديمية أو رفضها أو إحالتها.', { sensitive: true }),
  d('settings', 'security', 'MANAGE', 'إدارة الأمان', 'إدارة المصادقة الثنائية وإعدادات الأمان.', { sensitive: true }),

  // --- المكتبة والمستودعات ---
  d('library', 'catalog', 'MANAGE', 'إدارة فهرس المكتبة', 'إضافة الكتب والمواد الرقمية وملفاتها وتعديلها، والتصنيفات والمؤلفون والناشرون والكلمات المفتاحية والرفوف.', { enforced: true }),
  d('library', 'loans', 'MANAGE', 'الإعارة والإرجاع', 'إعارة الكتب وتمديدها واستلامها، والحجوزات والطلبات، والمستفيدون وتذكير المتأخرين.', { enforced: true }),
  d('library', 'inventory', 'MANAGE', 'الجرد وإدارة النسخ', 'النسخ وأرقامها ومواقعها وحركتها، والمفقود والتالف، وجلسات الجرد.', { enforced: true }),
  d('library', 'reports', 'VIEW', 'تقارير المكتبة', 'تقارير المقتنيات والإعارات والإرجاعات والأكثر والأقل استخداماً.', { enforced: true }),
  d('library', 'settings', 'MANAGE', 'إعدادات المكتبة', 'مدد الإعارة وحدودها والتجديد والحجز والغرامات.', { enforced: true }),
  d('stores', 'stock', 'VIEW', 'عرض المستودعات', 'الاطلاع على الأرصدة والمذكرات والمواد الناقصة.', { enforced: true }),
  d('stores', 'items', 'MANAGE', 'إدارة المستودعات والمواد', 'تعريف المستودعات والمواد وحدودها الدنيا.', { enforced: true }),
  d('stores', 'vouchers', 'CREATE', 'مذكرات الإدخال والإخراج', 'إدخال المواد وإخراجها ونقلها وجردها، وصرف الطلبات الموافق عليها.', { enforced: true }),
  d('stores', 'requests', 'APPROVE', 'الموافقة على طلبات المواد', 'قبول طلبات المواد من الموظفين أو رفضها.', { enforced: true }),

  // --- المراسلات والجودة والتذكيرات ---
  d('correspondence', 'letters', 'VIEW', 'عرض المراسلات', 'الاطلاع على الصادر والوارد والأرشيف عدا السرّي.', { enforced: true }),
  d('correspondence', 'letters', 'CREATE', 'تسجيل المراسلات وإحالتها', 'قيد الصادر والوارد وإرفاق الملفات والإحالة والإغلاق والأرشفة.', { enforced: true }),
  d('correspondence', 'confidential', 'VIEW', 'الاطلاع على المراسلات السرّية', 'عرض الكتب المصنّفة سرّية وتصنيفها.', { sensitive: true, enforced: true }),
  d('quality', 'surveys', 'MANAGE', 'إدارة الاستبيانات', 'إنشاء الاستبيانات ونشرها وإغلاقها.', { enforced: true }),
  d('quality', 'results', 'VIEW', 'عرض نتائج الاستبيانات', 'النتائج المجمّعة دون أسماء المشاركين، ضمن النطاق.', { sensitive: true, enforced: true }),
  d('quality', 'office', 'VIEW', 'الاطلاع على مكتب الجودة', 'لوحة المكتب والتقييمات والمعايير والأدلة والتقارير وسجل الجودة، دون تعديل.', { sensitive: true, enforced: true }),
  d('quality', 'planning', 'MANAGE', 'إدارة التخطيط والأداء', 'الأهداف الاستراتيجية والتشغيلية ومؤشرات الأداء وقياساتها.', { enforced: true }),
  d('quality', 'standards', 'MANAGE', 'إدارة المعايير والوحدات', 'معايير الجودة ومحاورها ومتطلباتها، والوحدات ومسؤول الجودة ومدير كل وحدة.', { enforced: true }),
  d('quality', 'evaluations', 'MANAGE', 'إدارة دورات التقييم', 'إنشاء دورات التقييم وإطلاقها وإغلاقها وتمديد مواعيد الوحدات.', { enforced: true }),
  d('quality', 'review', 'UPDATE', 'مراجعة التقييمات والأدلة', 'تقييم استجابات الوحدات ومراجعة أدلتها وإعادتها لاستكمال النواقص. لا تشمل الاعتماد.', { enforced: true }),
  d('quality', 'approval', 'APPROVE', 'اعتماد التقييمات والأدلة', 'الاعتماد النهائي بعد المراجعة وتثبيت نتيجة التقييم. من راجع لا يعتمد.', { sensitive: true, enforced: true }),
  d('quality', 'improvement', 'MANAGE', 'إدارة التحسين المستمر', 'الملاحظات والفجوات وخطط التحسين والتحقق من فاعليتها.', { enforced: true }),
  d('quality', 'complaints', 'MANAGE', 'معالجة الشكاوى والمقترحات', 'قراءة الشكاوى السرية وتصنيفها وإحالتها والرد عليها.', { sensitive: true, enforced: true }),
  d('reminders', 'items', 'MANAGE', 'إدارة الأذكار والتذكيرات', 'إضافة الأذكار والتذكيرات الظاهرة في الصفحة الرئيسية.', { enforced: true }),

  // --- مركز التوثيق والمساعدة ---
  d('help', 'guides', 'UPDATE', 'إدارة أدلة الاستخدام', 'إنشاء الأدلة وتصنيفها وإضافة الشروحات والصور والفيديوهات ومراجعتها.', { enforced: true }),
  d('help', 'publishing', 'APPROVE', 'نشر الأدلة وإدارة إصداراتها', 'نشر الدليل للمستخدمين وأرشفته واستعادة إصدار سابق.', { enforced: true }),
  d('help', 'requests', 'MANAGE', 'متابعة طلبات تحديث الأدلة', 'استقبال طلبات التحديث من الوحدات والرد عليها.', { enforced: true }),

  // --- الموقع الإلكتروني ---
  d('site', 'content', 'MANAGE', 'إدارة محتوى الموقع', 'تحرير الأخبار والصفحات وسلايدر الرئيسية.'),
  d('site', 'media', 'MANAGE', 'إدارة وسائط الموقع', 'رفع الصور والملفات وإدارتها.'),

  // --- المتابعة والرقابة ---
  d('oversight', 'audit', 'VIEW', 'عرض سجل التدقيق العام', 'استعراض سجل تدقيق النظام كاملاً.', { sensitive: true }),
  d('oversight', 'reports', 'VIEW', 'عرض التقارير والإحصائيات', 'استعراض تقارير النظام وإحصاءاته.'),
  d('oversight', 'reports', 'EXPORT', 'تصدير التقارير', 'تصدير التقارير إلى ملفات.'),
  d('oversight', 'kpi', 'VIEW', 'مؤشرات الأداء والإنذارات المبكرة', 'نسب النجاح والحضور وسير الشعب والكشوف، والطلاب المحتاجون للمتابعة، ضمن النطاق ودون بيانات مالية.', { enforced: true }),
  d('oversight', 'early_warning', 'UPDATE', 'إرسال التنبيه المبكر', 'تنبيه الطالب ومشرفه الأكاديمي بأسباب الإنذار.', { enforced: true }),
  d('oversight', 'support', 'MANAGE', 'إدارة الدعم والتذاكر', 'الرد على تذاكر الدعم ومتابعتها.'),

  // --- الإدارة المركزية: اطلاع فقط، ولا تمنح أي منها تعديلاً أو اعتماداً في الوحدات ---
  d('central', 'overview', 'VIEW', 'الاطلاع على مؤشرات الوحدات وتقاريرها', 'اللوحة المركزية ومتابعة الوحدات والتقارير المقارنة، أعداداً ونسباً فقط.', { enforced: true }),
  d('central', 'records', 'VIEW', 'الاطلاع على السجلات التي بُنيت عليها المؤشرات', 'فتح قائمة المعاملات خلف كل رقم، دون مبالغ مالية أو رواتب ودون أي تعديل.', { sensitive: true, enforced: true }),
  d('central', 'reports', 'EXPORT', 'تصدير التقارير المركزية', 'تصدير تقارير الوحدات وسجلاتها إلى Excel. يُسجَّل كل تصدير.', { sensitive: true, enforced: true }),
  d('central', 'quality', 'VIEW', 'الاطلاع على جودة البيانات', 'السجلات التي ينقصها شيء أساسي.', { enforced: true }),
  d('central', 'system', 'VIEW', 'مراقبة النظام', 'توفر النظام وزمن الاستجابة والأخطاء.', { enforced: true }),
  d('central', 'backup', 'VIEW', 'الاطلاع على النسخ الاحتياطي', 'سجل النسخ الاحتياطية ونتائجها.', { enforced: true }),
  d('central', 'backup', 'CREATE', 'طلب نسخة احتياطية أو اختبار استعادة', 'طلب أخذ نسخة الآن أو اختبار استعادتها في قاعدة مؤقتة.', { sensitive: true, enforced: true }),
];

const keysOf = (...prefixes: string[]) => PERMISSIONS.filter((p) => prefixes.some((x) => p.key === x || p.key.startsWith(`${x}.`))).map((p) => p.key);

// التقابل الابتدائي بين أدوار الدخول الحالية والأدوار الوظيفية النظامية. يُنشأ مرة واحدة فقط عند أول تشغيل،
// ولا يُستبدل لاحقاً حتى لا نمسح تعديلات المدير. مدير النظام يملك كل الصلاحيات دائماً (محسوب ديناميكياً).
// ملاحظة: سلوك الصفحات غير المُرحَّلة ما زال يحكمه دور الدخول القديم، فتعديل هذه المجموعات لا يغيّره بعد.
export const SYSTEM_ROLES: Array<{ legacy: RoleCode; code: string; nameAr: string; description: string; keys: string[] | 'ALL' }> = [
  // أنواع الحسابات الأساسية (تُحدَّد للمستخدم من نوع حسابه، ولا تُسند كأدوار وظيفية).
  { legacy: 'SUPER_ADMIN', code: 'SUPER_ADMIN', nameAr: 'مدير النظام الأعلى', description: 'البنية العامة للمنظومة والإعدادات الحساسة والأمان وإدارة الأدوار والصلاحيات. يملك كل الصلاحيات.', keys: 'ALL' },
  { legacy: 'SYSTEM_ADMIN', code: 'SYSTEM_ADMIN', nameAr: 'مدير النظام', description: 'تشغيل المنظومة وإدارة المستخدمين والوحدات والبيانات والإعدادات التشغيلية اليومية. يملك كل الصلاحيات عدا تعريف الأدوار وصلاحياتها.', keys: 'ALL' },
  { legacy: 'SYSTEM_SUPERVISOR', code: 'SYSTEM_SUPERVISOR', nameAr: 'مشرف النظام', description: 'متابعة المنظومة والاطلاع على السجلات والتقارير والصلاحيات دون تعديل. تُضاف مهام أخرى عبر الأدوار الوظيفية.', keys: ['oversight.audit.view', 'oversight.reports.view', 'access.roles.view', 'access.permissions.view', 'access.profile.view', 'access.conflicts.view', 'access.audit.view', 'users.accounts.view'] },
  { legacy: 'EMPLOYEE', code: 'EMPLOYEE', nameAr: 'موظف', description: 'دخول النظام والصفحة الرئيسية فقط؛ عمله يتحدد بالأدوار الوظيفية المسندة إليه (مسجّل، مالية، شؤون طلاب...).', keys: [] },
  { legacy: 'REGISTRAR', code: 'REGISTRAR', nameAr: 'مسجّل', description: 'متابعة التسجيل والطلاب والهيكل الأكاديمي، واطلاع على الإدارة الأكاديمية.', keys: [
    ...keysOf('registration.periods.view', 'registration.enrollments.view', 'registration.monitor', 'students', 'academic.structure.view', 'academic.courses.view', 'academic.study_plans.view', 'settings.academic.view', 'settings.university.view', 'oversight.reports'), 'results.grades.view', 'calendar.terms.view',
  ] },
  { legacy: 'ACADEMIC_AFFAIRS', code: 'ACADEMIC_AFFAIRS', nameAr: 'الشؤون العلمية والأكاديمية', description: 'اقتراح الإعدادات الأكاديمية واعتمادها ومتابعة التسجيل الأكاديمي.', keys: [
    ...keysOf('academic', 'calendar', 'registration.periods', 'registration.enrollments.view', 'registration.monitor', 'settings.academic', 'settings.university.view', 'oversight.reports', 'oversight.audit', 'oversight.kpi', 'oversight.early_warning'),
  ] },
  { legacy: 'ADVISOR', code: 'ADVISOR', nameAr: 'مشرف أكاديمي', description: 'اعتماد تسجيلات الطلاب التابعين له ومتابعتهم.', keys: ['registration.enrollments.approve', 'registration.enrollments.view', 'students.records.view'] },
  { legacy: 'STUDENT', code: 'STUDENT', nameAr: 'طالب', description: 'التسجيل لمقرراته وعرض نتائجه وطلب خدمات الشؤون.', keys: ['registration.enrollments.create'] },
  { legacy: 'AFFAIRS_STAFF', code: 'AFFAIRS_STAFF', nameAr: 'موظف شؤون طلاب', description: 'معالجة طلبات الطلاب ضمن الخدمات المسندة إليه.', keys: ['students.requests.view', 'students.requests.update', 'students.records.view'] },
  { legacy: 'SITE_EDITOR', code: 'SITE_EDITOR', nameAr: 'محرر الموقع', description: 'تحرير محتوى الموقع الإلكتروني ووسائطه.', keys: ['site.content.manage', 'site.media.manage'] },
  { legacy: 'FINANCE_STAFF', code: 'FINANCE_STAFF', nameAr: 'موظف مالية', description: 'دخول النظام والصفحة الرئيسية فقط؛ تُمنح الصلاحيات التفصيلية عبر الأدوار الوظيفية.', keys: [] },
  { legacy: 'HR_STAFF', code: 'HR_STAFF', nameAr: 'موارد بشرية', description: 'دخول النظام والصفحة الرئيسية فقط؛ تُمنح الصلاحيات التفصيلية عبر الأدوار الوظيفية.', keys: [] },
  { legacy: 'LIBRARY_STAFF', code: 'LIBRARY_STAFF', nameAr: 'المكتبة', description: 'دخول النظام والصفحة الرئيسية فقط؛ تُمنح الصلاحيات التفصيلية عبر الأدوار الوظيفية.', keys: [] },
  { legacy: 'QUALITY_OFFICE', code: 'QUALITY_OFFICE', nameAr: 'مكتب الجودة', description: 'دخول النظام والصفحة الرئيسية فقط؛ تُمنح الصلاحيات التفصيلية عبر الأدوار الوظيفية.', keys: [] },
  { legacy: 'FACULTY_STAFF', code: 'FACULTY_STAFF', nameAr: 'عضو هيئة تدريسية', description: 'مسؤول عن تدريس المقررات والشعب المسندة إليه ومتابعة طلابه. دخول النظام والصفحة الرئيسية فقط؛ تُمنح الصلاحيات التفصيلية عبر الأدوار الوظيفية.', keys: [] },
  { legacy: 'SECRETARIAT', code: 'SECRETARIAT', nameAr: 'السكرتاريا', description: 'دخول النظام والصفحة الرئيسية فقط؛ تُمنح الصلاحيات التفصيلية عبر الأدوار الوظيفية.', keys: [] },
];

// دور وظيفي غير نظامي جاهز للتعديل: لمديري الوحدات الذين يديرون صلاحيات موظفيهم ضمن نطاقهم.
export const SEEDED_ROLES = [
  { code: 'UNIT_MANAGER', nameAr: 'مدير وحدة', description: 'يدير صلاحيات الموظفين ضمن نطاق وحدته، ولا يمنح إلا ما يملكه.', keys: ['access.roles.view', 'access.permissions.view', 'access.profile.view', 'access.assignments.manage', 'access.overrides.manage', 'access.delegations.manage'] },
  { code: 'FACULTY_MEMBER', nameAr: 'مدرّس مقررات (إدخال العلامات)', description: 'إدخال علامات شعبه (بعد ربط الأستاذ بحسابه) ورفعها للاعتماد.', keys: ['results.grades.create', 'teaching.attendance.update'] },
  { code: 'DEPARTMENT_HEAD', nameAr: 'رئيس قسم', description: 'اعتماد كشوف علامات قسمه أو إعادتها للأستاذ.', keys: ['oversight.kpi.view', 'oversight.early_warning.update', 'teaching.attendance.view', 'results.reports.view', 'results.sheets.view', 'results.department_approval.approve'] },
  { code: 'DEAN', nameAr: 'عميد', description: 'اعتماد كشوف علامات كليته بعد رئيس القسم.', keys: ['oversight.kpi.view', 'oversight.early_warning.update', 'teaching.attendance.view', 'results.reports.view', 'results.sheets.view', 'results.dean_approval.approve', 'results.exam_letters.view', 'results.exam_letters.approve', 'results.exam_tracking.view'] },
  { code: 'EXAMS_OFFICER', nameAr: 'موظف امتحانات', description: 'إنشاء كشوف العلامات وتعريف مكوّناتها وأنواع الامتحانات وإدارة القفل والإدخال نيابة عن الأساتذة.', keys: ['teaching.attendance.view', 'results.reports.view', 'results.sheets.view', 'results.sheets.update', 'results.grades.create', 'results.exam_types.manage', 'results.appeals.view', 'results.eligibility.view', 'results.eligibility.update', 'results.exam_schedule.view', 'results.exam_schedule.update', 'results.invigilation.manage', 'results.exam_day.update', 'results.exam_letters.view', 'results.exam_letters.create', 'results.exam_letters.manage', 'results.exam_tracking.view', 'results.exam_tracking.update', 'results.exam_files.manage', 'requests.queue.view', 'requests.exams.approve'] },
  { code: 'EXAMS_HEAD', nameAr: 'رئيس قسم الامتحانات', description: 'الاعتماد النهائي للعلامات ونشر النتائج.', keys: ['results.reports.view', 'results.sheets.view', 'results.final_approval.approve', 'results.publication.manage', 'results.appeals.view', 'results.appeals.approve', 'results.special_status.update', 'results.eligibility.view', 'results.eligibility.update', 'results.eligibility.approve', 'results.exam_schedule.view', 'results.exam_schedule.update', 'results.exam_schedule.manage', 'results.invigilation.manage', 'results.exam_day.update'] },
  { code: 'FINANCE_OFFICER', nameAr: 'موظف مالي', description: 'وضع المنع المالي على الطلاب من الامتحانات ورفعه.', keys: ['results.eligibility.view', 'results.financial_hold.manage', 'finance.installments.manage', 'finance.payments.view', 'finance.payments.create', 'finance.prices.view', 'finance.prices.manage', 'finance.accounts.view', 'finance.charges.manage', 'finance.adjustments.create', 'finance.reports.view', 'finance.cashboxes.manage', 'finance.vouchers.view', 'finance.vouchers.create', 'finance.parties.manage', 'finance.orders.view', 'finance.orders.create', 'finance.order_pay.create', 'requests.queue.view', 'requests.finance.approve'] },
  { code: 'FINANCE_MANAGER', nameAr: 'مدير الشؤون المالية', description: 'كل صلاحيات الشؤون المالية بما فيها الاعتماد، والبتّ المالي في طلبات الطلاب والموظفين.', keys: [...keysOf('finance'), 'results.eligibility.view', 'results.financial_hold.manage', 'requests.queue.view', 'requests.finance.approve'] },
  { code: 'ACCOUNTANT', nameAr: 'محاسب', description: 'الحسابات والسندات والمصروفات والتقارير، دون الاعتماد أو قبض دفعات الطلاب.', keys: ['finance.accounts.view', 'finance.payments.view', 'finance.prices.view', 'finance.reports.view', 'finance.vouchers.view', 'finance.vouchers.create', 'finance.parties.manage', 'finance.orders.view', 'finance.expenses.view', 'finance.expenses.create', 'finance.suppliers.view', 'finance.suppliers.manage', 'finance.contracts.view', 'finance.assets.view', 'finance.custody.view', 'finance.budget.view'] },
  { code: 'FEES_OFFICER', nameAr: 'موظف رسوم وأقساط', description: 'خطط الدفعات واستحقاقات الطلاب وطلبات الحسم ومتابعة الذمم والمنع المالي من الامتحانات، دون قبض.', keys: ['finance.installments.manage', 'finance.charges.manage', 'finance.payments.view', 'finance.prices.view', 'finance.accounts.view', 'finance.adjustments.create', 'finance.reports.view', 'results.eligibility.view', 'results.financial_hold.manage'] },
  { code: 'CASHIER', nameAr: 'أمين صندوق', description: 'قبض دفعات الطلاب وإصدار السندات وصرف ما اعتُمد من أوامر ومصروفات، دون اعتماد.', keys: ['finance.payments.view', 'finance.payments.create', 'finance.vouchers.view', 'finance.vouchers.create', 'finance.orders.view', 'finance.order_pay.create', 'finance.expenses.view', 'finance.expenses.manage', 'finance.custody.view'] },
  { code: 'HR_OFFICER', nameAr: 'موظف موارد بشرية (إدارة الملفات والدوام)', description: 'الملفات الوظيفية والعقود والإجازات والدوام والعبء التدريسي، دون الرواتب والإعدادات.', keys: ['hr.employees.view', 'hr.employees.manage', 'hr.contracts.view', 'hr.contracts.manage', 'hr.load.view', 'hr.load.manage', 'hr.leaves.view', 'hr.leaves.approve', 'hr.leaves.manage', 'hr.attendance.view', 'hr.attendance.manage', 'hr.reports.view', 'requests.hr.approve'] },
  { code: 'HR_MANAGER', nameAr: 'مدير الموارد البشرية', description: 'كل صلاحيات وحدة الموارد البشرية بما فيها الرواتب والإعدادات وسجل التعديلات.', keys: [...keysOf('hr'), 'requests.hr.approve'] },
  { code: 'LIBRARIAN', nameAr: 'أمين مكتبة', description: 'كل أعمال المكتبة: المقتنيات والتصنيف والإعارة والحجوزات والجرد والتقارير والإعدادات.', keys: [...keysOf('library')] },
  { code: 'STOREKEEPER', nameAr: 'أمين مستودع', description: 'المواد ومذكرات الإدخال والإخراج والجرد وصرف الطلبات الموافق عليها، دون الموافقة على الطلبات.', keys: ['stores.stock.view', 'stores.items.manage', 'stores.vouchers.create'] },
  { code: 'STORES_MANAGER', nameAr: 'مدير المستودعات', description: 'الاطلاع على المستودعات والموافقة على طلبات المواد وإدارة الأصناف.', keys: ['stores.stock.view', 'stores.items.manage', 'stores.requests.approve'] },
  { code: 'DIWAN_OFFICER', nameAr: 'موظف ديوان', description: 'تسجيل الصادر والوارد وإحالتها وأرشفتها، دون السرّي.', keys: ['correspondence.letters.view', 'correspondence.letters.create'] },
  { code: 'DIWAN_HEAD', nameAr: 'رئيس الديوان', description: 'كل صلاحيات المراسلات بما فيها السرّية.', keys: [...keysOf('correspondence')] },
  { code: 'QUALITY_OFFICER', nameAr: 'مسؤول الجودة', description: 'أعمال مكتب ضمان الجودة كلها عدا الاعتماد النهائي، والاستبيانات ومؤشرات الأداء.', keys: [...keysOf('quality').filter((k) => k !== 'quality.approval.approve'), 'oversight.kpi.view'] },
  { code: 'QUALITY_DIRECTOR', nameAr: 'مدير مكتب الجودة', description: 'اعتماد التقييمات والأدلة بعد مراجعتها، والإشراف على دورات التقييم والمعايير والخطط والشكاوى. لا يراجع ما يعتمده.', keys: [...keysOf('quality').filter((k) => k !== 'quality.review.update' && k !== 'quality.surveys.manage'), 'oversight.kpi.view'] },
  { code: 'DOCUMENTATION_MANAGER', nameAr: 'مسؤول التوثيق المركزي', description: 'اكتشاف اللوحات والوحدات الجديدة، وإنشاء أدلة الاستخدام ومراجعتها ونشرها وإدارة إصداراتها، ومتابعة طلبات التحديث.', keys: [...keysOf('help')] },
  { code: 'INVIGILATOR', nameAr: 'مراقب امتحانات', description: 'يرى المواعيد المعيَّن لها ويسجّل حضور طلاب قاعته والوقائع. (التعيين نفسه يحدّد القاعة.)', keys: ['results.exam_day.update'] },
];

// قواعد التعارض (فصل المهام): الجمع بين الصلاحيتين عند مستخدم واحد يحتاج مراجعة.
export const CONFLICT_RULES: Array<{ id: string; label: string; keys: [string, string] }> = [
  { id: 'grades-enter-approve', label: 'الجمع بين إدخال الدرجات واعتمادها', keys: ['results.grades.create', 'results.grades.approve'] },
  { id: 'grades-enter-dept', label: 'الجمع بين إدخال الدرجات واعتماد رئيس القسم', keys: ['results.grades.create', 'results.department_approval.approve'] },
  { id: 'grades-enter-dean', label: 'الجمع بين إدخال الدرجات واعتماد العميد', keys: ['results.grades.create', 'results.dean_approval.approve'] },
  { id: 'grades-enter-final', label: 'الجمع بين إدخال الدرجات والاعتماد النهائي', keys: ['results.grades.create', 'results.final_approval.approve'] },
  { id: 'settings-propose-approve', label: 'الجمع بين اقتراح الإعدادات الأكاديمية واعتمادها', keys: ['settings.academic.create', 'settings.academic.approve'] },
  { id: 'calendar-request-approve', label: 'الجمع بين نقل الفصل بين مراحله واعتماد طلبات المراحل', keys: ['calendar.stages.update', 'calendar.stage_requests.approve'] },
  { id: 'roles-edit-assign', label: 'الجمع بين تعديل صلاحيات الأدوار وإسنادها للمستخدمين', keys: ['access.role_permissions.update', 'access.assignments.manage'] },
  { id: 'quality-review-approve', label: 'الجمع بين مراجعة تقييمات الجودة واعتمادها', keys: ['quality.review.update', 'quality.approval.approve'] },
  { id: 'users-create-audit', label: 'الجمع بين إنشاء الحسابات وعرض سجل التدقيق', keys: ['users.accounts.create', 'oversight.audit.view'] },
];
