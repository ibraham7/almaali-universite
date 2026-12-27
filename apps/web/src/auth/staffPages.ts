import type { AuthUser } from '../types/auth';

// كل حسابات الموظفين والمدرّسين (ما عدا الطالب). صفحاتهم تُفتح بحسب الصلاحية الفعلية لا بحسب اسم الدور.
export const STAFF_ROLES = ['SYSTEM_ADMIN', 'SYSTEM_SUPERVISOR', 'EMPLOYEE', 'FACULTY_STAFF', 'ADVISOR', 'REGISTRAR', 'ACADEMIC_AFFAIRS', 'AFFAIRS_STAFF', 'SITE_EDITOR', 'FINANCE_STAFF', 'HR_STAFF', 'LIBRARY_STAFF', 'QUALITY_OFFICE', 'SECRETARIAT'];

// صلاحيات كل صفحة (تكفي واحدة منها)، نفسها للقائمة الجانبية وللصفحة. roles: أدوار تفتحها بلا صلاحية مفصّلة.
// own: صفحة شخصية لا تفتح لمدير النظام تلقائياً (جدول المدرّس نفسه).
// central: صفحات الإدارة المركزية، لمدير النظام الأعلى ولمن مُنح صلاحيتها، ولا تفتح لمدير النظام التشغيلي.
export interface StaffPage { perms: string[]; roles?: string[]; own?: boolean; central?: boolean }
export const STAFF_PAGES: Record<string, StaffPage> = {
  '/central/modules': { perms: ['central.overview.view'], central: true },
  '/central/reports': { perms: ['central.overview.view'], central: true },
  '/central/quality': { perms: ['central.quality.view'], central: true },
  '/central/system': { perms: ['central.system.view'], central: true },
  '/central/backup': { perms: ['central.backup.view'], central: true },
  '/central/settings': { perms: [], central: true },
  '/central/support': { perms: [], central: true },
  '/teaching/timetable': { perms: ['teaching.attendance.update'], roles: ['FACULTY_STAFF'], own: true },
  '/teaching/availability': { perms: ['teaching.attendance.update'], roles: ['FACULTY_STAFF'], own: true },
  '/teaching/sections': { perms: ['teaching.attendance.update', 'teaching.attendance.view', 'teaching.attendance.manage'], roles: ['FACULTY_STAFF'] },
  '/library': { perms: ['library.catalog.manage', 'library.loans.manage', 'library.inventory.manage', 'library.reports.view', 'library.settings.manage'] },
  '/my-library': { perms: [], roles: STAFF_ROLES },
  '/stores': { perms: ['stores.stock.view', 'stores.items.manage', 'stores.vouchers.create', 'stores.requests.approve'] },
  '/store-requests': { perms: [], roles: STAFF_ROLES },
  '/correspondence': { perms: [], roles: STAFF_ROLES },
  '/help-center': { perms: ['help.guides.update', 'help.publishing.approve', 'help.requests.manage'] },
  '/quality': { perms: ['quality.surveys.manage', 'quality.results.view', 'quality.office.view', 'quality.planning.manage', 'quality.standards.manage', 'quality.evaluations.manage', 'quality.review.update', 'quality.approval.approve', 'quality.improvement.manage', 'quality.complaints.manage'] },
  // تظهر بالقائمة لمن عُيّن على وحدة أو أُسند إليه إجراء، والخادم يفحص ذلك في كل طلب.
  '/my-quality': { perms: [], roles: STAFF_ROLES },
  '/surveys': { perms: [], roles: STAFF_ROLES },
  '/reminders': { perms: ['reminders.items.manage'] },
  '/insights': { perms: ['oversight.kpi.view'] },
  '/exams/schedule': { perms: ['results.exam_schedule.view', 'results.exam_schedule.update', 'results.exam_schedule.manage'] },
  '/exams/letters': { perms: ['results.exam_letters.view', 'results.exam_letters.create', 'results.exam_letters.approve'] },
  '/exams/tracking': { perms: ['results.exam_tracking.view', 'results.exam_tracking.update'] },
  '/exams/teachers': { perms: ['results.exam_schedule.view', 'results.exam_schedule.update', 'results.exam_schedule.manage', 'results.invigilation.manage', 'results.sheets.view', 'results.sheets.update', 'results.reports.view'] },
  '/exams/reports': { perms: ['results.reports.view'] },
  '/exams/transcript': { perms: ['results.reports.view'] },
  '/exams/invigilation': { perms: ['results.invigilation.manage'] },
  '/exams/exam-day': { perms: ['results.exam_day.update', 'results.invigilation.manage'] },
  '/exams/eligibility': { perms: ['results.eligibility.view', 'results.eligibility.update', 'results.eligibility.approve', 'results.financial_hold.manage'] },
  '/exams/appeals': { perms: ['results.appeals.view', 'results.appeals.approve'] },
  '/exams/grades': { perms: ['results.sheets.view', 'results.sheets.update', 'results.grades.create', 'results.department_approval.approve', 'results.dean_approval.approve', 'results.final_approval.approve', 'results.publication.manage', 'results.exam_types.manage'] },
  '/academic-calendar': { perms: ['calendar.terms.view', 'calendar.terms.manage', 'academic.calendar.manage', 'calendar.stages.update', 'calendar.terms.approve', 'calendar.reopening.approve', 'calendar.archiving.approve', 'calendar.stage_requests.approve'] },
  '/hr-requests': { perms: ['requests.hr.approve', 'requests.director.approve', 'requests.finance.approve', 'requests.queue.view'] },
  '/student-requests': { perms: ['requests.queue.view', 'requests.exams.approve', 'requests.finance.approve', 'requests.dean.approve', 'requests.affairs.approve', 'requests.registry.approve'], roles: ['REGISTRAR', 'ACADEMIC_AFFAIRS', 'AFFAIRS_STAFF'] },
};

export const staffPageOf = (pathname: string): StaffPage | null => {
  const path = Object.keys(STAFF_PAGES).find((p) => pathname === p || pathname.startsWith(`${p}/`));
  return path ? STAFF_PAGES[path] : null;
};

// perms = null: الصلاحيات قيد التحميل. isTeacher: الحساب مربوط باسم مدرّس.
// المرشد الأكاديمي نوع حسابه «عضو هيئة تدريسية»، لكنه لا يدرّس ما لم يُربط بمدرّس أو يُمنح صلاحية التدريس.
export function canOpenStaffPage(user: AuthUser | null | undefined, page: StaffPage, perms: Set<string> | null, isTeacher: boolean) {
  const roles = user?.roles?.length ? user.roles : [user?.role ?? ''];
  if (page.central) return user?.accountType === 'SUPER_ADMIN' || (!roles.includes('SYSTEM_ADMIN') && Boolean(perms && page.perms.some((k) => perms.has(k))));
  return (!page.own && roles.includes('SYSTEM_ADMIN')) || Boolean(page.roles?.some((r) => roles.includes(r) && (r !== 'FACULTY_STAFF' || isTeacher || !roles.includes('ADVISOR')))) || Boolean(perms && !(page.own && roles.includes('SYSTEM_ADMIN')) && page.perms.some((k) => perms.has(k)));
}
