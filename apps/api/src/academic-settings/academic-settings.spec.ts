import { describe, expect, it } from 'vitest';
import { AcademicSettingsService } from './academic-settings.service.js';
import { ACADEMIC_SETTING_DEFS, crossCheck, defOf, validateAcademicValue } from './academic-settings.defs.js';

const row = (o: Partial<{ key: string; scope: 'UNIVERSITY' | 'COLLEGE' | 'PROGRAM'; scopeId: string; value: unknown; effectiveFrom: string; createdAt: string }>) => ({
  key: 'maxCreditsPerSemester', scope: 'UNIVERSITY' as const, scopeId: '', value: 18, effectiveFrom: new Date(`${o.effectiveFrom ?? '2026-01-01'}T00:00:00Z`),
  createdAt: new Date(o.createdAt ?? '2026-01-01T00:00:00Z'), reason: 'قرار', createdByUserId: null, id: Math.random().toString(), ...o,
  ...(o.effectiveFrom ? { effectiveFrom: new Date(`${o.effectiveFrom}T00:00:00Z`) } : {}),
});

function service(rows: ReturnType<typeof row>[]) {
  const prisma = { academicSettingValue: { findMany: async ({ where }: { where?: { key?: string; effectiveFrom?: { lte: Date } } } = {}) => rows.filter((r) => (!where?.key || r.key === where.key) && (!where?.effectiveFrom || r.effectiveFrom <= where.effectiveFrom.lte)) } };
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
