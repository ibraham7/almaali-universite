import { describe, expect, it } from 'vitest';
import { checkDistribution } from './plan-distribution.js';

const limits = { universityMaxPercent: 15, collegeMinPercent: 20, collegeMaxPercent: 30 };

describe('plan credit distribution', () => {
  it('passes a plan within the limits and derives the major share', () => {
    const r = checkDistribution({ UNIVERSITY: 15, COLLEGE: 25, PROGRAM: 60, UNSPECIFIED: 0 }, limits);
    expect(r.warnings).toEqual([]);
    expect(r.percent.PROGRAM).toBe(60);
    expect(r.majorRange).toEqual({ min: 55, max: 80 });
  });

  it('warns when university requirements exceed the maximum', () => {
    const r = checkDistribution({ UNIVERSITY: 30, COLLEGE: 25, PROGRAM: 45, UNSPECIFIED: 0 }, limits);
    expect(r.warnings.some((w) => w.includes('متطلبات الجامعة'))).toBe(true);
  });

  it('warns when college requirements are below the minimum or above the maximum', () => {
    expect(checkDistribution({ UNIVERSITY: 10, COLLEGE: 10, PROGRAM: 80, UNSPECIFIED: 0 }, limits).warnings.some((w) => w.includes('أقل من الحد الأدنى'))).toBe(true);
    expect(checkDistribution({ UNIVERSITY: 10, COLLEGE: 40, PROGRAM: 50, UNSPECIFIED: 0 }, limits).warnings.some((w) => w.includes('تتجاوز الحد الأعلى'))).toBe(true);
  });

  it('does not warn when no limit is configured, and ignores empty plans', () => {
    const none = { universityMaxPercent: null, collegeMinPercent: null, collegeMaxPercent: null };
    const r = checkDistribution({ UNIVERSITY: 90, COLLEGE: 5, PROGRAM: 5, UNSPECIFIED: 0 }, none);
    expect(r.warnings).toEqual([]);
    expect(r.configured).toBe(false);
    expect(checkDistribution({ UNIVERSITY: 0, COLLEGE: 0, PROGRAM: 0, UNSPECIFIED: 0 }, limits).warnings).toEqual([]);
  });

  it('flags credits that have no requirement type', () => {
    const r = checkDistribution({ UNIVERSITY: 10, COLLEGE: 25, PROGRAM: 55, UNSPECIFIED: 10 }, limits);
    expect(r.warnings.some((w) => w.includes('بلا نوع متطلب'))).toBe(true);
  });
});
