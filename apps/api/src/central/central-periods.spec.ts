import { describe, expect, it } from 'vitest';
import { addDays, bounds, buckets, dayOf, dayVitals, isDay, previous, series, stats, type FactLike } from './central-calc.js';
import { SOURCES } from './central-facts.js';

const now = new Date('2026-12-26T12:00:00Z');
const fact = (x: Partial<FactLike> & { createdAt: Date }): FactLike => ({ done: false, cancelled: false, tracked: true, closedAt: null, dueAt: null, ...x });

describe('فترات اللوحة المركزية', () => {
  it('يقبل التاريخ الصحيح فقط', () => {
    expect(isDay('2026-12-26')).toBe(true); expect(isDay('2026-02-30')).toBe(false); expect(isDay('26/12/2026')).toBe(false); expect(isDay(undefined)).toBe(false);
  });
  it('اليوم يبدأ وينتهي بتوقيت دمشق', () => {
    const b = bounds({ from: '2026-12-01', to: '2026-12-01' });
    expect(b.from!.toISOString()).toBe('2026-11-30T21:00:00.000Z'); expect(b.to.toISOString()).toBe('2026-12-01T21:00:00.000Z');
    expect(dayOf(new Date('2026-11-30T22:00:00Z'))).toBe('2026-12-01');
  });
  it('الفترة السابقة بنفس الطول وملاصقة', () => {
    expect(previous({ from: '2026-12-01', to: '2026-12-10' })).toEqual({ from: '2026-11-21', to: '2026-11-30' });
    expect(previous({ from: null, to: '2026-12-10' })).toBeNull();
  });
  it('دقة المنحنى حسب طول الفترة', () => {
    expect(buckets({ from: '2026-12-01', to: '2026-12-07' })).toMatchObject({ unit: 'day', starts: { length: 7 } });
    expect(buckets({ from: '2026-10-01', to: '2026-12-26' }).unit).toBe('week');
    expect(buckets({ from: '2026-01-15', to: '2026-12-26' })).toMatchObject({ unit: 'month', starts: { length: 12, 0: '2026-01-01' } });
    expect(addDays('2026-02-28', 1)).toBe('2026-03-01');
  });
});

describe('مؤشرات المعاملات', () => {
  const day = (n: number) => new Date(+now - n * 86_400_000);
  const facts = [
    fact({ createdAt: day(10), done: true, closedAt: day(8), dueAt: day(5) }), fact({ createdAt: day(10), done: true, closedAt: day(2), dueAt: day(5) }),
    fact({ createdAt: day(9), dueAt: day(1) }), fact({ createdAt: day(9) }), fact({ createdAt: day(9), cancelled: true }), fact({ createdAt: day(3), tracked: false, done: true, closedAt: day(3) }),
  ];
  it('الملغى والسجلات العددية خارج نسبة الإنجاز', () => {
    expect(stats(facts, now)).toEqual({ created: 4, done: 2, open: 2, percent: 50, overdue: 1, avgDays: 5, onTime: 50, cancelled: 1, volume: 1 });
    expect(stats([], now)).toMatchObject({ created: 0, percent: null, avgDays: null, onTime: null });
  });
  it('مجموع نقاط المنحنى يساوي المؤشرات', () => {
    const s = series(facts, buckets({ from: '2026-12-10', to: '2026-12-26' }).starts);
    expect(s.reduce((a, x) => a + x.created, 0)).toBe(4); expect(s.reduce((a, x) => a + x.done, 0)).toBe(2);
  });
  it('كل حالة منجزة لها اسم عربي', () => {
    for (const list of Object.values(SOURCES)) for (const s of list) for (const d of s.done) expect(s.statuses[d], `${s.key}:${d}`).toMatch(/[\u0600-\u06FF]/);
  });
});

describe('أداء النظام اليومي', () => {
  it('اليوم بلا سجل بعد بدء القياس توقّف كامل، وما قبل البدء لا يُحسب', () => {
    const d = (x: string) => new Date(`${x}T00:00:00Z`);
    const rows = [{ day: d('2026-12-23'), firstAt: new Date('2026-12-23T12:00:00Z'), upSeconds: 43_200, requests: 10, totalMs: 500, errors: 1 }, { day: d('2026-12-25'), firstAt: d('2026-12-25'), upSeconds: 43_200, requests: 0, totalMs: 0 }, { day: d('2026-12-26'), firstAt: d('2026-12-26'), upSeconds: 43_200, requests: 4, totalMs: 400 }];
    expect(dayVitals(rows, 30, now)).toEqual([
      { day: '2026-12-23', availability: 100, responseMs: 50, requests: 10, errors: 1 }, { day: '2026-12-24', availability: 0, responseMs: null, requests: 0, errors: 0 },
      { day: '2026-12-25', availability: 50, responseMs: null, requests: 0, errors: 0 }, { day: '2026-12-26', availability: 100, responseMs: 100, requests: 4, errors: 0 },
    ]);
    expect(dayVitals([], 30, now)).toEqual([]);
  });
});
