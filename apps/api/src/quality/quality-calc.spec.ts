import { describe, expect, it } from 'vitest';
import { achievement, isLate, missing, onTime, reminderStage, reminderText, scoreOf } from './quality-calc.js';

describe('quality calculations', () => {
  it('weights the score and leaves out what does not apply', () => {
    expect(scoreOf([{ weight: 3, rating: 'MET' }, { weight: 1, rating: 'NOT_MET' }, { weight: 5, rating: 'NA' }])).toBe(75);
    expect(scoreOf([{ weight: 1, rating: 'PARTIAL' }])).toBe(50);
    expect(scoreOf([{ weight: 1, rating: 'NA' }, { weight: 1, rating: null }])).toBeNull();
  });
  it('reminds before the deadline and after it, once per stage', () => {
    const at = (today: string) => reminderStage('2027-03-20', today);
    expect(['2027-03-10', '2027-03-13', '2027-03-16', '2027-03-17', '2027-03-18', '2027-03-19', '2027-03-20'].map(at)).toEqual([null, 7, 7, 3, 3, 1, 0]);
    expect(['2027-03-21', '2027-03-22', '2027-03-23', '2027-03-26', '2027-03-27', '2027-04-02', '2027-04-03'].map(at)).toEqual([-1, -1, -3, -3, -7, -7, -14]);
    expect(reminderText(0)).toBe('الموعد اليوم'); expect(reminderText(-12)).toBe('متأخر 12 يوماً');
  });
  it('measures indicators in both directions', () => {
    expect(achievement({ direction: 'UP', baseline: null, target: 80 }, 60)).toBe(75);
    expect(achievement({ direction: 'UP', baseline: 40, target: 80 }, 60)).toBe(50);
    expect(achievement({ direction: 'DOWN', baseline: 20, target: 10 }, 15)).toBe(50);
    expect(achievement({ direction: 'DOWN', baseline: null, target: 5 }, 10)).toBe(50);
    expect(achievement({ direction: 'DOWN', baseline: null, target: 5 }, 4)).toBe(100);
    expect(achievement({ direction: 'UP', baseline: 40, target: 80 }, 30)).toBe(0);
    expect(achievement({ direction: 'UP', baseline: null, target: 80 }, null)).toBeNull();
  });
  it('judges lateness and commitment by the first submission', () => {
    expect(isLate({ status: 'OPEN', dueOn: '2027-01-01' }, '2027-01-02')).toBe(true);
    expect(isLate({ status: 'SUBMITTED', dueOn: '2027-01-01' }, '2027-01-02')).toBe(false);
    expect(onTime({ dueOn: '2027-01-05', firstOnTime: true }, '2027-02-01')).toBe(true);
    expect(onTime({ dueOn: '2027-01-05', firstOnTime: null }, '2027-01-05')).toBeNull();
    expect(onTime({ dueOn: '2027-01-05', firstOnTime: null }, '2027-01-06')).toBe(false);
  });
  it('lists what an answer still needs', () => {
    expect(missing({ evidenceRequired: true }, { text: 'شرح', selfRating: 'MET', docs: 0 })).toBe('أرفق دليلاً');
    expect(missing({ evidenceRequired: true }, { text: 'لا يوجد بعد', selfRating: 'NOT_MET', docs: 0 })).toBeNull();
    expect(missing({ evidenceRequired: false }, undefined)).toBe('حدّد التقدير الذاتي');
    expect(missing({ evidenceRequired: false }, { text: null, selfRating: 'NA', docs: 0 })).toBe('اذكر سبب عدم الانطباق');
    expect(missing({ evidenceRequired: true }, { text: null, selfRating: 'MET', docs: 1 })).toBeNull();
  });
});
