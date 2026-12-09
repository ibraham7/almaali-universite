import { describe, expect, it } from 'vitest';
import { DeadlineEscalationService } from './deadline-escalation.service.js';
import { DEFAULT_ESCALATION, dedupeKeyFor, levelFor, resolveConfig } from './deadline-escalation.js';

const DAY = 86_400_000;
const start = new Date('2026-12-01T00:00:00Z');
const due = new Date(start.getTime() + 10 * DAY);
const at = (days: number) => new Date(start.getTime() + days * DAY);

describe('levelFor', () => {
  it('لا مستوى قبل نصف المهلة', () => expect(levelFor(start, due, at(4.9))).toBeNull());
  it('تنبيه عند 50% وعاجل عند 80%', () => {
    expect(levelFor(start, due, at(5))).toBe('WARN');
    expect(levelFor(start, due, at(7.9))).toBe('WARN');
    expect(levelFor(start, due, at(8))).toBe('URGENT');
  });
  it('حان الموعد ثم متأخر بعد يوم ثم متأخر جدًا بعد 3 أيام', () => {
    expect(levelFor(start, due, at(10))).toBe('DUE');
    expect(levelFor(start, due, at(10.99))).toBe('DUE');
    expect(levelFor(start, due, at(11))).toBe('OVERDUE');
    expect(levelFor(start, due, at(13))).toBe('SEVERE');
  });
  it('مهلة صفرية أو سالبة لا تنتج نسبة', () => expect(levelFor(due, due, at(5))).toBeNull());
});

describe('resolveConfig', () => {
  it('يرجع للافتراضي عند قيم ناقصة أو غير منطقية', () => {
    expect(resolveConfig(undefined)).toEqual(DEFAULT_ESCALATION);
    expect(resolveConfig({ warnPercent: 90, urgentPercent: 60 })).toEqual(DEFAULT_ESCALATION);
    expect(resolveConfig({ warnPercent: 'x' })).toEqual(DEFAULT_ESCALATION);
  });
  it('يقبل ضبطًا صالحًا', () => expect(resolveConfig({ warnPercent: 30, urgentPercent: 70, overdueAfterDays: 2, severeAfterDays: 5 })).toEqual({ warnPercent: 30, urgentPercent: 70, overdueAfterDays: 2, severeAfterDays: 5 }));
});

// قاعدة بيانات مصغّرة في الذاكرة تكفي لمسار المسح.
function fakePrisma(opts: { requests?: any[]; referrals?: any[]; managers?: string[]; admins?: string[]; setting?: unknown }) {
  const rows: any[] = [];
  const tx: any = {
    $queryRawUnsafe: async () => [{ locked: true }],
    studentRequest: { findMany: async () => opts.requests ?? [] },
    requestReferral: { findMany: async () => opts.referrals ?? [] },
    affairsStaff: { findMany: async () => (opts.managers ?? []).map((userId) => ({ userId })) },
    user: { findMany: async () => (opts.admins ?? []).map((id) => ({ id })) },
    affairsNotification: {
      findMany: async ({ where }: any) => rows.filter((r) => r.dedupeKey === where.dedupeKey && where.userId.in.includes(r.userId)).map((r) => ({ userId: r.userId })),
      createMany: async ({ data }: any) => { rows.push(...data); return { count: data.length }; },
    },
  };
  const prisma: any = { affairsSetting: { findUnique: async () => (opts.setting ? { value: opts.setting } : null) }, $transaction: async (fn: any) => fn(tx) };
  return { prisma, rows };
}

const request = (over: Record<string, unknown> = {}) => ({ id: 'r1', number: 'SR-26-0001', createdAt: start, dueAt: due, assignedStaff: { userId: 'owner', isActive: true }, service: { nameAr: 'إفادة' }, ...over });

describe('DeadlineEscalationService.sweep', () => {
  it('يرسل لصاحب المهمة عند 50% ولا يكرر عند المسح التالي', async () => {
    const { prisma, rows } = fakePrisma({ requests: [request()] });
    const svc = new DeadlineEscalationService(prisma);
    expect(await svc.sweep(at(5))).toBe(1);
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ userId: 'owner', level: 'WARN', kind: 'DEADLINE_WARN', requestId: 'r1', dedupeKey: dedupeKeyFor('REQ', 'r1', 'WARN') });
    expect(await svc.sweep(at(5.5))).toBe(0);
    expect(rows).toHaveLength(1);
  });
  it('يصعّد للمدير عند حلول الموعد، ولكل مستوى مرة واحدة', async () => {
    const { prisma, rows } = fakePrisma({ requests: [request()], managers: ['mgr'] });
    const svc = new DeadlineEscalationService(prisma);
    await svc.sweep(at(10));
    expect(rows.map((r) => `${r.userId}:${r.level}`).sort()).toEqual(['mgr:DUE', 'owner:DUE']);
    await svc.sweep(at(10.2));
    expect(rows).toHaveLength(2);
    await svc.sweep(at(11));
    expect(rows.filter((r) => r.level === 'OVERDUE')).toHaveLength(2);
  });
  it('المتأخر جدًا للمدير ومدير النظام فقط', async () => {
    const { prisma, rows } = fakePrisma({ requests: [request()], managers: ['mgr'], admins: ['admin'] });
    await new DeadlineEscalationService(prisma).sweep(at(14));
    expect(rows.map((r) => r.userId).sort()).toEqual(['admin', 'mgr']);
    expect(rows.every((r) => r.level === 'SEVERE')).toBe(true);
  });
  it('طلب بلا مسند يذهب تنبيهه للمديرين', async () => {
    const { prisma, rows } = fakePrisma({ requests: [request({ assignedStaff: null })], managers: ['mgr'] });
    await new DeadlineEscalationService(prisma).sweep(at(8));
    expect(rows.map((r) => r.userId)).toEqual(['mgr']);
    expect(rows[0].level).toBe('URGENT');
  });
  it('الإحالة تنبّه المشرف المحدد ومن أحال', async () => {
    const referral = { id: 'f1', requestId: 'r1', createdAt: start, dueAt: due, referredByUserId: 'staff', advisorUserId: 'adv', collegeId: null, request: { number: 'SR-26-0001' } };
    const { prisma, rows } = fakePrisma({ referrals: [referral] });
    await new DeadlineEscalationService(prisma).sweep(at(8));
    expect(rows.map((r) => r.userId).sort()).toEqual(['adv', 'staff']);
    expect(rows[0].dedupeKey).toBe(dedupeKeyFor('REF', 'f1', 'URGENT'));
  });
  it('يحترم الضبط المخصص من الإعدادات', async () => {
    const { prisma, rows } = fakePrisma({ requests: [request()], setting: { warnPercent: 20, urgentPercent: 60, overdueAfterDays: 2, severeAfterDays: 6 } });
    await new DeadlineEscalationService(prisma).sweep(at(2));
    expect(rows[0].level).toBe('WARN');
  });
  it('إذا فاز غيره بالقفل لا يفعل شيئًا', async () => {
    const { prisma, rows } = fakePrisma({ requests: [request()] });
    const locked = prisma.$transaction;
    prisma.$transaction = (fn: any) => locked((tx: any) => fn({ ...tx, $queryRawUnsafe: async () => [{ locked: false }] }));
    expect(await new DeadlineEscalationService(prisma).sweep(at(9))).toBe(0);
    expect(rows).toHaveLength(0);
  });
});
