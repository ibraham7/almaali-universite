import { describe, expect, it } from 'vitest';
import { checkPlan } from './plan-checks.js';
import { parseQuotas, quotaRows, quotaTotal, type QuotaInput } from './plan-quotas.js';

const quota = (category: QuotaInput['category'], requirement: QuotaInput['requirement'], requiredCredits: number): QuotaInput => ({ category, requirement, requiredCredits });
const quotas = [quota('UNIVERSITY', 'MANDATORY', 3), quota('UNIVERSITY', 'ELECTIVE', 3), quota('PROGRAM', 'MANDATORY', 6)];
const levels = [{ nameAr: 'م1', levelNumber: 1, semesters: [{ id: 's1', nameAr: 'ف1', semesterNumber: 1 }] }];
const course = (id: string, category: string | null, requirement: string, credits = 3) => ({ courseId: id, nameAr: id, credits, requirement, category, semesterId: 's1', prerequisites: [] });
const full = [course('a', 'UNIVERSITY', 'MANDATORY'), course('b', 'UNIVERSITY', 'ELECTIVE'), course('c', 'UNIVERSITY', 'ELECTIVE'), course('d', 'PROGRAM', 'MANDATORY', 6)];
const check = (courses: typeof full, over: { quotas?: QuotaInput[]; graduationCredits?: number | null } = {}) => checkPlan({ graduationCredits: 12, levels, quotas, courses, ...over }).blocking;

describe('plan requirement hours', () => {
  it('passes when mandatory hours match and electives offer at least the required hours', () => {
    expect(check(full)).toEqual([]);
    expect(quotaRows(quotas, full).find((row) => row.category === 'UNIVERSITY' && row.requirement === 'ELECTIVE')).toEqual({ category: 'UNIVERSITY', requirement: 'ELECTIVE', required: 3, offered: 6, courses: 2 });
    expect(quotaRows(quotas, full)).toHaveLength(6);
  });

  it('blocks too few hours, extra mandatory hours, a missing type and a wrong total', () => {
    expect(check(full.map((row) => (row.courseId === 'd' ? { ...row, credits: 3 } : row))).join()).toContain('متطلبات التخصص الإجبارية: ساعات المقررات 3 وأقل من المطلوب 6');
    expect(check([...full, course('e', 'COLLEGE', 'MANDATORY')]).join()).toContain('متطلبات الكلية الإجبارية: ساعات المقررات 3 وأكثر من المطلوب 0');
    expect(check([...full, course('e', null, 'ELECTIVE')]).join()).toContain('بلا نوع متطلب');
    expect(check(full, { graduationCredits: 10 }).join()).toContain('(12) لا يساوي ساعات التخرج (10)');
  });

  it('changes nothing for a plan without requirement hours', () => {
    expect(check(full, { quotas: [] })).toEqual([]);
    expect(check(full, { quotas: quotas.map((row) => ({ ...row, requiredCredits: 0 })) })).toEqual([]);
  });

  it('validates the input', () => {
    expect(parseQuotas(undefined)).toBeUndefined();
    expect(quotaTotal(parseQuotas(quotas)!)).toBe(12);
    for (const bad of ['x', [null], [quota('UNIVERSITY', 'MANDATORY', -1)], [quota('UNIVERSITY', 'MANDATORY', 1.5)], [quotas[0], quotas[0]], [{ ...quotas[0], category: 'OTHER' }]]) expect(() => parseQuotas(bad)).toThrow();
  });
});
