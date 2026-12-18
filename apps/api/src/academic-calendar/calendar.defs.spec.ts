import { describe, expect, it } from 'vitest';
import { STAGE_ACTIONS, STAGE_PERMISSION, closingChecklist, dedupeKey, forwardAction, isDue, manualTargets, readinessFor, renderTemplate, roleAllowed } from './calendar.defs.js';
import { semesterLock } from './term-lock.js';

const D = (s: string) => new Date(s);

describe('دورة حياة الفصل', () => {
  it('خطوة للأمام أو للخلف فقط، والإغلاق والأرشفة خارج الانتقال اليدوي', () => {
    expect(manualTargets('DRAFT')).toEqual({ next: 'PREPARING', prev: null });
    expect(manualTargets('OPEN')).toEqual({ next: 'EXAMS', prev: 'READY' });
    expect(manualTargets('GRADING')).toEqual({ next: null, prev: 'EXAMS' });
    expect(manualTargets('CLOSED')).toEqual({ next: null, prev: null });
    expect(manualTargets('ARCHIVED')).toEqual({ next: null, prev: null });
  });

  it('الجاهزية للافتتاح تتطلب موعد التسجيل وفترة التدريس', () => {
    const base = { semesters: 3, validDates: true, events: [{ type: 'REGISTRATION' as const, isCancelled: false }] };
    expect(readinessFor('PREPARING', base).every((c) => c.ok)).toBe(true);
    expect(readinessFor('READY', base).find((c) => c.key === 'teaching')?.ok).toBe(false);
    expect(readinessFor('READY', { ...base, events: [...base.events, { type: 'TEACHING', isCancelled: true }] }).find((c) => c.key === 'teaching')?.ok).toBe(false);
    expect(readinessFor('PREPARING', { ...base, semesters: 0 }).find((c) => c.key === 'semesters')?.ok).toBe(false);
  });

  it('مراحل التشغيل: الافتتاح بعد بدء التسجيل، والامتحانات والرصد بمواعيدها', () => {
    const now = new Date('2027-03-01T00:00:00Z');
    const ev = (type: 'REGISTRATION' | 'FINAL_EXAMS' | 'GRADE_ENTRY', start: string) => ({ type, isCancelled: false, startAt: new Date(start), endAt: new Date('2027-07-01T00:00:00Z') });
    const input = (events: ReturnType<typeof ev>[]) => ({ semesters: 1, validDates: true, now, events: [...events, { type: 'TEACHING' as const, isCancelled: false }] });
    expect(readinessFor('OPEN', input([ev('REGISTRATION', '2027-04-01')])).find((c) => c.key === 'registrationStarted')?.ok).toBe(false);
    expect(readinessFor('OPEN', input([ev('REGISTRATION', '2027-02-01')])).every((c) => c.ok)).toBe(true);
    expect(readinessFor('EXAMS', input([ev('REGISTRATION', '2027-02-01')])).find((c) => c.key === 'finals')?.ok).toBe(false);
    expect(readinessFor('GRADING', input([ev('REGISTRATION', '2027-02-01'), ev('FINAL_EXAMS', '2027-02-20')])).find((c) => c.key === 'gradeEntry')?.ok).toBe(false);
    expect(readinessFor('GRADING', input([ev('REGISTRATION', '2027-02-01'), ev('FINAL_EXAMS', '2027-02-20'), ev('GRADE_ENTRY', '2027-02-25')])).every((c) => c.ok)).toBe(true);
  });
});

describe('إشعارات التقويم', () => {
  const start = D('2027-02-10T06:00:00Z');
  const end = D('2027-02-20T20:00:00Z');
  it('قبل البداية بثلاثة أيام: يُرسل من لحظة الاستحقاق حتى بداية الموعد فقط', () => {
    expect(isDue('BEFORE_START', 3, start, end, D('2027-02-06T00:00:00Z'))).toBe(false);
    expect(isDue('BEFORE_START', 3, start, end, D('2027-02-07T07:00:00Z'))).toBe(true);
    expect(isDue('BEFORE_START', 3, start, end, D('2027-02-11T00:00:00Z'))).toBe(false);
  });
  it('عند الانتهاء: خلال يوم من النهاية فقط', () => {
    expect(isDue('AT_END', 0, start, end, D('2027-02-20T19:00:00Z'))).toBe(false);
    expect(isDue('AT_END', 0, start, end, D('2027-02-21T10:00:00Z'))).toBe(true);
    expect(isDue('AT_END', 0, start, end, D('2027-02-22T10:00:00Z'))).toBe(false);
  });
  it('تمديد الموعد يغيّر مفتاح تذكير النهاية ولا يغيّر مفتاح البداية', () => {
    const later = D('2027-02-25T20:00:00Z');
    expect(dedupeKey('e', 'r', 'BEFORE_END', start, end)).not.toBe(dedupeKey('e', 'r', 'BEFORE_END', start, later));
    expect(dedupeKey('e', 'r', 'BEFORE_START', start, end)).toBe(dedupeKey('e', 'r', 'BEFORE_START', start, later));
  });
  it('متغيرات النص', () => {
    expect(renderTemplate('{الموعد} - {الفصل} بعد {الأيام} أيام', { title: 'التسجيل', term: 'الفصل الأول 2026/2027', startAt: start, endAt: end, offsetDays: 3 })).toBe('التسجيل - الفصل الأول 2026/2027 بعد 3 أيام');
  });
});

describe('الإغلاق الأكاديمي', () => {
  const now = D('2027-07-01T00:00:00Z');
  const ok = { status: 'GRADING' as const, now, termEnd: D('2027-06-20T00:00:00Z'), events: [{ type: 'TEACHING' as const, endAt: D('2027-06-01T00:00:00Z'), isCancelled: false }, { type: 'FINAL_EXAMS' as const, endAt: D('2027-06-15T00:00:00Z'), isCancelled: false }], upcomingExamSessions: 0, sectionsWithStudents: 4, sheetsMissing: 0, sheetsInEntry: 0, sheetsInReview: 0, sheetsPublished: 4, openAppeals: 0, pendingEnrollments: 0 };
  it('يُسمح بالإغلاق عند تحقق كل الشروط', () => {
    expect(closingChecklist(ok).every((c) => c.ok)).toBe(true);
  });
  it('انتهاء التاريخ وحده لا يكفي: كشف غير منشور أو تظلّم مفتوح يمنع الإغلاق', () => {
    expect(closingChecklist({ ...ok, sheetsInReview: 1, sheetsPublished: 3 }).find((c) => c.key === 'results')?.ok).toBe(false);
    expect(closingChecklist({ ...ok, openAppeals: 1 }).find((c) => c.key === 'results')?.ok).toBe(false);
    expect(closingChecklist({ ...ok, sheetsMissing: 1 }).find((c) => c.key === 'grades')?.ok).toBe(false);
    expect(closingChecklist({ ...ok, pendingEnrollments: 2 }).find((c) => c.key === 'registrations')?.ok).toBe(false);
    expect(closingChecklist({ ...ok, status: 'EXAMS' }).find((c) => c.key === 'status')?.ok).toBe(false);
    expect(closingChecklist({ ...ok, events: [{ type: 'FINAL_EXAMS', endAt: D('2027-07-05T00:00:00Z'), isCancelled: false }] }).find((c) => c.key === 'exams')?.ok).toBe(false);
  });
});

describe('قفل بيانات الفصل المغلق', () => {
  const prisma = (links: Array<{ status: string; closedAt: Date | null }>) => ({ universityTermSemester: { findMany: async () => links.map((t) => ({ term: { nameAr: 'الفصل الأول 2026/2027', ...t } })) } });
  it('سجل قديم قبل الإغلاق مقفل، وسجل بعد الإغلاق (فصل جديد مفتوح) غير مقفل', async () => {
    const p = prisma([{ status: 'ARCHIVED', closedAt: D('2027-07-01T00:00:00Z') }, { status: 'OPEN', closedAt: null }]);
    expect(await semesterLock(p, 's', D('2027-03-01T00:00:00Z'))).toBe('الفصل الأول 2026/2027');
    expect(await semesterLock(p, 's', D('2027-09-01T00:00:00Z'))).toBeNull();
    expect(await semesterLock(p, 's')).toBeNull();
  });
  it('سجل جديد في فصل خطة مرتبط بفصول مغلقة فقط: مرفوض', async () => {
    expect(await semesterLock(prisma([{ status: 'CLOSED', closedAt: D('2027-07-01T00:00:00Z') }]), 's')).toBe('الفصل الأول 2026/2027');
    expect(await semesterLock(prisma([]), 's')).toBeNull();
    expect(await semesterLock({}, 's')).toBeNull();
  });
});

describe('صلاحيات المراحل', () => {
  it('القائمة الفارغة تعني كل من يملك الصلاحية، وإلا يلزم دور مطابق', () => {
    expect(roleAllowed([], new Set())).toBe(true);
    expect(roleAllowed(['r1'], new Set(['r2']))).toBe(false);
    expect(roleAllowed(['r1', 'r2'], new Set(['r2']))).toBe(true);
  });
  it('الانتقال للأمام فقط له إجراء مرحلة؛ الإغلاق والأرشفة لهما مسار خاص', () => {
    expect(forwardAction('OPEN')).toBe('OPEN');
    expect(forwardAction('CLOSED')).toBeNull();
    expect(forwardAction('DRAFT')).toBeNull();
  });
  it('لكل إجراء صلاحية عامة، والإغلاق وإعادة الفتح والأرشفة منفصلة', () => {
    expect(new Set(STAGE_ACTIONS.map((a) => STAGE_PERMISSION[a])).size).toBe(4);
    expect(STAGE_PERMISSION.CLOSE).not.toBe(STAGE_PERMISSION.REOPEN);
  });
});
