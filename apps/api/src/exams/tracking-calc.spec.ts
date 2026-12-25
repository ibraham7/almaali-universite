import { describe, expect, it } from 'vitest';
import { rateOf, ratesBy, stepState, trackState, type StepDates } from './tracking-calc.js';

const TODAY = '2027-01-15';
const s = (dueDate: string | null, doneDate: string | null = null, skipped = false): StepDates => ({ kind: 'KEY_1', dueDate, doneDate, skipped });
const st = (...x: StepDates[]) => x.map((v) => stepState(v, TODAY));

describe('سجل متابعة العمليات الامتحانية', () => {
  it('يحسب التأخير للمنجز المتأخر وغير المنجز، ويوم الموعد نفسه ليس تأخيراً', () => {
    expect(st(s('2027-01-10', '2027-01-10'), s('2027-01-10', '2027-01-13'), s('2027-01-10'), s('2027-01-15'), s('2027-01-20'), s(null), s('2027-01-01', null, true))).toEqual([
      { state: 'DONE', lateDays: 0 }, { state: 'DONE_LATE', lateDays: 3 }, { state: 'LATE', lateDays: 5 }, { state: 'WAITING', lateDays: 0 }, { state: 'WAITING', lateDays: 0 }, { state: 'NO_DATE', lateDays: 0 }, { state: 'SKIPPED', lateDays: 0 }]);
    expect(stepState(s('2027-02-27'), '2027-03-01').lateDays).toBe(2);
  });
  it('حالة المادة من مراحلها', () => {
    const done = s('2027-01-10', '2027-01-09'), late = s('2027-01-10', '2027-01-12'), over = s('2027-01-11'), wait = s('2027-02-01');
    expect(trackState(st(done, over, wait))).toEqual({ state: 'LATE', lateDays: 4 }); expect(trackState(st(done, late))).toEqual({ state: 'DONE_LATE', lateDays: 2 }); expect(trackState(st(done, s(null, null, true))).state).toBe('DONE');
    expect(trackState(st(done, wait)).state).toBe('FOLLOW'); expect(trackState(st(wait, s(null))).state).toBe('WAITING'); expect(trackState(st(s(null))).state).toBe('NO_DATE'); expect(trackState([]).state).toBe('NO_DATE');
  });
  it('نسبة الالتزام لا تعد ما لم يحن موعده، ومتوسط التأخير للمتأخر فقط', () => {
    const ops = st(s('2027-01-10', '2027-01-10'), s('2027-01-10', '2027-01-13'), s('2027-01-10'), s('2027-02-10'), s(null), s(null, null, true));
    expect(rateOf('الكل', ops)).toEqual({ label: 'الكل', total: 5, onTime: 1, doneLate: 1, overdue: 1, waiting: 2, rate: 33, avgLate: 4 });
    expect(rateOf('فاضي', st(s('2027-02-10')))).toMatchObject({ rate: null, avgLate: null });
    expect(ratesBy([{ group: 'أ', ...ops[0] }, { group: 'ب', ...ops[2] }, { group: 'ج', ...ops[3] }]).map((r) => r.label)).toEqual(['ب', 'أ', 'ج']);
  });
});
