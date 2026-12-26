export type ModuleKey = 'finance' | 'exams' | 'affairs' | 'academic' | 'hr' | 'stores' | 'letters' | 'support' | 'quality' | 'system';

// الوحدة التي يتبع لها عنصر في سجل العمليات.
const RULES: Array<[RegExp, ModuleKey]> = [
  [/^Hr/, 'hr'],
  [/^(Finance|Expense)/, 'finance'],
  [/^(Exam|GradeSheet|GradeEntry|GradeAppeal|CourseResult)/, 'exams'],
  [/^(Library|Store)/, 'stores'],
  [/^Letter/, 'letters'],
  [/^(Qa[A-Z]|Survey)/, 'quality'],
  [/^(Support|SiteContactMessage)/, 'support'],
  [/^(StudentEnrollment|EnrollmentItem|AdvisorApproval|StudyPlan|Course|College|Department|Program|Semester|RegistrationPeriod|University|Calendar|Academic|GradeScale|Lecture|Classroom|Section|Teacher|Timetable)/, 'academic'],
  [/^(Student|IssuedDocument|DocumentType|Affairs|RequestReferral)/, 'affairs'],
];
export const moduleOf = (entity: string): ModuleKey => RULES.find(([r]) => r.test(entity))?.[1] ?? 'system';

export const percent = (part: number, total: number) => (total ? Math.min(100, Math.round((part / total) * 1000) / 10) : null);
// نسبة التغيّر عن الفترة السابقة؛ لا معنى لها إن كانت السابقة شبه فارغة.
export const change = (now: number, before: number) => (before >= 10 ? Math.round(((now - before) / before) * 100) : null);

const DAY = 86_400_000;
export const WINDOW_DAYS = 30;
export interface DayRow { day: Date; firstAt: Date; upSeconds: number; requests: number; totalMs: number; errors?: number }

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

/* ---------- الفترات (بتوقيت دمشق الثابت +03) ---------- */
export interface Period { from: string | null; to: string }
export const isDay = (s: unknown): s is string => typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(+new Date(`${s}T00:00:00Z`)) && new Date(`${s}T00:00:00Z`).toISOString().startsWith(s);
export const startOf = (day: string) => new Date(`${day}T00:00:00+03:00`);
export const addDays = (day: string, n: number) => new Date(+new Date(`${day}T00:00:00Z`) + n * DAY).toISOString().slice(0, 10);
export const dayOf = (d: Date) => new Date(+d + 3 * 3_600_000).toISOString().slice(0, 10);
export const bounds = (p: Period) => ({ from: p.from ? startOf(p.from) : null, to: startOf(addDays(p.to, 1)) });
const lengthOf = (from: string, to: string) => Math.round((+new Date(to) - +new Date(from)) / DAY) + 1;
// الفترة السابقة مباشرة بنفس الطول.
export function previous(p: Period): Period | null {
  if (!p.from) return null; const n = lengthOf(p.from, p.to);
  return { from: addDays(p.from, -n), to: addDays(p.from, -1) };
}
// نقاط المنحنى: يومي حتى شهر، أسبوعي حتى أربعة أشهر، وإلا شهري.
export function buckets(p: { from: string; to: string }): { unit: 'day' | 'week' | 'month'; starts: string[] } {
  const n = lengthOf(p.from, p.to); const starts: string[] = [];
  if (n <= 31) { for (let i = 0; i < n; i += 1) starts.push(addDays(p.from, i)); return { unit: 'day', starts }; }
  if (n <= 124) { for (let d = p.from; d <= p.to; d = addDays(d, 7)) starts.push(d); return { unit: 'week', starts }; }
  const [y, m] = p.from.split('-').map(Number); const at = new Date(Date.UTC(y, m - 1, 1));
  for (; at.toISOString().slice(0, 10) <= p.to; at.setUTCMonth(at.getUTCMonth() + 1)) starts.push(at.toISOString().slice(0, 10));
  return { unit: 'month', starts };
}

/* ---------- مؤشرات مجموعة معاملات ---------- */
export interface FactLike { done: boolean; cancelled: boolean; tracked: boolean; createdAt: Date; closedAt: Date | null; dueAt: Date | null }
export interface Stats { created: number; done: number; open: number; percent: number | null; overdue: number; avgDays: number | null; onTime: number | null; cancelled: number; volume: number }
export const isOverdue = (f: FactLike, now: Date) => !f.done && !f.cancelled && Boolean(f.dueAt && f.dueAt < now);
// كل الأرقام عن المعاملات التي وردت ضمن الفترة وما آلت إليه حتى الآن، فتطابق القائمة التي تُفتح منها.
export function stats(facts: FactLike[], now: Date): Stats {
  const work = facts.filter((f) => f.tracked && !f.cancelled); const done = work.filter((f) => f.done); const timed = done.filter((f) => f.closedAt && f.closedAt >= f.createdAt);
  const due = done.filter((f) => f.closedAt && f.dueAt); const days = timed.reduce((a, f) => a + (+f.closedAt! - +f.createdAt) / DAY, 0);
  return {
    created: work.length, done: done.length, open: work.length - done.length, percent: percent(done.length, work.length), overdue: facts.filter((f) => isOverdue(f, now)).length,
    avgDays: timed.length ? Math.round((days / timed.length) * 10) / 10 : null, onTime: percent(due.filter((f) => f.closedAt! <= f.dueAt!).length, due.length),
    cancelled: facts.filter((f) => f.cancelled).length, volume: facts.filter((f) => !f.tracked && !f.cancelled).length,
  };
}
export function series(facts: FactLike[], starts: string[]) {
  const out = starts.map((key) => ({ key, created: 0, done: 0 }));
  for (const f of facts) {
    if (f.cancelled || !f.tracked) continue; const d = dayOf(f.createdAt); let i = starts.length - 1; while (i > 0 && starts[i] > d) i -= 1;
    if (i >= 0) { out[i].created += 1; if (f.done) out[i].done += 1; }
  }
  return out;
}
// أداء النظام يوماً بيوم. اليوم الذي لا سجل له بعد بدء القياس كان النظام متوقفاً فيه.
export function dayVitals(rows: DayRow[], days: number, now: Date) {
  if (!rows.length) return []; const byDay = new Map(rows.map((r) => [r.day.toISOString().slice(0, 10), r])); const today = now.toISOString().slice(0, 10); const first = [...byDay.keys()].sort()[0];
  const out: Array<{ day: string; availability: number | null; responseMs: number | null; requests: number; errors: number }> = [];
  for (let day = [first, addDays(today, 1 - days)].sort()[1]; day <= today; day = addDays(day, 1)) {
    const r = byDay.get(day); const from = day === first && r ? +r.firstAt : +new Date(`${day}T00:00:00Z`); const elapsed = (Math.min(+now, +new Date(`${day}T00:00:00Z`) + DAY) - from) / 1000;
    out.push({ day, availability: elapsed < 600 ? null : percent(r?.upSeconds ?? 0, elapsed), responseMs: r?.requests ? Math.round(r.totalMs / r.requests) : null, requests: r?.requests ?? 0, errors: r?.errors ?? 0 });
  }
  return out;
}
