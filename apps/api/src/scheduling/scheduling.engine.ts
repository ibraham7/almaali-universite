import { DEFAULT_WEIGHTS, RELAXABLE, type Placement, type Problem, type QualityReport, type Room, type SchedEvent, type SolveResult, type Slot, type Violation, type Weights, type ConstraintMode, type RelaxableKind, type Criterion } from './scheduling.types.js';

// مولّد عشوائي حتمي (نفس البذرة = نفس النتيجة) ليمكن إعادة إنتاج السيناريوهات.
export function rng(seed: number) {
  let s = seed >>> 0 || 1;
  return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
}

const modeOf = (p: Problem, k: RelaxableKind): ConstraintMode => p.rules?.modes?.[k] ?? 'hard';
const dur = (e: SchedEvent) => Math.max(1, e.duration ?? 1);
const w = (p: Problem): Weights => ({ ...DEFAULT_WEIGHTS, ...(p.rules?.weights ?? {}) });

interface Index { slotIdx: Map<string, number>; slots: Slot[]; byDay: Map<string, Slot[]>; dayRank: Map<string, number>; rooms: Map<string, Room>; events: Map<string, SchedEvent>; atoms: Map<string, string[]> }
function index(p: Problem): Index {
  const slots = [...p.slots];
  const byDay = new Map<string, Slot[]>();
  for (const s of slots) byDay.set(s.dayKey, [...(byDay.get(s.dayKey) ?? []), s]);
  for (const list of byDay.values()) list.sort((a, b) => a.order - b.order);
  const days = p.rules?.dayOrder ?? [...byDay.keys()];
  const covers = p.audienceCovers ?? {};
  const atoms = new Map(p.events.map((e) => [e.id, [...new Set(e.audience.flatMap((a) => covers[a] ?? [a]))]]));
  return { slotIdx: new Map(slots.map((s, i) => [s.id, i])), slots, byDay, dayRank: new Map(days.map((d, i) => [d, i])), rooms: new Map(p.rooms.map((r) => [r.id, r])), events: new Map(p.events.map((e) => [e.id, e])), atoms };
}

// الفترات التي يشغلها حدث وُضع في slotId (متتالية في اليوم نفسه) أو null إن لم تتسع.
function span(ix: Index, slotId: string, d: number): Slot[] | null {
  const s = ix.slots[ix.slotIdx.get(slotId) ?? -1];
  if (!s) return null;
  const day = ix.byDay.get(s.dayKey)!;
  const start = day.findIndex((x) => x.id === slotId);
  const out = day.slice(start, start + d);
  if (out.length < d) return null;
  for (let i = 1; i < out.length; i += 1) if (out[i].order !== out[i - 1].order + 1) return null;
  return out;
}

// تداخل زمني حقيقي: نفس الفترة، أو فترتان مختلفتان في اليوم نفسه تتقاطع ساعاتهما (مثل 13:00–14:30 و13:30–15:00).
const mins = (t?: string) => { const m = /^(\d{1,2}):(\d{2})$/.exec(t?.trim() ?? ''); return m ? Number(m[1]) * 60 + Number(m[2]) : null; };
export function slotsClash(a: Slot, b: Slot): boolean {
  if (a.id === b.id) return true;
  if (a.dayKey !== b.dayKey) return false;
  const as = mins(a.start), ae = mins(a.end), bs = mins(b.start), be = mins(b.end);
  return as !== null && ae !== null && bs !== null && be !== null && as < be && bs < ae;
}
const firstClash = (x: Slot[], y: Slot[]) => { for (const s of x) for (const t of y) if (slotsClash(s, t)) return s; return undefined; };

// رمز الشعبة «كلية|سنة|مسار» يُعرض «كلية سنة 2 مسار»، أما معرّفات الطلاب (في الامتحانات) فتُعرض كعدد.
const audText = (sa: string[]) => (sa.every((x) => x.includes('|'))
  ? `${sa.slice(0, 3).map((x) => { const [g, y, t] = x.split('|'); return [g, y ? `سنة ${y}` : '', t].filter(Boolean).join(' '); }).join('، ')}${sa.length > 3 ? '…' : ''}`
  : `${sa.length} طالب مشترك`);
const inter = (a: string[], b: string[]) => a.some((x) => b.includes(x));
const common = (a: string[], b: string[]) => a.filter((x) => b.includes(x));
const aud = (ix: Index, ev: SchedEvent) => ix.atoms.get(ev.id) ?? ev.audience;

// فحص كامل لتوزيع (يصلح للتعديل اليدوي أيضاً): يعيد كل المخالفات الصلبة.
export function checkHard(p: Problem, placements: Placement[]): Violation[] {
  const ix = index(p);
  const v: Violation[] = [];
  const placed = placements.map((pl) => ({ pl, ev: ix.events.get(pl.eventId), span: ix.events.get(pl.eventId) ? span(ix, pl.slotId, dur(ix.events.get(pl.eventId)!)) : null }));
  for (const x of placed) {
    if (!x.ev) { v.push({ kind: 'UNKNOWN', eventIds: [x.pl.eventId], message: 'حدث غير معروف.' }); continue; }
    if (!x.span) { v.push({ kind: 'DURATION', eventIds: [x.ev.id], message: `«${x.ev.title}» لا تتسع مدتها في الفترة المختارة.` }); continue; }
    const rooms = x.pl.roomIds.map((id) => ix.rooms.get(id)).filter((r): r is Room => !!r);
    const cap = rooms.reduce((a, r) => a + r.capacity, 0);
    if (cap < x.ev.size) v.push({ kind: 'CAPACITY', eventIds: [x.ev.id], message: `سعة القاعات (${cap}) أقل من عدد الطلاب (${x.ev.size}) في «${x.ev.title}».` });
    if (rooms.length > 1 && !x.ev.allowSplitRooms) v.push({ kind: 'CAPACITY', eventIds: [x.ev.id], message: `«${x.ev.title}» لا يسمح بتوزيعه على أكثر من قاعة.` });
    if (x.ev.roomType && rooms.some((r) => r.type !== x.ev!.roomType)) v.push({ kind: 'ROOM_TYPE', eventIds: [x.ev.id], message: `«${x.ev.title}» يحتاج قاعة من نوع ${x.ev.roomType}.` });
    if (x.ev.features?.length && rooms.some((r) => !x.ev!.features!.every((f) => r.features?.includes(f)))) v.push({ kind: 'FEATURES', eventIds: [x.ev.id], message: `قاعة «${x.ev.title}» تفتقد تجهيزات مطلوبة.` });
    if (x.span.some((s) => s.offHours)) v.push({ kind: 'WORKDAY', eventIds: [x.ev.id], message: `«${x.ev.title}» خارج أيام/ساعات الدوام المعتمدة في الإعدادات.` });
    for (const t of x.ev.teachers ?? []) if (x.span.some((s) => p.rules?.unavailable?.[t]?.includes(s.id))) v.push({ kind: 'UNAVAILABLE', eventIds: [x.ev.id], message: `المحاضر ${t} غير متاح وقت «${x.ev.title}».` });
  }
  for (let i = 0; i < placed.length; i += 1) for (let j = i + 1; j < placed.length; j += 1) {
    const a = placed[i], b = placed[j];
    if (!a.ev || !b.ev || !a.span || !b.span) continue;
    const cs = firstClash(a.span, b.span);
    if (!cs) continue;
    const ct = firstClash(b.span, a.span)!;
    const tm = (x: Slot) => (x.start && x.end ? `${x.start}–${x.end}` : x.label ?? '');
    // فترتان مختلفتان متداخلتان: نذكر وقت كل منهما ليتضح سبب التعارض.
    const when = cs.id === ct.id ? ` — ${cs.dayKey}${cs.label ? ` ${cs.label}` : cs.start ? ` ${cs.start}–${cs.end ?? ''}` : ''}` : ` — ${cs.dayKey}: ${tm(cs)} يتداخل مع ${tm(ct)}`;
    const sa = common(aud(ix, a.ev), aud(ix, b.ev));
    if (sa.length) v.push({ kind: 'AUDIENCE', eventIds: [a.ev.id, b.ev.id], shared: sa, message: `تعارض طلاب (${audText(sa)}) بين «${a.ev.title}» و«${b.ev.title}»${when}.` });
    const st = common(a.ev.teachers ?? [], b.ev.teachers ?? []);
    if (st.length) v.push({ kind: 'TEACHER', eventIds: [a.ev.id, b.ev.id], shared: st, message: `تعارض محاضر (${st.join('، ')}) بين «${a.ev.title}» و«${b.ev.title}»${when}.` });
    const sr = common(a.pl.roomIds, b.pl.roomIds).filter((r) => !ix.rooms.get(r)?.shared);
    if (sr.length) v.push({ kind: 'ROOM', eventIds: [a.ev.id, b.ev.id], shared: sr, message: `تعارض قاعة بين «${a.ev.title}» و«${b.ev.title}»${when} (${sr.map((r) => ix.rooms.get(r)?.name ?? r).join('، ')}).` });
  }
  // حدود يومية وفواصل لنفس الجمهور
  const r = p.rules ?? {};
  const audiences = new Set(p.events.flatMap((e) => aud(ix, e)));
  for (const au of audiences) {
    const mine = placed.filter((x) => x.ev && x.span && aud(ix, x.ev).includes(au)).sort((a, b) => ix.slotIdx.get(a.pl.slotId)! - ix.slotIdx.get(b.pl.slotId)!);
    const perDay = new Map<string, typeof mine>();
    for (const x of mine) { const d = x.span![0].dayKey; perDay.set(d, [...(perDay.get(d) ?? []), x]); }
    for (const [day, list] of perDay) {
      if (r.maxPerDayAudience && list.length > r.maxPerDayAudience) v.push({ kind: 'DAY_LIMIT', eventIds: list.map((x) => x.ev!.id), message: `${au}: ${list.length} أحداث في ${day} (الحد ${r.maxPerDayAudience}).` });
      if (r.minGapSlots) for (let i = 1; i < list.length; i += 1) {
        const gap = list[i].span![0].order - (list[i - 1].span![list[i - 1].span!.length - 1].order + 1);
        if (gap < r.minGapSlots) v.push({ kind: 'GAP', eventIds: [list[i - 1].ev!.id, list[i].ev!.id], message: `${au}: الفاصل بين «${list[i - 1].ev!.title}» و«${list[i].ev!.title}» أقل من ${r.minGapSlots} فترة.` });
      }
    }
    if (r.minDaysBetweenAudience) {
      const days = [...perDay.keys()].map((d) => ({ d, k: ix.dayRank.get(d) ?? 0 })).sort((a, b) => a.k - b.k);
      for (let i = 1; i < days.length; i += 1) if (days[i].k - days[i - 1].k <= r.minDaysBetweenAudience) v.push({ kind: 'DAYS_BETWEEN', eventIds: [...perDay.get(days[i - 1].d)!, ...perDay.get(days[i].d)!].map((x) => x.ev!.id), message: `${au}: امتحانان في ${days[i - 1].d} و${days[i].d} بفاصل أقل من ${r.minDaysBetweenAudience + 1} أيام.` });
    }
  }
  return v;
}

// ------------------------------------------------------------------ تقييم الجودة (الجزء الناعم)
// الفراغات: عدد الفترات التي كانت تتسع كاملة في الوقت الفارغ بين محاضرات الجمهور في اليوم (بالساعات الفعلية إن وُجدت، وإلا بترتيب الفترات).
function idleSlots(daySlots: Slot[], used: Slot[]): number {
  const timed = (x: Slot) => mins(x.start) !== null && mins(x.end) !== null;
  if (!used.length) return 0;
  if (!used.every(timed) || !daySlots.every(timed)) { const o = [...new Set(used.map((x) => x.order))].sort((a, b) => a - b); return o[o.length - 1] - o[0] + 1 - o.length; }
  const iv = used.map((x) => [mins(x.start)!, mins(x.end)!] as [number, number]).sort((a, b) => a[0] - b[0]);
  const merged: Array<[number, number]> = [];
  for (const [a, b] of iv) { const last = merged[merged.length - 1]; if (last && a <= last[1]) last[1] = Math.max(last[1], b); else merged.push([a, b]); }
  let n = 0;
  for (let i = 1; i < merged.length; i += 1) {
    const from = merged[i - 1][1], to = merged[i][0];
    let cursor = from;
    for (const x of [...daySlots].sort((a, b) => mins(a.end)! - mins(b.end)!)) if (mins(x.start)! >= cursor && mins(x.end)! <= to) { n += 1; cursor = mins(x.end)!; }
  }
  return n;
}
function soft(p: Problem, placements: Placement[]) {
  const ix = index(p);
  const wt = w(p);
  let gaps = 0, roomWaste = 0, spreadPenalty = 0;
  const audDay = new Map<string, Map<string, Slot[]>>();
  const teacherDay = new Map<string, Map<string, number>>();
  const dayLoad = new Map<string, number>([...ix.byDay.keys()].map((d) => [d, 0]));
  for (const pl of placements) {
    const ev = ix.events.get(pl.eventId); if (!ev) continue;
    const sp = span(ix, pl.slotId, dur(ev)); if (!sp) continue;
    const day = sp[0].dayKey;
    dayLoad.set(day, (dayLoad.get(day) ?? 0) + 1);
    for (const a of aud(ix, ev)) { const m = audDay.get(a) ?? new Map(); m.set(day, [...(m.get(day) ?? []), ...sp]); audDay.set(a, m); }
    for (const t of ev.teachers ?? []) { const m = teacherDay.get(t) ?? new Map(); m.set(day, (m.get(day) ?? 0) + 1); teacherDay.set(t, m); }
    const cap = pl.roomIds.reduce((a, id) => a + (ix.rooms.get(id)?.shared ? 0 : ix.rooms.get(id)?.capacity ?? 0), 0);
    roomWaste += Math.max(0, cap - ev.size) / Math.max(1, cap);
  }
  for (const m of audDay.values()) for (const [day, used] of m) gaps += idleSlots(ix.byDay.get(day) ?? [], used);
  if (p.rules?.dayOrder || p.rules?.minDaysBetweenAudience) {
    for (const m of audDay.values()) { const ranks = [...m.keys()].map((d) => ix.dayRank.get(d) ?? 0).sort((a, b) => a - b); for (let i = 1; i < ranks.length; i += 1) spreadPenalty += 1 / Math.max(1, ranks[i] - ranks[i - 1]); }
  }
  const loads = [...dayLoad.values()];
  const mean = loads.reduce((a, b) => a + b, 0) / Math.max(1, loads.length);
  const maxDayImbalance = loads.length ? Math.max(...loads.map((l) => Math.abs(l - mean))) : 0;
  let teacherPeak = 0;
  for (const m of teacherDay.values()) for (const n of m.values()) teacherPeak = Math.max(teacherPeak, n);
  let prefMiss = 0;
  const prefs = p.rules?.preferredDays ?? {};
  for (const [t, m] of teacherDay) if (prefs[t]?.length) for (const [d, n] of m) if (!prefs[t].includes(d)) prefMiss += n;
  let prefSlotsTotal = 0, prefSlotsMet = 0, prefDaysTotal = 0, prefDaysMet = 0;
  for (const pl of placements) {
    const ev = ix.events.get(pl.eventId); if (!ev) continue;
    const sp = span(ix, pl.slotId, dur(ev)); if (!sp) continue;
    for (const t of ev.teachers ?? []) {
      const ps = p.rules?.preferredSlots?.[t]; const pd = prefs[t];
      if (ps?.length) { prefSlotsTotal += 1; if (sp.every((s) => ps.includes(s.id))) prefSlotsMet += 1; else prefMiss += 1; }
      if (pd?.length) { prefDaysTotal += 1; if (pd.includes(sp[0].dayKey)) prefDaysMet += 1; }
    }
  }
  const teacherExcess = [...teacherDay.values()].reduce((a, m) => a + [...m.values()].reduce((x, n) => x + Math.max(0, n - 3), 0), 0);
  const parts = { gaps: gaps * wt.gaps, balance: maxDayImbalance * wt.balance, roomWaste: roomWaste * wt.roomWaste, teacherLoad: teacherExcess * wt.teacherLoad, spread: spreadPenalty * wt.spread, preference: prefMiss * wt.preference };
  const cost = Object.values(parts).reduce((a, b) => a + b, 0);
  return { parts, metrics: { gaps, maxDayImbalance: Math.round(maxDayImbalance * 100) / 100, roomWaste: Math.round(roomWaste * 100) / 100, teacherPeak, spreadPenalty: Math.round(spreadPenalty * 100) / 100 }, cost, pref: { prefSlotsTotal, prefSlotsMet, prefDaysTotal, prefDaysMet } };
}

export function analyze(p: Problem, placements: Placement[]): QualityReport {
  const all = checkHard(p, placements);
  const kindMode = (k: string): ConstraintMode => (RELAXABLE as string[]).includes(k) ? modeOf(p, k as RelaxableKind) : 'hard';
  const hard = all.filter((v) => kindMode(v.kind) === 'hard');
  const relaxed = all.filter((v) => kindMode(v.kind) === 'soft');
  const placedIds = new Set(placements.map((x) => x.eventId));
  const unplaced = p.events.filter((e) => !placedIds.has(e.id)).map((e) => ({ eventId: e.id, reason: 'لم يوضع بعد.' }));
  const s = soft(p, placements);
  const relaxedCost = relaxed.length * w(p).relaxed;
  const total = s.cost + relaxedCost;
  // الخصم من الجودة: كل تعارض 15 ونقطة لكل حدث غير موزّع 10، والباقي (فراغات/توازن/هدر...) بنسبة التكلفة لكل محاضرة (حدّه 60).
  const costPenalty = Math.min(60, (total / Math.max(1, p.events.length)) * 30);
  const share = (c: number) => (total > 0 ? Math.round((costPenalty * c / total) * 10) / 10 : 0);
  const penalties = { hard: hard.length * 15, unplaced: unplaced.length * 10, gaps: share(s.parts.gaps), balance: share(s.parts.balance), roomWaste: share(s.parts.roomWaste), teacherLoad: share(s.parts.teacherLoad), spread: share(s.parts.spread), preference: share(s.parts.preference), relaxed: share(relaxedCost) };
  const penalty = hard.length * 15 + unplaced.length * 10 + costPenalty;
  const cnt = (k: string) => all.filter((v) => v.kind === k).length;
  const adherence = { workdayViolations: cnt('WORKDAY'), availabilityViolations: cnt('UNAVAILABLE'), ...s.pref };
  const conflictsOf = (k: string) => hard.filter((v) => v.kind === k).length;
  const pen = penalties;
  const crit = (key: string, label: string, group: Criterion['group'], weight: string, value: number, deduction: number, note: string): Criterion => ({ key, label, group, weight, value, deduction, note });
  const wt = w(p);
  const criteria: Criterion[] = [
    crit('conflict_students', 'تعارض الطلاب/الشعب', 'MANDATORY', '15 لكل تعارض', conflictsOf('AUDIENCE'), conflictsOf('AUDIENCE') * 15, 'محاضرتان في الوقت نفسه لمجموعة طلاب مشتركة فعلياً (المحاضرة المشتركة لا تُعدّ تعارضاً).'),
    crit('conflict_teacher', 'تعارض المحاضرين', 'MANDATORY', '15 لكل تعارض', conflictsOf('TEACHER'), conflictsOf('TEACHER') * 15, 'محاضر واحد في محاضرتين مختلفتين في الوقت نفسه.'),
    crit('conflict_room', 'تعارض القاعات', 'MANDATORY', '15 لكل تعارض', conflictsOf('ROOM'), conflictsOf('ROOM') * 15, 'قاعة واحدة لمحاضرتين مختلفتين في الوقت نفسه.'),
    crit('capacity', 'السعة ونوع القاعة والتجهيزات', 'MANDATORY', '15 لكل مخالفة', conflictsOf('CAPACITY') + conflictsOf('ROOM_TYPE') + conflictsOf('FEATURES'), (conflictsOf('CAPACITY') + conflictsOf('ROOM_TYPE') + conflictsOf('FEATURES')) * 15, 'سعة القاعة أقل من عدد الطلاب أو نوع/تجهيز غير مناسب.'),
    crit('workdays', 'أيام وساعات الدوام', 'MANDATORY', '15 لكل مخالفة', conflictsOf('WORKDAY'), conflictsOf('WORKDAY') * 15, 'محاضرة خارج أيام/ساعات الدوام المعتمدة.'),
    crit('availability', 'توافر المحاضرين', 'MANDATORY', '15 لكل مخالفة', conflictsOf('UNAVAILABLE'), conflictsOf('UNAVAILABLE') * 15, 'محاضرة في وقت لا يتوفر فيه المحاضر.'),
    crit('unplaced', 'محاضرات غير موزّعة', 'MANDATORY', '10 لكل محاضرة', unplaced.length, pen.unplaced, 'محاضرات لم تجد مكاناً مناسباً.'),
    crit('gaps', 'الفراغات بين محاضرات الشعبة', 'QUALITY', `وزن ${wt.gaps}`, s.metrics.gaps, pen.gaps, 'فترات فارغة بين محاضرات الشعبة في اليوم نفسه.'),
    crit('balance', 'توازن توزيع الأيام', 'QUALITY', `وزن ${wt.balance}`, s.metrics.maxDayImbalance, pen.balance, 'أكبر انحراف لعدد المحاضرات في يوم عن المتوسط.'),
    crit('room_waste', 'هدر سعة القاعات', 'QUALITY', `وزن ${wt.roomWaste}`, s.metrics.roomWaste, pen.roomWaste, 'قاعات كبيرة لمحاضرات صغيرة.'),
    crit('teacher_load', 'تكدّس المحاضر في يوم واحد', 'QUALITY', `وزن ${wt.teacherLoad}`, s.metrics.teacherPeak, pen.teacherLoad, 'أكثر من 3 محاضرات لمحاضر في يوم.'),
    crit('preferences', 'تفضيلات المحاضرين (أيام/أوقات)', 'QUALITY', `وزن ${wt.preference} لكل تفضيل غير محقق`, adherence.prefDaysTotal + adherence.prefSlotsTotal - adherence.prefDaysMet - adherence.prefSlotsMet, pen.preference, `تحقق ${adherence.prefDaysMet}/${adherence.prefDaysTotal} من تفضيلات الأيام و${adherence.prefSlotsMet}/${adherence.prefSlotsTotal} من تفضيلات الأوقات.`),
  ];
  return { hard, relaxed, unplaced, metrics: s.metrics, penalties, adherence, criteria, cost: Math.round(total * 100) / 100, score: Math.max(0, Math.round((100 - penalty) * 10) / 10) };
}

// ------------------------------------------------------------------ المولّد
interface State { used: Map<string, Placement>; }

// هل يمكن وضع الحدث في الفترة/القاعات المعطاة دون كسر القيود الصلبة مع الموضوع حالياً؟ (فحص تزايدي سريع)
function canPlace(p: Problem, ix: Index, st: State, ev: SchedEvent, slotId: string, roomIds: string[]): boolean {
  const sp = span(ix, slotId, dur(ev)); if (!sp) return false;
  const r = p.rules ?? {};
  if (sp.some((s) => s.offHours)) return false;
  const myAud = aud(ix, ev);
  if (modeOf(p, 'UNAVAILABLE') === 'hard') for (const t of ev.teachers ?? []) if (sp.some((s) => r.unavailable?.[t]?.includes(s.id))) return false;
  const day = sp[0].dayKey;
  const first = sp[0].order, last = sp[sp.length - 1].order;
  const sameAud = new Map<string, number>();
  for (const pl of st.used.values()) {
    const o = ix.events.get(pl.eventId); if (!o || o.id === ev.id) continue;
    const os = span(ix, pl.slotId, dur(o)); if (!os) continue;
    const shares = !!firstClash(os, sp);
    const sa = inter(myAud, aud(ix, o));
    if (shares && (sa || inter(ev.teachers ?? [], o.teachers ?? []) || common(roomIds, pl.roomIds).some((id) => !ix.rooms.get(id)?.shared))) return false;
    if (!sa) continue;
    if (os[0].dayKey === day) {
      sameAud.set('n', (sameAud.get('n') ?? 0) + 1);
      if (r.minGapSlots && modeOf(p, 'GAP') === 'hard') { const gap = os[0].order > last ? os[0].order - last - 1 : first - os[os.length - 1].order - 1; if (gap < r.minGapSlots) return false; }
    } else if (r.minDaysBetweenAudience && modeOf(p, 'DAYS_BETWEEN') === 'hard') {
      if (Math.abs((ix.dayRank.get(os[0].dayKey) ?? 0) - (ix.dayRank.get(day) ?? 0)) <= r.minDaysBetweenAudience) return false;
    }
  }
  if (r.maxPerDayAudience && modeOf(p, 'DAY_LIMIT') === 'hard' && (sameAud.get('n') ?? 0) + 1 > r.maxPerDayAudience) return false;
  return true;
}

function roomChoices(p: Problem, ev: SchedEvent, ix: Index, busy: Set<string>): string[][] {
  const fit = p.rooms.filter((r) => !busy.has(r.id) && (!r.shared || (!!ev.roomType && r.type === ev.roomType)) && (!ev.roomType || r.type === ev.roomType) && (!ev.features?.length || ev.features.every((f) => r.features?.includes(f))));
  const single = fit.filter((r) => r.capacity >= ev.size).sort((a, b) => a.capacity - b.capacity).map((r) => [r.id]);
  if (single.length || !ev.allowSplitRooms) return single;
  // توزيع على عدة قاعات: الأكبر أولاً حتى تتسع.
  const sorted = [...fit].sort((a, b) => b.capacity - a.capacity);
  const pick: string[] = []; let cap = 0;
  for (const r of sorted) { if (cap >= ev.size) break; pick.push(r.id); cap += r.capacity; }
  return cap >= ev.size ? [pick] : [];
}

function busyRooms(ix: Index, st: State, slots: Slot[]): Set<string> {
  const busy = new Set<string>();
  for (const pl of st.used.values()) { const ev = ix.events.get(pl.eventId)!; const sp = span(ix, pl.slotId, dur(ev)); if (sp && firstClash(sp, slots)) pl.roomIds.forEach((r) => { if (!ix.rooms.get(r)?.shared) busy.add(r); }); }
  return busy;
}

export interface SolveOptions { seed?: number; locked?: Placement[]; onlyEventIds?: string[]; restarts?: number }

// يوزّع الأحداث: المثبّتة أولاً ثم الأصعب أولاً (جمهور كبير/مدة طويلة/قيود كثيرة)، لكل حدث أفضل فترة بأقل تكلفة ناعمة.
export function solve(p: Problem, opts: SolveOptions = {}): SolveResult {
  const restarts = opts.restarts ?? 6;
  let best: SolveResult | null = null;
  for (let k = 0; k < restarts; k += 1) {
    const seed = (opts.seed ?? 1) * 1000 + k;
    const r = solveOnce(p, { ...opts, seed });
    if (!best || r.report.score > best.report.score || (r.report.score === best.report.score && r.report.cost < best.report.cost)) best = r;
  }
  return best!;
}

function solveOnce(p: Problem, opts: SolveOptions): SolveResult {
  const ix = index(p);
  const rand = rng(opts.seed ?? 1);
  const st: State = { used: new Map() };
  const lockedIds = new Set<string>();
  for (const pl of opts.locked ?? []) { st.used.set(pl.eventId, pl); lockedIds.add(pl.eventId); }
  for (const ev of p.events) if (ev.fixed && !st.used.has(ev.id)) { st.used.set(ev.id, { eventId: ev.id, slotId: ev.fixed.slotId, roomIds: ev.fixed.roomIds ?? [] }); lockedIds.add(ev.id); }
  const anySoft = RELAXABLE.some((k) => modeOf(p, k) === 'soft');
  const only = opts.onlyEventIds ? new Set(opts.onlyEventIds) : null;
  const todo = p.events.filter((e) => !lockedIds.has(e.id) && (!only || only.has(e.id)));
  const difficulty = (e: SchedEvent) => dur(e) * 10 + e.size / 20 + (e.audience.length + (e.teachers?.length ?? 0)) + (e.roomType ? 3 : 0) + (e.features?.length ?? 0) + rand() * 4;
  todo.sort((a, b) => difficulty(b) - difficulty(a));
  const unplaced: Array<{ eventId: string; reason: string }> = [];
  const ready = (e: SchedEvent) => e;
  for (const ev0 of todo) {
    const ev = ready(ev0);
    let bestPick: { slotId: string; roomIds: string[]; cost: number } | null = null;
    let reason = 'لا توجد فترة خالية تناسب كل القيود.';
    let sawRoom = false;
    const order = [...p.slots].sort(() => rand() - 0.5);
    for (const s of order) {
      const sp = span(ix, s.id, dur(ev)); if (!sp) continue;
      const choices = roomChoices(p, ev, ix, busyRooms(ix, st, sp));
      if (!choices.length) continue;
      sawRoom = true;
      for (const rooms of choices.slice(0, 2)) {
        if (!canPlace(p, ix, st, ev, s.id, rooms)) continue;
        const trial = [...st.used.values(), { eventId: ev.id, slotId: s.id, roomIds: rooms }];
        const sub = { ...p, events: p.events.filter((e) => trial.some((t) => t.eventId === e.id)) };
        let cost = soft(sub, trial).cost;
        if (anySoft) cost += checkHard(sub, trial).filter((v) => v.eventIds.includes(ev.id) && (RELAXABLE as string[]).includes(v.kind) && modeOf(p, v.kind as RelaxableKind) === 'soft').length * w(p).relaxed;
        if (!bestPick || cost < bestPick.cost) bestPick = { slotId: s.id, roomIds: rooms, cost };
        break;
      }
    }
    if (!sawRoom) reason = 'لا توجد قاعة بالسعة/النوع/التجهيز المطلوب.';
    if (bestPick) st.used.set(ev.id, { eventId: ev.id, slotId: bestPick.slotId, roomIds: bestPick.roomIds });
    else unplaced.push({ eventId: ev.id, reason });
  }
  const placements = [...st.used.values()];
  const report = analyze(p, placements);
  const stillOut = new Map(report.unplaced.map((u) => [u.eventId, u]));
  for (const u of unplaced) stillOut.set(u.eventId, u);
  report.unplaced = [...stillOut.values()];
  return { placements, report, seed: opts.seed ?? 1 };
}

// سيناريوهات متعددة (بذور/أوزان مختلفة) مرتبة من الأفضل.
export function scenarios(p: Problem, variants: Array<{ name: string; seed?: number; weights?: Partial<Weights> }>, base: SolveOptions = {}): Array<{ name: string; sameAs?: string } & SolveResult> {
  // الحل يتم بأوزان كل سيناريو، أما التقييم فبأوزان موحّدة حتى تكون الدرجات قابلة للمقارنة.
  const out = variants
    .map((v) => { const r = solve({ ...p, rules: { ...p.rules, weights: { ...p.rules?.weights, ...v.weights } } }, { ...base, seed: v.seed ?? 1 }); return { name: v.name, ...r, report: analyze(p, r.placements) }; })
    .sort((a, b) => b.report.score - a.report.score);
  // سيناريو مطابق تماماً لآخر: نذكر ذلك صراحة بدل عرض نتيجتين تبدوان مختلفتين.
  const sig = (r: SolveResult) => r.placements.map((x) => `${x.eventId}:${x.slotId}:${[...x.roomIds].sort().join('+')}`).sort().join('|');
  const seen = new Map<string, string>();
  return out.map((r) => { const k = sig(r); const same = seen.get(k); if (!same) seen.set(k, r.name); return { ...r, sameAs: same }; });
}

// إعادة جدولة ذكية: نفكّ المتأثرين فقط (المطلوبين + كل من يتعارض معهم) ونبقي الباقي ثابتاً.
export function reschedule(p: Problem, current: Placement[], changeIds: string[], opts: SolveOptions = {}): SolveResult & { moved: string[] } {
  const hard = analyze(p, current).hard;
  const affected = new Set(changeIds);
  for (const v of hard) if (v.eventIds.some((id) => affected.has(id)) || v.kind === 'UNKNOWN') v.eventIds.forEach((id) => affected.add(id));
  const keep = current.filter((c) => !affected.has(c.eventId));
  const r = solve(p, { ...opts, locked: keep, onlyEventIds: [...affected] });
  const before = new Map(current.map((c) => [c.eventId, `${c.slotId}|${c.roomIds.join(',')}`]));
  const moved = r.placements.filter((x) => before.get(x.eventId) !== `${x.slotId}|${x.roomIds.join(',')}`).map((x) => x.eventId);
  return { ...r, moved };
}
