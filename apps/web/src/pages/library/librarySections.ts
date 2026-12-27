// أقسام المكتبة: تظهر بالقائمة الجانبية لموظف المكتبة، وكتبويبات داخل الصفحة لمدير النظام. العنوان /library?tab=<قسم>.
export const LIBRARY_PATH = '/library';
export const LIB = { catalog: 'library.catalog.manage', loans: 'library.loans.manage', inventory: 'library.inventory.manage', reports: 'library.reports.view', settings: 'library.settings.manage' } as const;
export const LIBRARY_KEYS: string[] = Object.values(LIB);
export interface LibrarySection { id: string; label: string; note: string; perms: string[] }
export const LIBRARY_SECTIONS: LibrarySection[] = [
  { id: 'holdings', label: 'إدارة المقتنيات', note: 'الكتب والرسائل والأبحاث والدوريات والمواد الرقمية ونسخها', perms: [LIB.catalog] },
  { id: 'classify', label: 'التصنيف والفهرسة', note: 'التصنيفات والمؤلفون والناشرون والكلمات المفتاحية ومواقع الرفوف', perms: [LIB.catalog] },
  { id: 'search', label: 'البحث والفهرس', note: 'بحث بسيط ومتقدم مع تفاصيل المادة وتوفر نسخها', perms: LIBRARY_KEYS },
  { id: 'loans', label: 'الإعارة والإرجاع', note: 'تسجيل الإعارة والإرجاع والتجديد ومتابعة المتأخر', perms: [LIB.loans] },
  { id: 'requests', label: 'الحجوزات والطلبات', note: 'حجوزات الكتب وطلبات التمديد والمواد الرقمية', perms: [LIB.loans] },
  { id: 'members', label: 'المستفيدون', note: 'الطلاب وأعضاء الهيئة التدريسية والموظفون وأهليتهم للاستعارة', perms: [LIB.loans] },
  { id: 'inventory', label: 'الجرد وإدارة النسخ', note: 'جرد المقتنيات والنسخ المفقودة والتالفة وحركة كل نسخة', perms: [LIB.inventory] },
  { id: 'reports', label: 'التقارير والإحصائيات', note: 'تقارير المقتنيات والإعارات والكتب الأكثر والأقل استعمالاً', perms: [LIB.reports] },
  { id: 'settings', label: 'إعدادات المكتبة', note: 'سياسات الإعارة والتجديد والغرامات وصلاحيات الموظفين', perms: [LIB.settings] },
];
export const libraryHref = (id: string, extra = '') => `${LIBRARY_PATH}?tab=${id}${extra}`;
export const librarySectionsFor = (has: (key: string) => boolean) => LIBRARY_SECTIONS.filter((s) => s.perms.some(has));
