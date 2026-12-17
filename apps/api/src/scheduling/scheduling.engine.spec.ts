import { analyze, checkHard, reschedule, scenarios, solve } from './scheduling.engine';
import type { Problem } from './scheduling.types';

const days = ['sat', 'sun', 'mon', 'tue', 'wed'];
const slots = days.flatMap((d) => [0, 1, 2, 3].map((o) => ({ id: `${d}-${o}`, dayKey: d, order: o })));
const rooms = [{ id: 'r1', capacity: 40 }, { id: 'r2', capacity: 100 }, { id: 'lab', capacity: 30, type: 'lab', features: ['pc'] }];
const ev = (id: string, aud: string[], t: string[], size = 30, x: object = {}) => ({ id, title: id, audience: aud, teachers: t, size, ...x });

function lectures(): Problem {
  const events = [];
  for (const g of ['A', 'B', 'C']) for (let i = 0; i < 6; i += 1) events.push(ev(`${g}${i}`, [g], [`T${(i + (g === 'A' ? 0 : g === 'B' ? 1 : 2)) % 4}`]));
  events.push(ev('LAB', ['A'], ['T9'], 25, { roomType: 'lab', features: ['pc'] }));
  return { slots, rooms, events, rules: { maxPerDayAudience: 4 } };
}

describe('scheduling engine - lectures', () => {
  it('places everything without hard conflicts', () => {
    const p = lectures(); const r = solve(p, { seed: 1 });
    expect(r.report.unplaced).toEqual([]);
    expect(checkHard(p, r.placements)).toEqual([]);
    expect(r.placements.find((x) => x.eventId === 'LAB')!.roomIds).toEqual(['lab']);
  });
  it('is deterministic per seed', () => {
    const p = lectures();
    expect(solve(p, { seed: 3 }).placements).toEqual(solve(p, { seed: 3 }).placements);
  });
  it('honours fixed events', () => {
    const p = lectures(); p.events[0].fixed = { slotId: 'tue-3', roomIds: ['r1'] };
    const r = solve(p, { seed: 2 });
    expect(r.placements.find((x) => x.eventId === p.events[0].id)).toMatchObject({ slotId: 'tue-3', roomIds: ['r1'] });
  });
  it('respects teacher unavailability', () => {
    const p = lectures(); p.rules!.unavailable = { T0: slots.filter((s) => s.dayKey !== 'wed').map((s) => s.id) };
    const r = solve(p, { seed: 1 });
    for (const pl of r.placements) if (p.events.find((e) => e.id === pl.eventId)!.teachers!.includes('T0')) expect(pl.slotId.startsWith('wed')).toBe(true);
  });
  it('reports unplaced when no room fits', () => {
    const p = lectures(); p.events.push(ev('HUGE', ['Z'], ['T8'], 500));
    const r = solve(p);
    expect(r.report.unplaced.map((u) => u.eventId)).toContain('HUGE');
  });
  it('detects manual conflicts and reschedules only affected events', () => {
    const p = lectures(); const r = solve(p, { seed: 1 });
    const cur = r.placements.map((x) => ({ ...x }));
    const a = cur.find((x) => x.eventId === 'A0')!, b = cur.find((x) => x.eventId === 'A1')!;
    b.slotId = a.slotId; // تعارض يدوي: جمهور A
    expect(checkHard(p, cur).some((v) => v.kind === 'AUDIENCE')).toBe(true);
    const rs = reschedule(p, cur, ['A1']);
    expect(checkHard(p, rs.placements)).toEqual([]);
    expect(rs.moved.length).toBeLessThan(6);
    expect(analyze(p, rs.placements).score).toBeGreaterThan(analyze(p, cur).score);
  });
  it('produces ranked scenarios', () => {
    const out = scenarios(lectures(), [{ name: 's1', seed: 1 }, { name: 's2', seed: 2, weights: { gaps: 8 } }]);
    expect(out).toHaveLength(2);
    expect(out[0].report.score).toBeGreaterThanOrEqual(out[1].report.score);
  });
  it('runs fast on a university-size problem', () => {
    const events = []; for (let g = 0; g < 25; g += 1) for (let i = 0; i < 8; i += 1) events.push(ev(`g${g}c${i}`, [`g${g}`], [`t${(g * 3 + i) % 40}`]));
    const t = Date.now(); const r = solve({ slots, rooms: Array.from({ length: 12 }, (_, i) => ({ id: `R${i}`, capacity: 60 })), events }, { restarts: 1 });
    expect(Date.now() - t).toBeLessThan(15000);
    expect(checkHard({ slots, rooms: Array.from({ length: 12 }, (_, i) => ({ id: `R${i}`, capacity: 60 })), events }, r.placements)).toEqual([]);
  });
});

describe('scheduling engine - exams', () => {
  const dates = ['d1', 'd2', 'd3', 'd4', 'd5', 'd6'];
  const exSlots = dates.flatMap((d) => [0, 1].map((o) => ({ id: `${d}-${o}`, dayKey: d, order: o })));
  it('separates exams of the same students by at least one free day and splits rooms', () => {
    const events = [ev('E1', ['s1', 's2'], [], 120, { allowSplitRooms: true }), ev('E2', ['s1'], [], 40), ev('E3', ['s2'], [], 40), ev('E4', ['s3'], [], 40)];
    const p: Problem = { slots: exSlots, rooms: [{ id: 'a', capacity: 70 }, { id: 'b', capacity: 70 }], events, rules: { dayOrder: dates, minDaysBetweenAudience: 1 } };
    const r = solve(p);
    expect(r.report.unplaced).toEqual([]);
    expect(checkHard(p, r.placements)).toEqual([]);
    expect(r.placements.find((x) => x.eventId === 'E1')!.roomIds.sort()).toEqual(['a', 'b']);
  });
});

describe('scheduling engine - relaxable constraints', () => {
  const dates = ['d1', 'd2'];
  const exSlots = dates.flatMap((d) => [0, 1].map((o) => ({ id: `${d}-${o}`, dayKey: d, order: o })));
  // 3 امتحانات لنفس الطالب لكن يومان × حد أقصى 1 باليوم: مستحيل كقيد إلزامي، ممكن إذا رُخِّص كسره.
  const events = [ev('X1', ['s'], [], 10), ev('X2', ['s'], [], 10), ev('X3', ['s'], [], 10)];
  const base: Problem = { slots: exSlots, rooms: [{ id: 'a', capacity: 50 }], events, rules: { dayOrder: dates, maxPerDayAudience: 1 } };
  it('hard mode leaves one unplaced', () => {
    expect(solve(base).report.unplaced.length).toBe(1);
  });
  it('soft mode places all and reports relaxed violation', () => {
    const r = solve({ ...base, rules: { ...base.rules, modes: { DAY_LIMIT: 'soft' } } });
    expect(r.report.unplaced).toEqual([]);
    expect(r.report.hard).toEqual([]);
    expect(r.report.relaxed.some((v) => v.kind === 'DAY_LIMIT')).toBe(true);
  });
  it('off mode ignores it silently', () => {
    const r = solve({ ...base, rules: { ...base.rules, modes: { DAY_LIMIT: 'off' } } });
    expect(r.report.unplaced).toEqual([]);
    expect(r.report.relaxed).toEqual([]);
  });
  it('prefers teachers preferred days', () => {
    const p: Problem = { slots, rooms, events: [ev('P1', ['A'], ['TT']), ev('P2', ['B'], ['TT']), ev('P3', ['C'], ['TT'])], rules: { preferredDays: { TT: ['mon'] } } };
    const r = solve(p, { restarts: 8 });
    expect(r.placements.every((x) => x.slotId.startsWith('mon'))).toBe(true);
  });
});

describe('scenario comparison is honest', () => {
  it('scores all scenarios with the same weights, so only the arrangement matters', () => {
    const p = lectures();
    const out = scenarios(p, [{ name: 'a', seed: 5 }, { name: 'b', seed: 5, weights: { gaps: 50, balance: 50 } }]);
    for (const r of out) expect(r.report.score).toBe(analyze(p, r.placements).score);
  });
  it('flags a scenario identical to another instead of pretending it differs', () => {
    const out = scenarios(lectures(), [{ name: 'a', seed: 7 }, { name: 'b', seed: 7 }]);
    expect(out.filter((r) => r.sameAs).length).toBe(1);
  });
  it('score moves with real changes and breakdown explains the deduction', () => {
    const p = lectures(); const r = solve(p, { seed: 1 });
    const worse = r.placements.map((x, i) => (i < 3 ? { ...x, slotId: 'sat-3' } : x));
    const a = analyze(p, r.placements); const b = analyze(p, worse);
    expect(b.score).toBeLessThan(a.score);
    const pen = a.penalties!;
    expect(Math.round((100 - a.score) * 10) / 10).toBeCloseTo(pen.hard + pen.unplaced + pen.gaps + pen.balance + pen.roomWaste + pen.teacherLoad + pen.spread + pen.preference + pen.relaxed, 0);
  });
});

describe('scheduling engine - work hours, shared lectures, preferences', () => {
  it('never uses off-hours slots and flags manual placement there', () => {
    const s = slots.map((x) => (x.dayKey === 'wed' ? { ...x, offHours: true } : x));
    const p: Problem = { slots: s, rooms, events: [ev('X', ['A'], ['T1'])] };
    const r = solve(p, { seed: 1 });
    expect(r.placements[0].slotId.startsWith('wed')).toBe(false);
    const bad = analyze(p, [{ eventId: 'X', slotId: 'wed-0', roomIds: ['r1'] }]);
    expect(bad.hard.some((v) => v.kind === 'WORKDAY')).toBe(true);
    expect(bad.adherence?.workdayViolations).toBe(1);
  });
  it('shared lecture is not a conflict with itself but blocks different courses of common students', () => {
    const p: Problem = {
      slots, rooms,
      audienceCovers: { 'كلية|1': ['قسم1|1', 'قسم2|1'] },
      events: [ev('U', ['كلية|1'], ['T1'], 30), ev('D1', ['قسم1|1'], ['T2'], 20), ev('D3', ['قسم3|1'], ['T3'], 20)],
    };
    const same = [{ eventId: 'U', slotId: 'sat-0', roomIds: ['r1'] }, { eventId: 'D3', slotId: 'sat-0', roomIds: ['r2'] }];
    expect(checkHard(p, same)).toEqual([]);
    const clash = [{ eventId: 'U', slotId: 'sat-0', roomIds: ['r1'] }, { eventId: 'D1', slotId: 'sat-0', roomIds: ['r2'] }];
    const v = checkHard(p, clash);
    expect(v).toHaveLength(1);
    expect(v[0].kind).toBe('AUDIENCE');
    expect(v[0].shared).toEqual(['قسم1|1']);
    const r = solve(p, { seed: 2 });
    expect(checkHard(p, r.placements)).toEqual([]);
  });
  it('counts teacher time preferences and reports criteria', () => {
    const p: Problem = { slots, rooms, events: [ev('X', ['A'], ['T1'])], rules: { preferredSlots: { T1: ['sun-1'] } } };
    const r = solve(p, { seed: 1 });
    expect(r.placements[0].slotId).toBe('sun-1');
    expect(r.report.adherence?.prefSlotsMet).toBe(1);
    const miss = analyze(p, [{ eventId: 'X', slotId: 'sat-0', roomIds: ['r1'] }]);
    expect(miss.adherence?.prefSlotsMet).toBe(0);
    expect(miss.criteria?.find((c) => c.key === 'preferences')!.deduction).toBeGreaterThan(0);
    expect(r.report.criteria!.some((c) => c.group === 'MANDATORY')).toBe(true);
  });
});

describe('scheduling engine - real clock-time overlap', () => {
  // شبكة فيها فترات متداخلة الساعات (كما في ملفات الجامعة): 13:00–14:30 و13:30–15:00 فترتان مختلفتان لكنهما متقاطعتان.
  const grid = [
    { id: 'sat|08:00-09:30', dayKey: 'sat', order: 0, start: '08:00', end: '09:30' },
    { id: 'sat|09:30-11:00', dayKey: 'sat', order: 1, start: '09:30', end: '11:00' },
    { id: 'sat|11:00-12:30', dayKey: 'sat', order: 2, start: '11:00', end: '12:30' },
    { id: 'sat|13:00-14:30', dayKey: 'sat', order: 3, start: '13:00', end: '14:30' },
    { id: 'sat|13:30-15:00', dayKey: 'sat', order: 4, start: '13:30', end: '15:00' },
    { id: 'sun|13:30-15:00', dayKey: 'sun', order: 4, start: '13:30', end: '15:00' },
  ];
  const base = (events: Problem['events']): Problem => ({ slots: grid, rooms: [{ id: 'R1', capacity: 60 }, { id: 'R2', capacity: 60 }], events });

  it('flags same room in overlapping (different) slots', () => {
    const p = base([ev('a', ['G1'], ['T1']), ev('b', ['G2'], ['T2'])]);
    const v = checkHard(p, [{ eventId: 'a', slotId: 'sat|13:00-14:30', roomIds: ['R1'] }, { eventId: 'b', slotId: 'sat|13:30-15:00', roomIds: ['R1'] }]);
    expect(v.map((x) => x.kind)).toEqual(['ROOM']);
  });
  it('flags same teacher in overlapping slots, but not back-to-back or other day', () => {
    const p = base([ev('a', ['G1'], ['T1']), ev('b', ['G2'], ['T1']), ev('c', ['G3'], ['T1']), ev('d', ['G4'], ['T1'])]);
    const v = checkHard(p, [
      { eventId: 'a', slotId: 'sat|13:00-14:30', roomIds: ['R1'] },
      { eventId: 'b', slotId: 'sat|13:30-15:00', roomIds: ['R2'] },
      { eventId: 'c', slotId: 'sat|11:00-12:30', roomIds: ['R1'] },
      { eventId: 'd', slotId: 'sun|13:30-15:00', roomIds: ['R1'] },
    ]);
    expect(v.map((x) => `${x.kind}:${x.eventIds.join('+')}`)).toEqual(['TEACHER:a+b']);
  });
  it('different times, same room/teacher = no conflict', () => {
    const p = base([ev('a', ['G1'], ['T1']), ev('b', ['G1'], ['T1'])]);
    expect(checkHard(p, [{ eventId: 'a', slotId: 'sat|08:00-09:30', roomIds: ['R1'] }, { eventId: 'b', slotId: 'sat|09:30-11:00', roomIds: ['R1'] }])).toEqual([]);
  });
  it('solver never produces overlapping-time clashes', () => {
    const events = Array.from({ length: 8 }, (_, i) => ev(`e${i}`, [`G${i % 2}`], [`T${i % 3}`]));
    const p = base(events);
    const r = solve(p, { seed: 4 });
    expect(checkHard(p, r.placements)).toEqual([]);
  });
  it('gaps are counted in real time, not slot positions', () => {
    const p = base([ev('a', ['G1'], ['T1']), ev('b', ['G1'], ['T2'])]);
    // 08:00–09:30 ثم 09:30–11:00: متتاليتان بلا فراغ
    expect(analyze(p, [{ eventId: 'a', slotId: 'sat|08:00-09:30', roomIds: ['R1'] }, { eventId: 'b', slotId: 'sat|09:30-11:00', roomIds: ['R1'] }]).metrics.gaps).toBe(0);
    // 08:00–09:30 ثم 13:00–14:30: يتسع بينهما فترتان (09:30–11:00 و11:00–12:30)
    expect(analyze(p, [{ eventId: 'a', slotId: 'sat|08:00-09:30', roomIds: ['R1'] }, { eventId: 'b', slotId: 'sat|13:00-14:30', roomIds: ['R1'] }]).metrics.gaps).toBe(2);
  });
});
