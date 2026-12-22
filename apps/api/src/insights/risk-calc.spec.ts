import { describe, expect, it } from 'vitest';
import { risksOf, type RiskInput } from './risk-calc.js';

const base: RiskInput = { absences: [], absenceFrom: 15, deprivation: null, standing: 'NONE', cumGpa: null, streak: 0, failedLast: 0, registered: true, openedThisTerm: true };
describe('risksOf', () => {
  it('no reasons → empty', () => expect(risksOf(base)).toEqual([]));
  it('absence needs enough lectures and the threshold', () => {
    expect(risksOf({ ...base, absences: [{ course: 'أ', held: 2, percent: 100 }] })).toEqual([]);
    expect(risksOf({ ...base, absences: [{ course: 'أ', held: 5, percent: 14.99 }] })).toEqual([]);
    expect(risksOf({ ...base, absences: [{ course: 'أ', held: 5, percent: 20 }] })[0]).toMatchObject({ kind: 'ABSENCE', high: false });
    expect(risksOf({ ...base, deprivation: 20, absences: [{ course: 'أ', held: 5, percent: 20 }] })[0].high).toBe(true);
  });
  it('standing, failures, registration', () => {
    expect(risksOf({ ...base, standing: 'REVIEW', streak: 3, cumGpa: 1.2 })[0].high).toBe(true);
    expect(risksOf({ ...base, standing: 'UNDEFINED', cumGpa: 1.2 })).toEqual([]);
    expect(risksOf({ ...base, failedLast: 1 })).toEqual([]); expect(risksOf({ ...base, failedLast: 2 })).toHaveLength(1);
    expect(risksOf({ ...base, registered: false })).toHaveLength(1); expect(risksOf({ ...base, registered: false, openedThisTerm: false })).toEqual([]);
  });
});
