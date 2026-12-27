import { describe, expect, it } from 'vitest';
import { addDays, copyNo, daysLate, isDate, joinTerms, loanDays, loanMax, replaceTerm, splitTerms, termsOf, whyNot, type PolicyShape } from './library-rules.js';

const p: PolicyShape = { studentDays: 14, facultyDays: 60, staffDays: 30, maxLoans: 3, facultyMax: 10, staffMax: 5, maxRenewals: 1, selfRenew: true, holdDays: 3, finesOn: false, finePerDay: 0, blockFines: true };
const ok = { type: 'STUDENT' as const, studentStatus: 'CONTINUING', accountActive: true, open: 0, late: 0, unpaid: 0 };

describe('library rules', () => {
  it('dates', () => { expect(addDays('2026-12-30', 3)).toBe('2027-01-02'); expect(daysLate('2026-12-20', '2026-12-27')).toBe(7); expect(daysLate('2026-12-30', '2026-12-27')).toBe(0); expect(isDate('2026-02-30')).toBe(false); expect(isDate('2026-02-28')).toBe(true); });
  it('policy per member type', () => { expect([loanDays(p, 'STUDENT'), loanDays(p, 'FACULTY'), loanDays(p, 'STAFF')]).toEqual([14, 60, 30]); expect([loanMax(p, 'STUDENT'), loanMax(p, 'FACULTY'), loanMax(p, 'STAFF')]).toEqual([3, 10, 5]); });
  it('terms split, join, rename and merge', () => {
    expect(splitTerms(' أحمد ؛ منى; أحمد ؛')).toEqual(['أحمد', 'منى']); expect(joinTerms([])).toBeNull(); expect(termsOf('PUBLISHER', 'دار أ؛ ب')).toEqual(['دار أ؛ ب']);
    expect(replaceTerm('AUTHOR', 'احمد؛ منى', 'احمد', 'أحمد')).toBe('أحمد؛ منى'); expect(replaceTerm('AUTHOR', 'احمد؛ أحمد', 'احمد', 'أحمد')).toBe('أحمد'); expect(replaceTerm('SHELF', 'الرف 1', 'الرف 1', 'أ-1')).toBe('أ-1'); expect(replaceTerm('AUTHOR', 'أحمد علي', 'أحمد', 'x')).toBe('أحمد علي');
  });
  it('eligibility', () => {
    expect(whyNot(ok, p)).toEqual([]); expect(whyNot({ ...ok, open: 3 }, p)[0]).toContain('3'); expect(whyNot({ ...ok, type: 'FACULTY', open: 3 }, p)).toEqual([]); expect(whyNot({ ...ok, late: 1 }, p)).toHaveLength(1);
    expect(whyNot({ ...ok, studentStatus: 'DISMISSED' }, p)[0]).toContain('مفصول'); expect(whyNot({ ...ok, unpaid: 5 }, p)).toEqual([]); expect(whyNot({ ...ok, unpaid: 5 }, { ...p, finesOn: true })).toHaveLength(1); expect(whyNot({ ...ok, unpaid: 5 }, { ...p, finesOn: true, blockFines: false })).toEqual([]);
    expect(whyNot({ ...ok, block: { reason: 'إتلاف', until: '2027-01-01' } }, p)[0]).toContain('إتلاف'); expect(whyNot({ ...ok, type: 'STAFF', studentStatus: null, accountActive: false }, p)).toHaveLength(1);
  });
  it('copy number', () => expect(copyNo(42)).toBe('000042'));
});
