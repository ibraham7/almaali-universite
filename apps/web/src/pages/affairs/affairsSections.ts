// أقسام وحدة شؤون الطلاب: تظهر بالقائمة الجانبية (تحت «شؤون الطلاب») وتُعرض بصفحة /affairs?tab=<id>.
export const AFFAIRS_SECTIONS = [
  { id: 'home', label: 'الرئيسية' },
  { id: 'files', label: 'ملفات الطلاب' },
  { id: 'requests', label: 'طلبات الطلاب' },
  { id: 'services', label: 'الخدمات الطلابية' },
  { id: 'documents', label: 'الوثائق والإفادات' },
  { id: 'referrals', label: 'المعاملات والإحالات' },
  { id: 'stuck', label: 'المعاملات المتعثرة' },
  { id: 'staff', label: 'الموظفون وتوزيع المهام' },
  { id: 'reports', label: 'التقارير والإحصائيات' },
  { id: 'operations', label: 'سجل العمليات' },
  { id: 'settings', label: 'الإعدادات والصلاحيات' },
] as const;

export type AffairsSectionId = (typeof AFFAIRS_SECTIONS)[number]['id'];

// «المعاملات المتعثرة» لمدير النظام ومدير الوحدة فقط. مدير النظام يرى تسعة أقسام (بلا الموظفين والمتعثرة).
export const ADMIN_AFFAIRS_SECTION_IDS: ReadonlyArray<AffairsSectionId> = ['home', 'files', 'requests', 'services', 'documents', 'referrals', 'reports', 'operations', 'settings'];
// «الموظفون وتوزيع المهام» لموظفي الشؤون ومدير الوحدة فقط: مسجّل الجامعة العادي (بلا ملف شؤون) يرى بقية الأقسام للاطلاع والمتابعة.
export const affairsSectionsFor = (canManage: boolean, role?: string, isStaff = true) =>
  role === 'SYSTEM_ADMIN'
    ? AFFAIRS_SECTIONS.filter((section) => ADMIN_AFFAIRS_SECTION_IDS.includes(section.id))
    : AFFAIRS_SECTIONS.filter((section) => (section.id !== 'stuck' || canManage) && (section.id !== 'staff' || isStaff));

// وصف كل قسم (يظهر تحت العنوان).
export const AFFAIRS_SECTION_DESCRIPTIONS: Partial<Record<AffairsSectionId, string>> = {
  home: 'مؤشرات عامة عن أداء الوحدة وحجم المعاملات.',
  files: 'الاطلاع على ملفات الطلاب ومعلوماتهم.',
  requests: 'متابعة الطلبات وحالاتها.',
  services: 'الاطلاع على تعريف الخدمات الطلابية ومتطلباتها. الإضافة والتعديل لموظفي شؤون الطلاب ومدير الوحدة.',
  documents: 'متابعة الوثائق وإدارة القوالب والإعدادات الخاصة بها.',
  referrals: 'الاطلاع على المعاملات ومسارات الإحالة ومتابعتها.',
  reports: 'تقارير أداء الوحدة وإنجاز المعاملات.',
  operations: 'مراجعة العمليات التي تمت ضمن شؤون الطلاب.',
  settings: 'إعدادات وحدة شؤون الطلاب وصلاحيات الأدوار. التعديل لمدير النظام فقط.',
};

// تنظيم القائمة الجانبية: «الرئيسية» أولاً ثم أربع مجموعات (كما اعتمدتها الجامعة). القسم غير الظاهر للمستخدم لا يظهر، والمجموعة الفارغة تختفي.
export const AFFAIRS_SECTION_GROUPS: ReadonlyArray<{ key: string; label: string; ids: ReadonlyArray<AffairsSectionId> }> = [
  { key: 'students', label: 'إدارة الطلاب', ids: ['files', 'requests', 'services', 'documents'] },
  { key: 'work', label: 'إدارة العمل', ids: ['referrals', 'stuck', 'staff'] },
  { key: 'oversight', label: 'المتابعة والرقابة', ids: ['reports', 'operations'] },
  { key: 'config', label: 'الإدارة والتهيئة', ids: ['settings'] },
];
