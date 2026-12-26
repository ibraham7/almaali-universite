export type ModuleKey = 'finance' | 'exams' | 'affairs' | 'academic' | 'hr' | 'stores' | 'letters' | 'support' | 'system';

// الوحدة التي يتبع لها عنصر في سجل العمليات.
const RULES: Array<[RegExp, ModuleKey]> = [
  [/^Hr/, 'hr'],
  [/^(Finance|Expense)/, 'finance'],
  [/^(Exam|GradeSheet|GradeEntry|GradeAppeal|CourseResult)/, 'exams'],
  [/^(Library|Store)/, 'stores'],
  [/^Letter/, 'letters'],
  [/^(Support|SiteContactMessage|Survey)/, 'support'],
  [/^(StudentEnrollment|EnrollmentItem|AdvisorApproval|StudyPlan|Course|College|Department|Program|Semester|RegistrationPeriod|University|Calendar|Academic|GradeScale|Lecture|Classroom|Section|Teacher|Timetable)/, 'academic'],
  [/^(Student|IssuedDocument|DocumentType|Affairs|RequestReferral)/, 'affairs'],
];
export const moduleOf = (entity: string): ModuleKey => RULES.find(([r]) => r.test(entity))?.[1] ?? 'system';

export const percent = (part: number, total: number) => (total ? Math.min(100, Math.round((part / total) * 1000) / 10) : null);
// نسبة التغيّر عن الفترة السابقة؛ لا معنى لها إن كانت السابقة شبه فارغة.
export const change = (now: number, before: number) => (before >= 10 ? Math.round(((now - before) / before) * 100) : null);

const DAY = 86_400_000;
export const WINDOW_DAYS = 30;
export interface DayRow { day: Date; firstAt: Date; upSeconds: number; requests: number; totalMs: number }

// توفر النظام ومتوسط الاستجابة خلال آخر 30 يوماً، أو منذ بدء القياس إن كان أحدث. اليوم الذي لا سجل له كان النظام متوقفاً فيه.
export function vitals(rows: DayRow[], now: Date) {
  if (!rows.length) return { availability: null, responseMs: null, since: null };
  const first = rows.reduce((a, r) => (r.day < a.day ? r : a)); const from = new Date(Math.floor(+now / DAY) * DAY - (WINDOW_DAYS - 1) * DAY);
  const start = first.firstAt > from ? first.firstAt : from; const inside = rows.filter((r) => r.day >= from);
  const elapsed = (+now - +start) / 1000; const sum = (k: 'upSeconds' | 'requests' | 'totalMs') => inside.reduce((a, r) => a + r[k], 0);
  // أقل من ساعة قياس لا تكفي لنسبة مفيدة.
  return { availability: elapsed < 3600 ? null : percent(sum('upSeconds'), elapsed), responseMs: sum('requests') ? Math.round(sum('totalMs') / sum('requests')) : null, since: start.toISOString() };
}

export interface Point { key: string; operations: number; users: number }
// ترتيب نقاط المنحنى وملء الفترات الفارغة بأصفار.
export function fillPoints(keys: string[], rows: Point[]): Point[] {
  const found = new Map(rows.map((r) => [r.key, r]));
  return keys.map((key) => found.get(key) ?? { key, operations: 0, users: 0 });
}
export function monthKeys(year: number, month: number, count: number) {
  return Array.from({ length: count }, (_, i) => new Date(Date.UTC(year, month - count + 1 + i, 1)).toISOString().slice(0, 7));
}
// بدايات الأسابيع (الاثنين كما في PostgreSQL) من بداية الفصل حتى اليوم.
export function weekKeys(start: string, today: string) {
  const at = new Date(`${start}T00:00:00Z`); at.setUTCDate(at.getUTCDate() - ((at.getUTCDay() + 6) % 7)); const out: string[] = [];
  for (const end = new Date(`${today}T00:00:00Z`); at <= end && out.length < 30; at.setUTCDate(at.getUTCDate() + 7)) out.push(at.toISOString().slice(0, 10));
  return out;
}
