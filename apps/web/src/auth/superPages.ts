import type { AuthUser } from '../types/auth';

// مدير النظام الأعلى يتابع ويراقب ويدير الحسابات والإعدادات، ولا يعمل من اللوحات التشغيلية للوحدات (إضافة موظف، اعتماد طلب...).
// ما يفتحه: صفحات قائمته، وما في «الوحدات والإعدادات» و«الدعم والمساعدة». هذه وحدها تظهر في البحث.
const PAGES = [
  '/dashboard', '/insights', '/central', '/audit-logs', '/users', '/access', '/settings', '/academic-structure', '/academic-calendar', '/site-admin', '/academic-settings', '/grade-scale',
  '/supervisor/registration-periods', '/reminders', '/support-tickets', '/help-center', '/guide', '/account',
];
// صفحات شخصية لكل مستخدم، تُفتح من الإشعارات ولا تظهر في البحث.
const PERSONAL = ['/notifications', '/surveys', '/complaints', '/my-library'];
// من لوحة الوحدة تُفتح صفحة إعداداتها فقط.
const SETTING_TABS: Record<string, string[]> = { '/affairs': ['settings'], '/human-resources': ['lists', 'leave-types', 'schedules'] };

const within = (pathname: string, pages: string[]) => pages.some((p) => pathname === p || pathname.startsWith(`${p}/`));
export const isSuper = (user: AuthUser | null | undefined) => user?.accountType === 'SUPER_ADMIN';
export const inSuperSearch = (pathname: string) => within(pathname, PAGES);
export const superCanOpen = (pathname: string, search = '') => within(pathname, [...PAGES, ...PERSONAL]) || Boolean(SETTING_TABS[pathname]?.includes(new URLSearchParams(search).get('tab') ?? ''));

// صفحة المتابعة المقابلة للوحة التشغيلية.
const MODULE_OF: Array<[string, string]> = [
  ['/finance', 'finance'], ['/exams', 'exams'], ['/affairs', 'affairs'], ['/student', 'affairs'], ['/human-resources', 'hr'], ['/hr-requests', 'hr'], ['/library', 'stores'], ['/store', 'stores'], ['/correspondence', 'letters'], ['/quality', 'quality'], ['/my-quality', 'quality'],
  ['/academic', 'academic'], ['/supervisor', 'academic'], ['/courses', 'academic'], ['/scheduling', 'academic'], ['/timetable', 'academic'], ['/results', 'academic'],
];
export const followPath = (pathname: string) => { const m = MODULE_OF.find(([p]) => pathname.startsWith(p)); return m ? `/central/modules/${m[1]}?p=all` : '/central/modules'; };
