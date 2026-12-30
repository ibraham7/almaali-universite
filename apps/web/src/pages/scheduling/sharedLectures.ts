import { tr } from './i18n';
import { locale } from '../../i18n';
import type { Placement, Problem, SchedEvent } from '../../api/scheduling';

// i18n-data: نوع القاعة كما هو محفوظ.
export const ONLINE_ROOM_TYPE = 'عن بعد';

// جزء من المحاضرة: شعبة واحدة بمقررها ومحاضريها. المحاضرة المشتركة لها أكثر من جزء.
export interface LecturePart { groupLabel: string; collegeId: string | null; departmentId: string | null; yearLevel: number; track: string | null; courseName: string; teacherNames: string[]; teacherKeys: string[]; teacherIds: string[]; sourceRow: number | null; roomName?: string | null }
export const partsOf = (e: SchedEvent) => ((e.meta as { parts?: LecturePart[] } | undefined)?.parts ?? []);
const tokenOf = (p: LecturePart) => `${p.groupLabel}|${p.yearLevel}|${p.track ?? ''}`;
const uniq = <T,>(list: T[]) => [...new Set(list)];
const newId = () => `ev-${Math.random().toString(36).slice(2, 10)}`;
type State = { problem: Problem; placements: Placement[] };

// الشعب التي يمكن أن تحضر محاضرة (من محاضرات البرنامج نفسه).
export function groupsOf(problem: Problem): Array<{ token: string; label: string; part: LecturePart }> {
  const m = new Map<string, LecturePart>();
  for (const e of problem.events) for (const p of partsOf(e)) if (!m.has(tokenOf(p))) m.set(tokenOf(p), p);
  return [...m].map(([token, part]) => ({ token, part, label: tr('year3', { groupLabel: part.groupLabel, yearLevel: part.yearLevel, v2: part.track ? ` (${part.track})` : '' }) })).sort((a, b) => a.label.localeCompare(b.label, locale('ar')));
}

// ربط محاضرات منفصلة لتصير محاضرة واحدة: الوقت والقاعة نفسهما لكل الشعب. الموعد من أول محاضرة موزّعة بينها.
export function linkLectures({ problem, placements }: State, ids: string[]): State {
  const picked = problem.events.filter((e) => ids.includes(e.id));
  if (picked.length < 2) return { problem, placements };
  const place = placements.find((p) => ids.includes(p.eventId));
  const base = picked.find((e) => e.id === place?.eventId) ?? picked[0];
  const parts = [base, ...picked.filter((e) => e !== base)].flatMap(partsOf);
  const merged: SchedEvent = { ...base, audience: uniq(picked.flatMap((e) => e.audience)), teachers: uniq(picked.flatMap((e) => e.teachers ?? [])), size: Math.max(...picked.map((e) => e.size)), meta: { ...base.meta, parts, shared: true } };
  return {
    problem: { ...problem, events: problem.events.flatMap((e) => (e.id === base.id ? [merged] : ids.includes(e.id) ? [] : [e])) },
    placements: [...placements.filter((p) => !ids.includes(p.eventId)), ...(place ? [{ ...place, eventId: base.id }] : [])],
  };
}

// فصل محاضرة مشتركة: محاضرة مستقلة لكل شعبة في موعدها الحالي (ثم يغيّر المستخدم ما يريد).
export function splitLecture({ problem, placements }: State, id: string): State {
  const event = problem.events.find((e) => e.id === id); const place = placements.find((p) => p.eventId === id);
  if (!event) return { problem, placements };
  const byGroup = new Map<string, LecturePart[]>();
  for (const p of partsOf(event)) byGroup.set(tokenOf(p), [...(byGroup.get(tokenOf(p)) ?? []), p]);
  if (byGroup.size < 2) return { problem, placements };
  const made = [...byGroup].map(([token, parts], i) => ({
    event: { ...event, id: i ? newId() : event.id, title: parts[0].courseName, audience: [token], teachers: uniq(parts.flatMap((p) => p.teacherKeys)), meta: { ...event.meta, parts, shared: false } } as SchedEvent,
    rooms: place ? uniq(parts.map((p) => p.roomName ?? '').filter((r) => place.roomIds.includes(r))) : [],
  }));
  return {
    problem: { ...problem, events: problem.events.flatMap((e) => (e.id === id ? made.map((m) => m.event) : [e])) },
    placements: [...placements.filter((p) => p.eventId !== id), ...(place ? made.map((m) => ({ eventId: m.event.id, slotId: place.slotId, roomIds: m.rooms.length ? m.rooms : place.roomIds })) : [])],
  };
}

// محاضرة جديدة (مثل متطلب جامعة غير مطروح) لشعبة أو أكثر، تُضاف بلا موعد ليوزّعها المولّد.
export function addLecture({ problem, placements }: State, input: { courseName: string; teacher: { key: string; name: string } | null; tokens: string[]; size: number; online: boolean; category?: string }): State {
  const known = problem.events.flatMap(partsOf).find((p) => input.teacher && p.teacherKeys.length === 1 && p.teacherKeys[0] === input.teacher.key);
  const parts = groupsOf(problem).filter((g) => input.tokens.includes(g.token)).map(({ part }): LecturePart => ({ ...part, courseName: input.courseName, teacherNames: input.teacher ? [input.teacher.name] : [], teacherKeys: input.teacher ? [input.teacher.key] : [], teacherIds: known?.teacherIds ?? [], sourceRow: null, roomName: null }));
  const event: SchedEvent = { id: newId(), title: input.courseName, audience: parts.map(tokenOf), teachers: input.teacher ? [input.teacher.key] : [], size: input.online ? 0 : input.size, allowSplitRooms: true, ...(input.online ? { roomType: ONLINE_ROOM_TYPE } : {}), meta: { parts, shared: parts.length > 1, ...(input.category ? { category: input.category, categoryLabel: tr('universityRequirement') } : {}) } };
  return { problem: { ...problem, events: [event, ...problem.events] }, placements };
}
