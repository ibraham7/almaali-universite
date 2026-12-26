import { MODULE_LABELS, PERMISSIONS } from '../access-control/permissions.defs.js';

// سجل لوحات المنظومة. من يرى دليل اللوحة = من تفتح له اللوحة: بنوع حسابه أو دوره (roles) أو بصلاحية تبدأ بأحد المقاطع (perms).
// أي وحدة تُضاف لسجل الصلاحيات ولا تغطيها لوحة هنا تظهر تلقائياً كلوحة جديدة غير موثقة.
export interface PanelDef { key: string; label: string; category: string; modules: string[]; roles?: string[]; perms?: string[]; teacher?: boolean; staff?: boolean; everyone?: boolean; admin?: boolean }

export const CATEGORIES = [
  { id: 'cat-general', nameAr: 'أدلة عامة' }, { id: 'cat-students', nameAr: 'الطلاب والإرشاد' }, { id: 'cat-academic', nameAr: 'الشؤون الأكاديمية' }, { id: 'cat-staff', nameAr: 'الإدارة والموظفون' },
  { id: 'cat-services', nameAr: 'الخدمات الجامعية' }, { id: 'cat-system', nameAr: 'النظام والموقع' },
];

// admin: false = لا يعني مدير النظام (لوحات أصحابها فقط، أو المالية التي لا يرى منها إلا المؤشرات).
export const PANELS: PanelDef[] = [
  { key: 'student', label: 'لوحة الطالب', category: 'cat-students', modules: [], roles: ['STUDENT'], admin: false },
  { key: 'advisor', label: 'المرشد الأكاديمي', category: 'cat-students', modules: [], roles: ['ADVISOR'], admin: false },
  { key: 'affairs', label: 'شؤون الطلاب', category: 'cat-students', modules: ['students'], roles: ['AFFAIRS_STAFF', 'REGISTRAR'] },
  { key: 'registry', label: 'الإدارة الأكاديمية والتسجيل', category: 'cat-academic', modules: ['academic', 'registration'], roles: ['REGISTRAR'] },
  { key: 'academic', label: 'الشؤون العلمية', category: 'cat-academic', modules: [], roles: ['ACADEMIC_AFFAIRS'] },
  { key: 'calendar', label: 'التقويم الجامعي', category: 'cat-academic', modules: ['calendar'], perms: ['calendar.', 'academic.calendar.'] },
  { key: 'scheduling', label: 'مولّد الجداول', category: 'cat-academic', modules: [], roles: ['REGISTRAR', 'ACADEMIC_AFFAIRS'] },
  { key: 'teaching', label: 'التدريس والحضور', category: 'cat-academic', modules: ['teaching'], perms: ['teaching.attendance.update'], teacher: true, admin: false },
  { key: 'exams', label: 'الامتحانات والنتائج', category: 'cat-academic', modules: ['results'], perms: ['sheets', 'exam_', 'reports', 'eligibility', 'appeals', 'invigilation', 'publication', 'department_approval', 'dean_approval', 'final_approval', 'financial_hold'].map((x) => `results.${x}`) },
  { key: 'finance', label: 'الشؤون المالية', category: 'cat-staff', modules: ['finance'], roles: ['FINANCE_STAFF'], perms: ['finance.'], admin: false },
  { key: 'hr', label: 'الموارد البشرية', category: 'cat-staff', modules: ['hr'], perms: ['hr.'] },
  { key: 'requests', label: 'البتّ في الطلبات', category: 'cat-staff', modules: ['requests'], perms: ['requests.'] },
  { key: 'letters', label: 'الديوان والمراسلات', category: 'cat-staff', modules: ['correspondence'], perms: ['correspondence.'] },
  { key: 'services', label: 'الخدمات الذاتية', category: 'cat-general', modules: [], staff: true },
  { key: 'library', label: 'إدارة المكتبة', category: 'cat-services', modules: ['library'], perms: ['library.'] },
  { key: 'stores', label: 'المستودعات', category: 'cat-services', modules: ['stores'], perms: ['stores.'] },
  { key: 'quality', label: 'الجودة والاستبيانات', category: 'cat-services', modules: ['quality'], perms: ['quality.'] },
  { key: 'reminders', label: 'الأذكار والتذكيرات', category: 'cat-services', modules: ['reminders'], perms: ['reminders.'] },
  { key: 'insights', label: 'مؤشرات الأداء والإنذارات', category: 'cat-academic', modules: ['oversight'], perms: ['oversight.kpi.'] },
  { key: 'site', label: 'محرر الموقع', category: 'cat-system', modules: ['site'], roles: ['SITE_EDITOR'], perms: ['site.'] },
  { key: 'admin', label: 'إدارة النظام والصلاحيات', category: 'cat-system', modules: ['access', 'users', 'settings'], perms: ['access.', 'users.'] },
  { key: 'central', label: 'الإدارة المركزية', category: 'cat-system', modules: ['central'], perms: ['central.'] },
  { key: 'help', label: 'مركز التوثيق', category: 'cat-system', modules: ['help'], perms: ['help.'] },
  { key: 'account', label: 'الحساب والإشعارات', category: 'cat-general', modules: [], everyone: true },
];

export const allPanels = (labels: Record<string, string> = MODULE_LABELS): PanelDef[] => {
  const covered = new Set(PANELS.flatMap((p) => p.modules));
  return [...PANELS, ...Object.entries(labels).filter(([m]) => !covered.has(m)).map(([m, label]): PanelDef => ({ key: `module-${m}`, label, category: 'cat-services', modules: [m], perms: [`${m}.`] }))];
};

// صفحات اللوحة من سجل الصلاحيات: لمعرفة ما أُضيف إليها بعد آخر نشر لدليلها.
export function pagesOf(panel: Pick<PanelDef, 'modules'>): Map<string, string> {
  const out = new Map<string, string>();
  for (const p of PERMISSIONS) if (panel.modules.includes(p.module) && !out.has(`${p.module}.${p.page}`)) out.set(`${p.module}.${p.page}`, p.nameAr);
  return out;
}

export interface Viewer { roles: Set<string>; keys: string[]; teacher: boolean; admin: boolean }
export function canSeePanel(p: PanelDef, v: Viewer) {
  if (p.everyone) return true;
  if (v.roles.has('STUDENT')) return Boolean(p.roles?.includes('STUDENT'));
  if (p.staff) return true;
  if (v.admin) return p.admin !== false;
  return Boolean(p.roles?.some((r) => v.roles.has(r)) || (p.teacher && v.teacher) || p.perms?.some((prefix) => v.keys.some((k) => k.startsWith(prefix))));
}
// من حدّد له مسؤول التوثيق أدواراً بعينها يظهر لأصحابها فقط، وإلا فبحسب اللوحة.
export const canSeeGuide = (g: { audience: string[] }, panel: PanelDef | undefined, v: Viewer) => (g.audience.length ? g.audience.some((r) => v.roles.has(r)) : Boolean(panel && canSeePanel(panel, v)));
