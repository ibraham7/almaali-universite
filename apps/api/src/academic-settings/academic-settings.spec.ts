import { describe, expect, it, vi } from 'vitest';
import { AcademicSettingsService } from './academic-settings.service.js';
import { ACADEMIC_SETTING_DEFS, crossCheck, defOf, validateAcademicValue } from './academic-settings.defs.js';

const row = (o: Partial<{ key: string; scope: 'UNIVERSITY' | 'COLLEGE_TYPE' | 'COLLEGE' | 'PROGRAM'; scopeId: string; term: 'ALL' | 'FIRST' | 'SECOND' | 'SUMMER'; value: unknown; effectiveFrom: string; createdAt: string }>) => ({
  key: 'maxCreditsPerSemester', scope: 'UNIVERSITY' as const, scopeId: '', term: 'ALL' as 'ALL' | 'FIRST' | 'SECOND' | 'SUMMER', value: 18, effectiveFrom: new Date(`${o.effectiveFrom ?? '2026-01-01'}T00:00:00Z`),
  createdAt: new Date(o.createdAt ?? '2026-01-01T00:00:00Z'), reason: 'قرار', createdByUserId: null, id: Math.random().toString(), ...o,
  ...(o.effectiveFrom ? { effectiveFrom: new Date(`${o.effectiveFrom}T00:00:00Z`) } : {}),
});

function service(rows: ReturnType<typeof row>[], collegeTypes: Record<string, 'THEORETICAL' | 'APPLIED' | null> = {}) {
  const prisma = { college: { findUnique: async ({ where }: { where: { id: string } }) => ({ type: collegeTypes[where.id] ?? null }) }, academicSettingProposal: { groupBy: async () => [] }, academicSettingValue: { findMany: async ({ where }: { where?: { key?: string; effectiveFrom?: { lte: Date } } } = {}) => rows.filter((r) => (!where?.key || r.key === where.key) && (!where?.effectiveFrom || r.effectiveFrom <= where.effectiveFrom.lte)) } };
  return new AcademicSettingsService(prisma as never);
}

describe('academic settings', () => {
  it('returns null while nothing has been set', async () => {
    expect(await service([]).resolve('maxCreditsPerSemester')).toBeNull();
  });

  it('prefers the most specific scope, then the latest effective date', async () => {
    const s = service([
      row({ value: 18, effectiveFrom: '2026-01-01' }),
      row({ value: 20, effectiveFrom: '2026-06-01' }),
      row({ value: 15, scope: 'COLLEGE', scopeId: 'c1', effectiveFrom: '2026-01-01' }),
      row({ value: 12, scope: 'PROGRAM', scopeId: 'p1', effectiveFrom: '2026-01-01' }),
    ]);
    const at = new Date('2026-07-01T00:00:00Z');
    expect(await s.resolve('maxCreditsPerSemester', { date: at })).toBe(20);
    expect(await s.resolve('maxCreditsPerSemester', { date: at, collegeId: 'c1' })).toBe(15);
    expect(await s.resolve('maxCreditsPerSemester', { date: at, collegeId: 'c1', programId: 'p1' })).toBe(12);
    expect(await s.resolve('maxCreditsPerSemester', { date: at, collegeId: 'other' })).toBe(20);
  });

  it('a specific term beats all-terms within the same scope, and is ignored for settings that do not vary by term', async () => {
    const s = service([
      row({ value: 18 }),
      row({ value: 9, term: 'SUMMER' }),
      row({ key: 'passPercent', value: 50 }),
      row({ key: 'passPercent', value: 60, term: 'SUMMER' }),
    ]);
    const at = new Date('2026-07-01T00:00:00Z');
    expect(await s.resolve('maxCreditsPerSemester', { date: at })).toBe(18);
    expect(await s.resolve('maxCreditsPerSemester', { date: at, term: 'FIRST' })).toBe(18);
    expect(await s.resolve('maxCreditsPerSemester', { date: at, term: 'SUMMER' })).toBe(9);
    expect(await s.resolve('passPercent', { date: at, term: 'SUMMER' })).toBe(50);
  });

  it('applies college-type values (theoretical/applied) between university and a specific college', async () => {
    const s = service([
      row({ key: 'passPercent', value: 40 }),
      row({ key: 'passPercent', value: 50, scope: 'COLLEGE_TYPE', scopeId: 'THEORETICAL' }),
      row({ key: 'passPercent', value: 60, scope: 'COLLEGE_TYPE', scopeId: 'APPLIED' }),
      row({ key: 'passPercent', value: 65, scope: 'COLLEGE', scopeId: 'cMed' }),
    ], { cTheory: 'THEORETICAL', cApplied: 'APPLIED', cMed: 'APPLIED', cNone: null });
    const at = new Date('2026-07-01T00:00:00Z');
    expect(await s.resolve('passPercent', { date: at, collegeId: 'cTheory' })).toBe(50);
    expect(await s.resolve('passPercent', { date: at, collegeId: 'cApplied' })).toBe(60);
    expect(await s.resolve('passPercent', { date: at, collegeId: 'cMed' })).toBe(65);
    expect(await s.resolve('passPercent', { date: at, collegeId: 'cNone' })).toBe(40);
    expect(await s.resolve('passPercent', { date: at })).toBe(40);
    expect(await s.resolve('passPercent', { date: at, collegeType: 'APPLIED' })).toBe(60);
  });

  it('only the load settings vary by term', () => {
    expect(defOf('maxCreditsPerSemester')!.termAware).toBe(true);
    expect(defOf('withdrawalLastWeek')!.termAware).toBe(true);
    expect(defOf('addDropDays')!.termAware).toBe(true);
    expect(defOf('passPercent')!.termAware).toBeUndefined();
    expect(defOf('maxCreditsPerSemester')!.terms).toEqual(['FIRST', 'SECOND']);
    expect(defOf('maxCreditsSummer')!.termAware).toBeUndefined();
  });

  it('flags load and graduation conflicts', () => {
    expect(crossCheck({ maxCreditsSummer: 12, maxCreditsSummerGraduating: 9 })).not.toBeNull();
    expect(crossCheck({ maxCreditsSummer: 9, maxCreditsSummerGraduating: 12 })).toBeNull();
    expect(defOf('honorsMaxAverage')).toBeUndefined();
    expect(crossCheck({ minGraduationCreditHours: 140, maxGraduationCreditHours: 132 })).not.toBeNull();
    expect(crossCheck({ minGraduationCreditHours: 132, maxGraduationCreditHours: 140 })).toBeNull();
  });

  it('keeps the old value until a future version takes effect', async () => {
    const s = service([row({ value: 18, effectiveFrom: '2026-01-01' }), row({ value: 21, effectiveFrom: '2027-01-01' })]);
    expect(await s.resolve('maxCreditsPerSemester', { date: new Date('2026-12-31T00:00:00Z') })).toBe(18);
    expect(await s.resolve('maxCreditsPerSemester', { date: new Date('2027-01-01T00:00:00Z') })).toBe(21);
  });

  it('validates types and ranges', () => {
    expect(validateAcademicValue(defOf('passPercent')!, 50)).toBeNull();
    expect(validateAcademicValue(defOf('passPercent')!, 120)).not.toBeNull();
    expect(validateAcademicValue(defOf('maxCreditsPerSemester')!, 18.5)).not.toBeNull();
    expect(validateAcademicValue(defOf('allowRetakeOfPassed')!, 'yes')).not.toBeNull();
    expect(validateAcademicValue(defOf('allowRetakeOfPassed')!, true)).toBeNull();
  });

  it('flags logical conflicts and has unique keys', () => {
    expect(crossCheck({ minCreditsPerSemester: 20, maxCreditsPerSemester: 12 })).not.toBeNull();
    expect(crossCheck({ minCreditsPerSemester: 12, maxCreditsPerSemester: 18 })).toBeNull();
    expect(new Set(ACADEMIC_SETTING_DEFS.map((d) => d.key)).size).toBe(ACADEMIC_SETTING_DEFS.length);
  });
});

// ----- دورة الاعتماد -----
function approvalHarness(opts: { approverRole?: string; proposal?: Partial<Record<string, unknown>> } = {}) {
  const future = new Date(Date.now() + 5 * 86400000).toISOString().slice(0, 10);
  const proposal = { id: 'p1', key: 'maxCreditsPerSemester', scope: 'UNIVERSITY', scopeId: '', term: 'FIRST', value: 18, effectiveFrom: new Date(`${future}T00:00:00Z`), reason: 'قرار المجلس', status: 'PENDING', proposedByUserId: 'proposer', ...opts.proposal };
  const created: unknown[] = [];
  const tx = {
    academicSettingProposal: { updateMany: vi.fn(async () => ({ count: 1 })), update: vi.fn(async () => ({})) },
    academicSettingValue: { create: vi.fn(async ({ data }: { data: unknown }) => { created.push(data); return { id: 'v1' }; }) },
    auditLog: { create: vi.fn(async () => ({})) },
    affairsNotification: { createMany: vi.fn(async () => ({ count: 1 })) },
  };
  const prisma = {
    affairsNotification: { createMany: vi.fn(async () => ({ count: 1 })) },
    academicSettingProposal: { findUnique: vi.fn(async () => proposal), updateMany: vi.fn(async () => ({ count: 1 })), update: vi.fn(async () => ({})) },
    user: { findFirst: vi.fn(async () => ({ id: 'target', role: { code: 'SYSTEM_ADMIN' } })) },
    academicApprovalRule: { findUnique: vi.fn(async () => (opts.approverRole ? { approverRole: opts.approverRole } : null)) },
    academicSettingValue: { findMany: vi.fn(async () => []), findFirst: vi.fn(async () => null) },
    auditLog: { create: vi.fn(async () => ({})) },
    roleAssignment: { findMany: vi.fn(async () => []) },
    delegation: { findMany: vi.fn(async () => []) },
    $transaction: vi.fn(async (fn: ((t: typeof tx) => unknown) | Promise<unknown>[]) => (Array.isArray(fn) ? Promise.all(fn) : fn(tx))),
  };
  return { svc: new AcademicSettingsService(prisma as never), prisma, tx, created, future };
}

describe('settings approval workflow', () => {
  it('default approver is the system admin; another role cannot decide', async () => {
    const { svc } = approvalHarness();
    await expect(svc.decide('p1', { id: 'u2', role: 'REGISTRAR' }, true)).rejects.toThrow('جهة أخرى');
  });

  it('approver role follows the per-group rule', async () => {
    const { svc, created } = approvalHarness({ approverRole: 'ACADEMIC_AFFAIRS' });
    await expect(svc.decide('p1', { id: 'u2', role: 'SYSTEM_ADMIN' }, true)).rejects.toThrow('جهة أخرى');
    await expect(svc.decide('p1', { id: 'u2', role: 'ACADEMIC_AFFAIRS' }, true)).resolves.toMatchObject({ status: 'APPROVED', valueId: 'v1' });
    expect(created).toHaveLength(1);
  });

  it('a non-admin approver cannot approve their own proposal, an admin can (flagged in the audit)', async () => {
    const reg = approvalHarness({ approverRole: 'ACADEMIC_AFFAIRS' });
    await expect(reg.svc.decide('p1', { id: 'proposer', role: 'ACADEMIC_AFFAIRS' }, true)).rejects.toThrow('بنفسك');
    const admin = approvalHarness();
    await expect(admin.svc.decide('p1', { id: 'proposer', role: 'SYSTEM_ADMIN' }, true)).resolves.toMatchObject({ status: 'APPROVED' });
    const audit = admin.tx.auditLog.create.mock.calls[0][0] as { data: { details: string } };
    expect(JSON.parse(audit.data.details).selfApproved).toBe(true);
  });

  it('approval creates the effective version only then; rejection needs a reason and creates none', async () => {
    const ok = approvalHarness();
    await ok.svc.decide('p1', { id: 'admin', role: 'SYSTEM_ADMIN' }, true);
    expect(ok.tx.academicSettingValue.create).toHaveBeenCalledOnce();
    const no = approvalHarness();
    await expect(no.svc.decide('p1', { id: 'admin', role: 'SYSTEM_ADMIN' }, false, '')).rejects.toThrow('سبب الرفض');
    await expect(no.svc.decide('p1', { id: 'admin', role: 'SYSTEM_ADMIN' }, false, 'غير مناسب')).resolves.toMatchObject({ status: 'REJECTED' });
    expect(no.tx.academicSettingValue.create).not.toHaveBeenCalled();
    // صاحب الاقتراح يُبلَّغ بالاعتماد (داخل المعاملة) وبالرفض
    expect(ok.tx.affairsNotification.createMany.mock.calls[0][0].data).toEqual([expect.objectContaining({ userId: 'proposer', kind: 'DECISION_APPROVED', link: '/academic-decisions' })]);
    expect(no.prisma.affairsNotification.createMany.mock.calls[0][0].data).toEqual([expect.objectContaining({ userId: 'proposer', kind: 'DECISION_REJECTED' })]);
  });

  it('cannot decide twice, and an expired effective date blocks approval', async () => {
    const done = approvalHarness({ proposal: { status: 'APPROVED' } });
    await expect(done.svc.decide('p1', { id: 'admin', role: 'SYSTEM_ADMIN' }, true)).rejects.toThrow('مسبقاً');
    const old = approvalHarness({ proposal: { effectiveFrom: new Date('2020-01-01T00:00:00Z') } });
    await expect(old.svc.decide('p1', { id: 'admin', role: 'SYSTEM_ADMIN' }, true)).rejects.toThrow('أثر رجعي');
  });

  it('only admin/academic-affairs can be approvers', async () => {
    const { svc } = approvalHarness();
    await expect(svc.setRule('grades', 'STUDENT', 'u')).rejects.toThrow('غير مسموحة');
    await expect(svc.setRule('nope', 'ACADEMIC_AFFAIRS', 'u')).rejects.toThrow('غير معروفة');
    await expect(svc.setRule('grades', 'REGISTRAR', 'u')).rejects.toThrow('غير مسموحة');
  });
});

describe('referral of decisions', () => {
  const academic = { id: 'aa', role: 'ACADEMIC_AFFAIRS' };

  it('the academic-affairs role cannot decide a group assigned to the admin, but can refer it with a reason', async () => {
    const { svc, prisma } = approvalHarness();
    await expect(svc.decide('p1', academic, true)).rejects.toThrow('إحالته');
    await expect(svc.refer('p1', academic, { note: '' })).rejects.toThrow('سبب الإحالة');
    await expect(svc.refer('p1', academic, { note: 'يحتاج قرار مجلس الجامعة' })).resolves.toMatchObject({ status: 'REFERRED', toRole: 'SYSTEM_ADMIN' });
    expect(prisma.academicSettingProposal.update).toHaveBeenCalledOnce();
  });

  it('can refer to a specific user with an approver role', async () => {
    const { svc } = approvalHarness();
    await expect(svc.refer('p1', academic, { toUserId: 'target', note: 'للعرض على المسؤول' })).resolves.toMatchObject({ toUserId: 'target', toRole: 'SYSTEM_ADMIN' });
  });

  it('a role that already owns the approval has nothing to refer, and non-proposers cannot refer', async () => {
    const owner = approvalHarness({ approverRole: 'ACADEMIC_AFFAIRS' });
    await expect(owner.svc.refer('p1', academic, { note: 'سبب' })).rejects.toThrow('لا حاجة');
    await expect(owner.svc.refer('p1', { id: 'r', role: 'REGISTRAR' }, { note: 'سبب' })).rejects.toThrow('صلاحية');
  });

  it('a referred role can approve even when the group is assigned to someone else', async () => {
    const { svc, created } = approvalHarness({ proposal: { referredToRole: 'ACADEMIC_AFFAIRS', referredAt: new Date() } });
    await expect(svc.decide('p1', academic, true)).resolves.toMatchObject({ status: 'APPROVED' });
    expect(created).toHaveLength(1);
  });

  it('lists active approver users as referral targets, excluding the caller', async () => {
    const h = approvalHarness();
    (h.prisma as unknown as { user: { findMany: unknown } }).user.findMany = vi.fn(async () => [
      { id: 'aa', displayName: 'أنا', username: 'aa', email: 'a', role: { code: 'ACADEMIC_AFFAIRS' } },
      { id: 'adm', displayName: 'المدير', username: 'adm', email: 'b', role: { code: 'SYSTEM_ADMIN' } },
    ]);
    await expect(h.svc.referralTargets(academic)).resolves.toEqual([{ id: 'adm', name: 'المدير', role: 'SYSTEM_ADMIN' }]);
  });

  it('a referral to a specific user is honoured for that user only', async () => {
    const h = approvalHarness({ proposal: { referredToRole: 'ACADEMIC_AFFAIRS', referredToUserId: 'someone-else', referredAt: new Date() } });
    await expect(h.svc.decide('p1', academic, true)).rejects.toThrow('جهة أخرى');
  });

  it('the registrar can never decide or refer settings', async () => {
    const h = approvalHarness({ proposal: { referredToRole: 'REGISTRAR', referredAt: new Date() } });
    await expect(h.svc.decide('p1', { id: 'r', role: 'REGISTRAR' }, true)).rejects.toThrow('جهة أخرى');
  });
});
