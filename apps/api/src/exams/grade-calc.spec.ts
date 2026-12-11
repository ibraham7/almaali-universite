import { describe, expect, it } from 'vitest';
import { APPROVAL_STAGES, computeTotal, findScale, normalizeComponents, validateScores } from './grade-calc.js';

const comps = [{ id: 'a', nameAr: 'أعمال', maxScore: 40 }, { id: 'b', nameAr: 'نهائي', maxScore: 60 }];

describe('normalizeComponents', () => {
  it('يقبل مجموع 100 ويولّد المعرّفات', () => {
    const r = normalizeComponents([{ nameAr: 'أعمال الفصل', maxScore: 40 }, { nameAr: 'نهائي', maxScore: 60 }]);
    expect(r.error).toBeUndefined();
    expect(r.components).toHaveLength(2);
    expect(r.components[0].id).toBeTruthy();
  });
  it('يرفض مجموعاً غير 100 أو أسماء قصيرة أو فارغاً', () => {
    expect(normalizeComponents([{ nameAr: 'نهائي', maxScore: 90 }]).error).toContain('100');
    expect(normalizeComponents([{ nameAr: 'ن', maxScore: 100 }]).error).toBeTruthy();
    expect(normalizeComponents([]).error).toBeTruthy();
    expect(normalizeComponents('x').error).toBeTruthy();
  });
});

describe('validateScores', () => {
  it('يقبل ضمن الحدود ويقرّب لمنزلتين', () => {
    expect(validateScores(comps, { a: 35.5, b: 0 }).scores).toEqual({ a: 35.5, b: 0 });
  });
  it('يرفض التجاوز والسالب وأكثر من منزلتين والمكوّن الغريب', () => {
    expect(validateScores(comps, { a: 41 }).error).toBeTruthy();
    expect(validateScores(comps, { a: -1 }).error).toBeTruthy();
    expect(validateScores(comps, { a: 10.123 }).error).toBeTruthy();
    expect(validateScores(comps, { zzz: 1 }).error).toBeTruthy();
  });
  it('الفراغ يعني غير مُدخَل', () => {
    expect(validateScores(comps, { a: '', b: null }).scores).toEqual({});
  });
});

describe('computeTotal', () => {
  it('يجمع عند الاكتمال فقط', () => {
    expect(computeTotal(comps, 'NORMAL', { a: 30, b: 45.5 })).toEqual({ total: 75.5, complete: true });
    expect(computeTotal(comps, 'NORMAL', { a: 30 })).toEqual({ total: null, complete: false });
  });
  it('الحالات الخاصة بلا مجموع وتُعدّ مكتملة', () => {
    expect(computeTotal(comps, 'ABSENT', {})).toEqual({ total: null, complete: true });
  });
});

describe('findScale', () => {
  const scales = [
    { id: '1', label: 'راسب', minScore: 0, maxScore: 49.99, gradePoint: 0, passed: false },
    { id: '2', label: 'مقبول', minScore: 50, maxScore: 59.99, gradePoint: 2, passed: true },
  ];
  it('يجد المجال الوحيد', () => expect(findScale(scales, 55).scale?.label).toBe('مقبول'));
  it('يرفض عدم المطابقة والتداخل', () => {
    expect(findScale(scales, 77).error).toContain('لا تقع');
    expect(findScale([...scales, { ...scales[1], id: '3' }], 55).error).toContain('أكثر من');
  });
});

describe('APPROVAL_STAGES', () => {
  it('السلسلة متسلسلة: قسم ← عميد ← نهائي', () => {
    expect(APPROVAL_STAGES.SUBMITTED?.next).toBe('DEPT_APPROVED');
    expect(APPROVAL_STAGES.DEPT_APPROVED?.next).toBe('DEAN_APPROVED');
    expect(APPROVAL_STAGES.DEAN_APPROVED?.next).toBe('FINAL_APPROVED');
    expect(APPROVAL_STAGES.FINAL_APPROVED).toBeUndefined();
  });
});
