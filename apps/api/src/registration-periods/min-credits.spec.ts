import { describe, expect, it } from 'vitest';
import type { PrismaService } from '../prisma/prisma.service.js';
import { cleanReason, minCreditsFor, minCreditsSetting } from './min-credits.js';

const row = (value: number, term: string, scope = 'UNIVERSITY', scopeId = '') => ({ key: 'minCreditsPerSemester', value, term, scope, scopeId, effectiveFrom: new Date('2026-01-01'), createdAt: new Date('2026-01-01') });
const db = (semesterNumber: number, rows: unknown[]) => ({
  semester: { findUnique: async () => ({ semesterNumber, academicYear: { studyPlan: { program: { id: 'p1', collegeId: 'c1', department: null } } } }) },
  academicSettingValue: { findMany: async () => rows },
}) as unknown as PrismaService;

describe('min credits of a semester', () => {
  const rows = [row(12, 'FIRST'), row(18, 'SECOND')];

  it('reads the academic setting of the term and ignores the period value', async () => {
    expect(await minCreditsFor(db(1, rows), 's', 3)).toBe(12);
    expect(await minCreditsFor(db(2, rows), 's', 3)).toBe(18);
  });

  it('prefers the college value over the university value', async () => {
    expect(await minCreditsFor(db(1, [...rows, row(9, 'FIRST', 'COLLEGE', 'c1')]), 's', 3)).toBe(9);
  });

  it('falls back to the registration period when no setting exists, and never applies the setting to summer', async () => {
    expect(await minCreditsFor(db(1, []), 's', 3)).toBe(3);
    expect(await minCreditsFor(db(1, []), 's', null)).toBe(0);
    expect(await minCreditsSetting(db(3, [row(12, 'ALL')]), 's')).toBeNull();
  });

  it('accepts only a meaningful reason', () => {
    expect(cleanReason('  ')).toBeNull();
    expect(cleanReason(undefined)).toBeNull();
    expect(cleanReason('  متوقع تخرجي ')).toBe('متوقع تخرجي');
  });
});
