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

// «المعاملات المتعثرة» لمدير النظام ومدير الوحدة فقط.
export const affairsSectionsFor = (canManage: boolean) => AFFAIRS_SECTIONS.filter((section) => section.id !== 'stuck' || canManage);
