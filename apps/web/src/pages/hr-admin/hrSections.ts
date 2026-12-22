// أقسام الموارد البشرية وصفحاتها الفرعية: تظهر بالقائمة الجانبية وتُعرض بصفحة /human-resources?tab=<صفحة>. بلا tab تظهر اللوحة والإحصائيات.
export interface HrSub { id: string; label: string; perms: string[] }
export interface HrSection { id: string; label: string; subs: HrSub[] }

export const HR_PATH = '/human-resources';
export const HR_SECTIONS: HrSection[] = [
  {
    id: 'staff', label: 'الموظفون',
    subs: [
      { id: 'employees', label: 'ملفات الموظفين', perms: ['hr.employees.view'] },
      { id: 'decisions', label: 'التعيينات والقرارات', perms: ['hr.contracts.view'] },
      { id: 'contracts', label: 'العقود وتجديدها', perms: ['hr.contracts.view'] },
    ],
  },
  { id: 'load', label: 'العبء التدريسي', subs: [{ id: 'load', label: 'العبء التدريسي', perms: ['hr.load.view'] }] },
  {
    id: 'leaves', label: 'الإجازات والأذونات',
    subs: [
      { id: 'leaves', label: 'طلبات الإجازات', perms: ['hr.leaves.view'] },
      { id: 'balances', label: 'أرصدة الإجازات', perms: ['hr.leaves.view'] },
    ],
  },
  {
    id: 'attendance', label: 'الحضور والدوام',
    subs: [
      { id: 'attendance', label: 'الدوام اليومي', perms: ['hr.attendance.view'] },
      { id: 'attendance-month', label: 'ملخص الشهر', perms: ['hr.attendance.view'] },
    ],
  },
  {
    id: 'payroll', label: 'الرواتب والأجور',
    subs: [
      { id: 'salaries', label: 'الرواتب والبدلات', perms: ['hr.payroll.view'] },
      { id: 'pay-month', label: 'احتساب الشهر', perms: ['hr.payroll.view'] },
      { id: 'pay-rules', label: 'قواعد الاحتساب', perms: ['hr.payroll.view'] },
    ],
  },
  {
    id: 'settings', label: 'إعدادات الموارد البشرية',
    subs: [
      { id: 'lists', label: 'التصنيفات والقوائم', perms: ['hr.settings.manage'] },
      { id: 'leave-types', label: 'أنواع الإجازات', perms: ['hr.settings.manage'] },
      { id: 'schedules', label: 'أنظمة الدوام والعطل', perms: ['hr.settings.manage'] },
    ],
  },
  { id: 'audit', label: 'سجل التعديلات', subs: [{ id: 'audit', label: 'سجل التعديلات', perms: ['hr.audit.view'] }] },
];

export const hrHref = (subId: string) => `${HR_PATH}?tab=${subId}`;
export const hrSectionsFor = (keys: Set<string>) => HR_SECTIONS
  .map((section) => ({ ...section, subs: section.subs.filter((sub) => sub.perms.some((key) => keys.has(key))) }))
  .filter((section) => section.subs.length > 0);
export function resolveHrPath(tab: string | null) {
  for (const section of HR_SECTIONS) { const sub = section.subs.find((item) => item.id === tab); if (sub) return { section, sub }; }
  return null;
}
