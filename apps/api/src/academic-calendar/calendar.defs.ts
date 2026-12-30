import { tr } from '../i18n/index.js';
// قواعد التقويم الجامعي (دوال صرفة قابلة للاختبار): دورة حياة الفصل، أنواع المواعيد، وتوقيت الإشعارات.

export type TermStatus = 'DRAFT' | 'PREPARING' | 'READY' | 'OPEN' | 'EXAMS' | 'GRADING' | 'CLOSED' | 'ARCHIVED';
export type EventType = 'REGISTRATION' | 'ADD_DROP' | 'TEACHING' | 'MIDTERM_EXAMS' | 'FINAL_EXAMS' | 'GRADE_ENTRY' | 'RESULTS' | 'HOLIDAY' | 'ACTIVITY' | 'OTHER';
export type NotifyTiming = 'BEFORE_START' | 'AT_START' | 'BEFORE_END' | 'AT_END';
export type Audience = 'STUDENTS' | 'ADVISORS' | 'TEACHERS' | 'STAFF';
export type PolicyAction = 'create' | 'update' | 'cancel';

export const STATUS_ORDER: TermStatus[] = ['DRAFT', 'PREPARING', 'READY', 'OPEN', 'EXAMS', 'GRADING', 'CLOSED', 'ARCHIVED'];

export const STATUS_LABEL: Record<TermStatus, string> = {
  DRAFT: 'مسودة',
  PREPARING: 'قيد التحضير',
  READY: 'جاهز للافتتاح',
  OPEN: 'مفتوح (قيد التدريس)',
  EXAMS: 'فترة الامتحانات',
  GRADING: 'رصد العلامات واعتمادها',
  CLOSED: 'مغلق أكاديميًا',
  ARCHIVED: 'مؤرشف',
};

export const EVENT_TYPES: EventType[] = ['REGISTRATION', 'ADD_DROP', 'TEACHING', 'MIDTERM_EXAMS', 'FINAL_EXAMS', 'GRADE_ENTRY', 'RESULTS', 'HOLIDAY', 'ACTIVITY', 'OTHER'];

export const EVENT_LABEL: Record<EventType, string> = {
  REGISTRATION: 'التسجيل',
  ADD_DROP: 'الإضافة والحذف',
  TEACHING: 'فترة التدريس',
  MIDTERM_EXAMS: 'الامتحانات النصفية',
  FINAL_EXAMS: 'الامتحانات النهائية',
  GRADE_ENTRY: 'رصد العلامات',
  RESULTS: 'إعلان النتائج',
  HOLIDAY: 'عطلة',
  ACTIVITY: 'نشاط أو فعالية',
  OTHER: 'موعد آخر',
};

// مواعيد التسجيل موحّدة لكل الكليات: لا تقبل نطاقًا غير الجامعة.
export const UNIVERSITY_ONLY: EventType[] = ['REGISTRATION', 'ADD_DROP'];

export const TIMING_LABEL: Record<NotifyTiming, string> = {
  BEFORE_START: 'قبل بداية الموعد',
  AT_START: 'عند بداية الموعد',
  BEFORE_END: 'قبل انتهاء الموعد',
  AT_END: 'عند انتهاء الموعد',
};

export const AUDIENCES: Audience[] = ['STUDENTS', 'ADVISORS', 'TEACHERS', 'STAFF'];
export const AUDIENCE_LABEL: Record<Audience, string> = { STUDENTS: 'الطلاب', ADVISORS: 'المرشدون الأكاديميون', TEACHERS: 'المدرّسون', STAFF: 'الإداريون (التسجيل والشؤون)' };

// الحالات التي تُعدّ فيها بيانات الفصل مقفلة للتعديل.
export const LOCKED: TermStatus[] = ['CLOSED', 'ARCHIVED'];
// الحالات التي تُرسل فيها إشعارات المواعيد.
export const NOTIFYING: TermStatus[] = ['PREPARING', 'READY', 'OPEN', 'EXAMS', 'GRADING'];

const idx = (s: TermStatus) => STATUS_ORDER.indexOf(s);

// الانتقالات اليدوية: خطوة للأمام أو للخلف بين «مسودة» و«رصد العلامات». الإغلاق والأرشفة وإعادة الفتح لها مسارات خاصة.
export function manualTargets(current: TermStatus): { next: TermStatus | null; prev: TermStatus | null } {
  const i = idx(current);
  const grading = idx('GRADING');
  return {
    next: i >= 0 && i < grading ? STATUS_ORDER[i + 1] : null,
    prev: i > 0 && i <= grading ? STATUS_ORDER[i - 1] : null,
  };
}

/* ---------- إجراءات المراحل: صلاحية مستقلة لكل إجراء، واعتماد اختياري حسب المرحلة ---------- */

export type StageAction = 'PREPARING' | 'READY' | 'OPEN' | 'EXAMS' | 'GRADING' | 'BACK' | 'CLOSE' | 'REOPEN' | 'ARCHIVE';
export const STAGE_ACTIONS: StageAction[] = ['PREPARING', 'READY', 'OPEN', 'EXAMS', 'GRADING', 'BACK', 'CLOSE', 'REOPEN', 'ARCHIVE'];

export const STAGE_ACTION_LABEL: Record<StageAction, string> = {
  PREPARING: 'بدء تحضير الفصل',
  READY: 'اعتماد جاهزية الفصل للافتتاح',
  OPEN: 'افتتاح الفصل (بدء التدريس)',
  EXAMS: 'بدء فترة الامتحانات',
  GRADING: 'بدء رصد العلامات واعتمادها',
  BACK: 'إرجاع الفصل لمرحلة سابقة',
  CLOSE: 'الإغلاق الأكاديمي',
  REOPEN: 'إعادة فتح فصل مغلق',
  ARCHIVE: 'أرشفة الفصل',
};

// الصلاحية العامة لكل إجراء (من شاشة الأدوار والصلاحيات). الاعتماد له صلاحية منفصلة.
export const STAGE_PERMISSION: Record<StageAction, string> = {
  PREPARING: 'calendar.stages.update', READY: 'calendar.stages.update', OPEN: 'calendar.stages.update', EXAMS: 'calendar.stages.update', GRADING: 'calendar.stages.update', BACK: 'calendar.stages.update',
  CLOSE: 'calendar.terms.approve', REOPEN: 'calendar.reopening.approve', ARCHIVE: 'calendar.archiving.approve',
};
export const STAGE_APPROVE_PERMISSION = 'calendar.stage_requests.approve';

export type StageRequestStatus = 'PENDING' | 'APPROVED' | 'REJECTED' | 'CANCELLED' | 'EXECUTED';
export const STAGE_REQUEST_LABEL: Record<StageRequestStatus, string> = {
  PENDING: 'بانتظار الاعتماد', APPROVED: 'اعتُمد ونُفّذ', REJECTED: 'مرفوض', CANCELLED: 'مسحوب', EXECUTED: 'نُفّذ مباشرة',
};

// قائمة أدوار فارغة = كل من يملك الصلاحية العامة.
export const roleAllowed = (list: string[], roles: Set<string>) => list.length === 0 || list.some((r) => roles.has(r));

// الإجراء المقابل للانتقال للأمام إلى حالة.
export const forwardAction = (to: TermStatus): StageAction | null => (['PREPARING', 'READY', 'OPEN', 'EXAMS', 'GRADING'] as TermStatus[]).includes(to) ? (to as StageAction) : null;

export interface ReadinessInput { semesters: number; validDates: boolean; events: Array<{ type: EventType; isCancelled: boolean; startAt?: Date; endAt?: Date }>; now?: Date }
export interface Check { key: string; label: string; ok: boolean; detail?: string }

// شروط الانتقال للأمام: ما لم تتحقق كلها يبقى الفصل في حالته.
export function readinessFor(target: TermStatus, input: ReadinessInput): Check[] {
  const has = (t: EventType) => input.events.some((e) => e.type === t && !e.isCancelled);
  const checks: Check[] = [];
  if (idx(target) >= idx('PREPARING')) {
    checks.push({ key: 'dates', label: tr('academic:theStartAndEndDatesOfThe'), ok: input.validDates });
    checks.push({ key: 'semesters', label: tr('academic:atLeastOneStudyPlanSemesterIs'), ok: input.semesters > 0, detail: tr('academic:semestersLinkedSemesters', { semesters: input.semesters }) });
  }
  if (idx(target) >= idx('READY')) {
    checks.push({ key: 'registration', label: tr('academic:theRegistrationDateIsSet'), ok: has('REGISTRATION') });
    checks.push({ key: 'teaching', label: tr('academic:theTeachingPeriodIsSet'), ok: has('TEACHING') });
  }
  const now = (input.now ?? new Date()).getTime();
  const live = (t: EventType) => input.events.filter((e) => e.type === t && !e.isCancelled);
  const started = (t: EventType) => live(t).some((e) => e.startAt && e.startAt.getTime() <= now);
  if (target === 'OPEN') {
    checks.push({ key: 'registrationStarted', label: tr('academic:theRegistrationDateHasStarted'), ok: started('REGISTRATION') });
  }
  if (target === 'EXAMS') {
    checks.push({ key: 'finals', label: tr('academic:theFinalExamsDateIsSet'), ok: has('FINAL_EXAMS') });
    checks.push({ key: 'examsStarted', label: tr('academic:theExamPeriodMidtermOrFinalHas'), ok: started('MIDTERM_EXAMS') || started('FINAL_EXAMS') });
  }
  if (target === 'GRADING') {
    checks.push({ key: 'gradeEntry', label: tr('academic:theGradeEntryDateIsSet'), ok: has('GRADE_ENTRY') });
    checks.push({ key: 'finalsStarted', label: tr('academic:theFinalExamsHaveStarted'), ok: started('FINAL_EXAMS') });
  }
  return checks;
}

const DAY = 86_400_000;

// لحظة إرسال الإشعار ونافذة صلاحيته: لا يُرسل إشعار «قبل البداية» بعد أن يبدأ الموعد، ولا «عند الانتهاء» بعد يوم من انتهائه.
export function fireWindow(timing: NotifyTiming, offsetDays: number, startAt: Date, endAt: Date): { fireAt: Date; until: Date; anchor: Date } {
  const off = Math.max(0, offsetDays) * DAY;
  switch (timing) {
    case 'BEFORE_START': return { fireAt: new Date(startAt.getTime() - off), until: startAt, anchor: startAt };
    case 'AT_START': return { fireAt: startAt, until: new Date(Math.min(startAt.getTime() + DAY, Math.max(endAt.getTime(), startAt.getTime() + 1))), anchor: startAt };
    case 'BEFORE_END': return { fireAt: new Date(endAt.getTime() - off), until: endAt, anchor: endAt };
    case 'AT_END': return { fireAt: endAt, until: new Date(endAt.getTime() + DAY), anchor: endAt };
  }
}

export function isDue(timing: NotifyTiming, offsetDays: number, startAt: Date, endAt: Date, now: Date) {
  const w = fireWindow(timing, offsetDays, startAt, endAt);
  return now.getTime() >= w.fireAt.getTime() && now.getTime() < w.until.getTime();
}

// مفتاح منع التكرار: يتغيّر بتغيّر موعد البداية/النهاية، فتمديد الموعد يعيد تذكير «قبل الانتهاء».
export function dedupeKey(eventId: string, ruleId: string, timing: NotifyTiming, startAt: Date, endAt: Date) {
  return `cal:${eventId}:${ruleId}:${fireWindow(timing, 0, startAt, endAt).anchor.getTime()}`;
}

const fmt = (d: Date) => d.toLocaleDateString('ar-SY-u-nu-latn', { year: 'numeric', month: 'long', day: 'numeric', timeZone: 'Asia/Damascus' });

// متغيرات النص: {الموعد} {الفصل} {البداية} {النهاية} {الأيام} (المتبقية حتى البداية أو النهاية)
export function renderTemplate(text: string, v: { title: string; term: string; startAt: Date; endAt: Date; offsetDays: number }) {
  return text
    .replaceAll('{الموعد}', v.title)
    .replaceAll('{الفصل}', v.term)
    .replaceAll('{البداية}', fmt(v.startAt))
    .replaceAll('{النهاية}', fmt(v.endAt))
    .replaceAll('{الأيام}', String(v.offsetDays));
}

export interface ClosingInput {
  status: TermStatus;
  now: Date;
  termEnd: Date;
  events: Array<{ type: EventType; endAt: Date; isCancelled: boolean }>;
  upcomingExamSessions: number;
  sectionsWithStudents: number;
  sheetsMissing: number;
  sheetsInEntry: number;
  sheetsInReview: number;
  sheetsPublished: number;
  openAppeals: number;
  pendingEnrollments: number;
}

// شروط الإغلاق الأكاديمي (T030): انتهاء الفصل بالتاريخ وحده لا يكفي.
export function closingChecklist(c: ClosingInput): Check[] {
  const active = c.events.filter((e) => !e.isCancelled);
  const ended = (types: EventType[]) => active.filter((e) => types.includes(e.type)).every((e) => e.endAt.getTime() <= c.now.getTime());
  const teaching = active.some((e) => e.type === 'TEACHING') ? ended(['TEACHING']) : c.termEnd.getTime() <= c.now.getTime();
  const exams = ended(['MIDTERM_EXAMS', 'FINAL_EXAMS']) && c.upcomingExamSessions === 0;
  const entered = c.sheetsMissing === 0 && c.sheetsInEntry === 0;
  const approved = entered && c.sheetsInReview === 0 && c.sheetsPublished === c.sectionsWithStudents && c.openAppeals === 0;
  return [
    { key: 'status', label: 'الفصل في مرحلة رصد العلامات واعتمادها', ok: c.status === 'GRADING', detail: STATUS_LABEL[c.status] },
    { key: 'teaching', label: 'انتهاء فترة التدريس', ok: teaching },
    { key: 'registrations', label: 'البتّ في كل طلبات التسجيل (لا تسجيل بانتظار المرشد)', ok: c.pendingEnrollments === 0, detail: c.pendingEnrollments ? `${c.pendingEnrollments} تسجيل بانتظار الموافقة` : undefined },
    { key: 'exams', label: 'انتهاء فترة الامتحانات', ok: exams, detail: c.upcomingExamSessions ? `${c.upcomingExamSessions} امتحان منشور لم يُعقد بعد` : undefined },
    { key: 'grades', label: 'استكمال إدخال العلامات لكل الشعب', ok: entered, detail: entered ? `${c.sectionsWithStudents} شعبة` : `${c.sheetsMissing} شعبة بلا كشف، ${c.sheetsInEntry} كشف قيد الإدخال` },
    { key: 'results', label: 'اعتماد العلامات والنتائج النهائية ونشرها', ok: approved, detail: approved ? undefined : [c.sheetsInReview ? `${c.sheetsInReview} كشف قيد الاعتماد` : '', c.openAppeals ? `${c.openAppeals} تظلّم مفتوح` : '', c.sheetsPublished < c.sectionsWithStudents ? `${c.sheetsPublished} من ${c.sectionsWithStudents} منشور` : ''].filter(Boolean).join('، ') },
  ];
}
