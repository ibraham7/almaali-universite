import { describe, expect, it } from 'vitest';
import { checkAnswers, summarizeQuestions, type Q } from './survey-calc.js';

const qs: Q[] = [{ id: 'r', type: 'RATING', text: 'ر', options: [], required: true }, { id: 'c', type: 'CHOICE', text: 'خ', options: ['أ', 'ب'], required: false }, { id: 't', type: 'TEXT', text: 'ن', options: [], required: false }];
describe('surveys', () => {
  it('validates', () => {
    expect(checkAnswers(qs, {})).toEqual({ error: 'أجب عن السؤال 1.' }); expect(checkAnswers(qs, { r: 6 })).toHaveProperty('error'); expect(checkAnswers(qs, { r: 3, c: 'ج' })).toHaveProperty('error');
    expect(checkAnswers(qs, { r: 4, t: ' x ' })).toEqual({ answers: [{ questionId: 'r', score: 4, value: null }, { questionId: 't', score: null, value: 'x' }] });
  });
  it('hides below the minimum, averages above it', () => {
    const a = [5, 4, 3, 5, 5].map((score) => ({ questionId: 'r', score, value: null }));
    expect(summarizeQuestions(qs, a.slice(0, 4), 4)).toBeNull(); expect(summarizeQuestions(qs, a, 5)![0]).toMatchObject({ average: 4.4, count: 5 });
  });
});
