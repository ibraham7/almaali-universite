import { describe, expect, it } from 'vitest';
import { evaluateEligibility } from './eligibility.service.js';

describe('evaluateEligibility', () => {
  const base = { absencePercent: null, override: null, financialHold: false } as const;
  it('يسمح عند غياب الحدّ أو غياب البيانات', () => {
    expect(evaluateEligibility(base, 25).allowed).toBe(true);
    expect(evaluateEligibility({ ...base, absencePercent: 30 }, null).allowed).toBe(true);
  });
  it('يحرم عند تجاوز الحدّ فقط (المساواة مسموحة)', () => {
    expect(evaluateEligibility({ ...base, absencePercent: 25 }, 25).allowed).toBe(true);
    expect(evaluateEligibility({ ...base, absencePercent: 25.5 }, 25).allowed).toBe(false);
  });
  it('الإذن يلغي حرمان الغياب لكن لا يلغي المنع المالي', () => {
    expect(evaluateEligibility({ absencePercent: 40, override: 'ALLOW', financialHold: false }, 25).allowed).toBe(true);
    expect(evaluateEligibility({ absencePercent: 40, override: 'ALLOW', financialHold: true }, 25).allowed).toBe(false);
  });
  it('المنع الإداري يمنع ويذكر السبب', () => {
    const r = evaluateEligibility({ ...base, override: 'DENY' }, null);
    expect(r.allowed).toBe(false); expect(r.reasons).toEqual(['منع بقرار إداري']);
  });
});
