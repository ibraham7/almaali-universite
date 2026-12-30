import { tr, trLater, trTerm, type Text } from '../i18n/index.js';
import { randomUUID } from 'node:crypto';
import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';
import { norm, repairTimeRange, teacherKey } from '../timetable/timetable-parse.js';
import { notifyUsers } from '../notifications/notify.js';
import { analyze, checkHard, reschedule, scenarios, solve } from './scheduling.engine.js';
import type { Placement, Problem, Weights } from './scheduling.types.js';
import { shownCode } from '../courses/course-code.js';

const MAX_EVENTS = 2000;
const MAX_SLOTS = 400;
const DAY_ORDER = ['السبت', 'الأحد', 'الاثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة'];
const DEFAULT_ROOM_CAPACITY = 60;
const CATEGORY_LABEL: Record<string, string> = { UNIVERSITY: 'متطلب جامعة', COLLEGE: 'متطلب كلية', PROGRAM: 'متطلب قسم/برنامج' };

export interface WorkDay { day: string; active: boolean; start: string; end: string }
export interface TimeRange { day?: string | null; from: string; to: string }
const HHMM = /^\d{2}:\d{2}$/;
const DEFAULT_WORKDAYS: WorkDay[] = DAY_ORDER.map((day) => ({ day, active: day !== 'الجمعة', start: '08:00', end: '18:00' }));
const inRange = (slot: { dayKey: string; start?: string; end?: string }, r: TimeRange) => (!r.day || r.day === slot.dayKey) && !!slot.start && !!slot.end && slot.start >= r.from && slot.end <= r.to;
const overlaps = (slot: { dayKey: string; start?: string; end?: string }, r: TimeRange) => (!r.day || r.day === slot.dayKey) && !!slot.start && !!slot.end && slot.start < r.to && slot.end > r.from;

const mins = (t: string) => { const [h, m] = t.split(':').map(Number); return h * 60 + (m || 0); };
// قاعات افتراضية: اجتماع أكثر من محاضرة فيها في الوقت نفسه ليس تعارضاً.
const VIRTUAL_ROOM_TYPE = 'عن بعد';
const isVirtualRoom = (name: string) => /اونلاين|اون لاين|عن بعد|online|zoom|teams|تيمز|زوم/.test(norm(name));
// أسماء محاضرين فارغة أو مؤقتة («غير محدد»، «د.»…) لا تمثل شخصاً، فلا يُبنى عليها تعارض محاضر.
const PLACEHOLDER_TEACHERS = new Set(['غير محدد', 'لم يحدد', 'غير معروف', 'شاغر', 'لاحقا', 'يحدد لاحقا', 'محاضر', 'مدرس', 'دكتور', 'tba', 'na'].map(norm));
const realTeacherKeys = (names: string[]) => [...new Set(names.map(teacherKey).filter((k) => /\p{L}/u.test(k) && !PLACEHOLDER_TEACHERS.has(k)))];

interface EntryMeta { groupLabel: string; collegeId: string | null; departmentId: string | null; yearLevel: number; track: string | null; courseName: string; teacherNames: string[]; teacherKeys: string[]; teacherIds: string[]; sourceRow: number | null; roomName?: string | null }

@Injectable()
export class SchedulingService {
  constructor(private readonly prisma: PrismaService) {}

  private check(problem: Problem | undefined): Problem {
    if (!problem || !Array.isArray(problem.slots) || !Array.isArray(problem.rooms) || !Array.isArray(problem.events)) throw new BadRequestException(tr('academic:theProblemDataIsNotValidSlots'));
    if (problem.events.length > MAX_EVENTS || problem.slots.length > MAX_SLOTS) throw new BadRequestException(tr('academic:theProblemIsLargerThanAllowed'));
    return problem;
  }

  solve(body: { problem?: Problem; seed?: number; restarts?: number; locked?: Placement[] }) {
    const problem = this.check(body.problem);
    return solve(problem, { seed: body.seed, restarts: Math.min(body.restarts ?? 6, 20), locked: body.locked });
  }

  scenarios(body: { problem?: Problem; variants?: Array<{ name: string; seed?: number; weights?: Partial<Weights> }>; locked?: Placement[] }) {
    const problem = this.check(body.problem);
    // بذرة جديدة في كل مرة: ضغط «ولّد» مرة أخرى يعطي سيناريوهات جديدة لا نفس النتائج.
    const b = Math.floor(Math.random() * 90000) + 1;
    const variants = (body.variants?.length ? body.variants : [{ name: 'متوازن', seed: b }, { name: 'أقل فراغات', seed: b + 1, weights: { gaps: 8 } }, { name: 'توزيع الأيام', seed: b + 2, weights: { balance: 6 } }, { name: 'تخفيف حمل المحاضرين', seed: b + 3, weights: { teacherLoad: 6 } }]).slice(0, 6);
    return scenarios(problem, variants, { locked: body.locked, restarts: 3 });
  }

  analyze(body: { problem?: Problem; placements?: Placement[] }) {
    return analyze(this.check(body.problem), body.placements ?? []);
  }

  reschedule(body: { problem?: Problem; placements?: Placement[]; changeIds?: string[] }) {
    return reschedule(this.check(body.problem), body.placements ?? [], body.changeIds ?? []);
  }

  /* ---------- إعدادات أيام وساعات الدوام + توافر المحاضرين ---------- */

  async getConfig(): Promise<{ workDays: WorkDay[] }> {
    const row = await this.prisma.schedulingConfig.findUnique({ where: { id: 'default' } });
    const saved = (row?.workDays as unknown as WorkDay[] | undefined) ?? [];
    return { workDays: DAY_ORDER.map((day) => saved.find((w) => w.day === day) ?? DEFAULT_WORKDAYS.find((w) => w.day === day)!) };
  }

  async saveConfig(userId: string, body: { workDays?: WorkDay[] }) {
    const list = body.workDays ?? [];
    const clean: WorkDay[] = [];
    for (const day of DAY_ORDER) {
      const w = list.find((x) => x.day === day);
      if (!w) throw new BadRequestException(tr('academic:dayIsMissing', { day: trTerm(day) }));
      if (!HHMM.test(w.start) || !HHMM.test(w.end) || w.start >= w.end) throw new BadRequestException(tr('academic:theHoursOfDayAreNotValid', { day: trTerm(day) }));
      clean.push({ day, active: !!w.active, start: w.start, end: w.end });
    }
    if (!clean.some((w) => w.active)) throw new BadRequestException(tr('academic:activateAtLeastOneDay'));
    await this.prisma.schedulingConfig.upsert({ where: { id: 'default' }, create: { id: 'default', workDays: clean as never, updatedById: userId }, update: { workDays: clean as never, updatedById: userId } });
    return this.getConfig();
  }

  private cleanRanges(list: unknown, allowDay = true): TimeRange[] {
    if (!Array.isArray(list)) return [];
    return list.slice(0, 60).map((r: TimeRange) => {
      if (!HHMM.test(r?.from) || !HHMM.test(r?.to) || r.from >= r.to) throw new BadRequestException(tr('academic:theTimeRangeIsNotValidFrom'));
      const day = allowDay && r.day ? String(r.day) : null;
      if (day && !DAY_ORDER.includes(day)) throw new BadRequestException(tr('academic:unknownDay'));
      return { day, from: r.from, to: r.to };
    });
  }

  listAvailability() { return this.prisma.teacherAvailability.findMany({ orderBy: { teacherName: 'asc' } }); }

  // أسماء المحاضرين الموجودين في البرنامج الفعّال (لاختيارهم عند إدخال التوافر).
  async teachersInActive() {
    const batch = await this.prisma.timetableBatch.findFirst({ where: { isActive: true }, orderBy: { createdAt: 'desc' }, include: { entries: { select: { teacherNames: true } } } });
    const m = new Map<string, string>();
    for (const e of batch?.entries ?? []) for (const n of e.teacherNames) m.set(teacherKey(n), n);
    return [...m.entries()].map(([key, name]) => ({ key, name })).sort((a, b) => a.name.localeCompare(b.name, 'ar'));
  }

  async saveAvailability(userId: string, body: { teacherName?: string; teacherKey?: string; availableDays?: string[]; preferredDays?: string[]; availableTimes?: TimeRange[]; preferredTimes?: TimeRange[]; blockedTimes?: TimeRange[]; note?: string | null }, own?: { teacherId: string; teacherName: string }) {
    // own: المدرّس يُدخل توافره بنفسه (اسمه ومعرّفه من حسابه لا من الطلب).
    const name = (own?.teacherName ?? body.teacherName ?? '').trim();
    if (!name) throw new BadRequestException(tr('academic:theLecturerNameIsRequired'));
    const key = (own ? '' : body.teacherKey?.trim()) || teacherKey(name);
    const days = (l?: string[]) => [...new Set((l ?? []).filter((d) => DAY_ORDER.includes(d)))];
    const data = { teacherName: name, availableDays: days(body.availableDays), preferredDays: days(body.preferredDays), availableTimes: this.cleanRanges(body.availableTimes) as never, preferredTimes: this.cleanRanges(body.preferredTimes) as never, blockedTimes: this.cleanRanges(body.blockedTimes) as never, note: body.note?.trim().slice(0, 500) || null, updatedById: userId, source: own ? 'TEACHER' : 'ADMIN', ...(own ? { teacherId: own.teacherId, userId } : {}) };
    return this.prisma.teacherAvailability.upsert({ where: { teacherKey: key }, create: { teacherKey: key, ...data }, update: data });
  }

  myAvailability(teacherName: string) { return this.prisma.teacherAvailability.findUnique({ where: { teacherKey: teacherKey(teacherName) } }); }

  async removeAvailability(id: string) { await this.prisma.teacherAvailability.delete({ where: { id } }); return { ok: true }; }

  // مسألة جاهزة مبنية على البرنامج المنشور الحالي (نقطة انطلاق «بالاعتماد على فصل سابق»).
  async lecturesFromActiveBatch() {
    const batch = await this.prisma.timetableBatch.findFirst({ where: { isActive: true }, orderBy: { createdAt: 'desc' }, include: { entries: true } });
    if (!batch) throw new BadRequestException(tr('academic:thereIsNoPublishedWeeklyScheduleTo'));
    const cfg = (await this.getConfig()).workDays;
    const cfgSaved = !!(await this.prisma.schedulingConfig.findUnique({ where: { id: 'default' }, select: { id: true } }));
    const cfgOf = new Map(cfg.map((w) => [w.day, w]));
    const used = new Set(batch.entries.map((e) => e.day));
    const dayKeys = DAY_ORDER.filter((d) => cfgOf.get(d)?.active || used.has(d));
    // المحاضرة الواحدة (مشتركة بين عدة شعب/أقسام) تُكتب في الملف مكرّرة في كتلة كل شعبة، وقد يختلف إملاء اسمها أو قائمة محاضريها.
    // ندمج قيدين في محاضرة واحدة إذا تداخل وقتهما في اليوم نفسه و: (المقرر نفسه + محاضر مشترك أو القاعة نفسها) أو (محاضر مشترك + القاعة نفسها)،
    // أو المقرر نفسه في البداية نفسها وأحدهما بلا محاضر. غير ذلك محاضرتان مستقلتان ويُفحص تعارضهما.
    const items = batch.entries.map((e) => ({ e, ...repairTimeRange(e.startTime, e.endTime), tks: realTeacherKeys(e.teacherNames), course: norm(e.courseName), room: e.roomName?.trim() || null }));
    const parent = items.map((_, k) => k);
    const find = (k: number): number => (parent[k] === k ? k : (parent[k] = find(parent[k])));
    const byDay = new Map<string, number[]>();
    items.forEach((x, k) => byDay.set(x.e.day, [...(byDay.get(x.e.day) ?? []), k]));
    for (const list of byDay.values()) for (let a = 0; a < list.length; a += 1) for (let b = a + 1; b < list.length; b += 1) {
      const x = items[list[a]], y = items[list[b]];
      if (!(x.start < y.end && y.start < x.end)) continue;
      // ما رُبط أو فُصل يدوياً في المولّد يتقدّم على التخمين.
      if (x.e.sharedKey && y.e.sharedKey) { if (x.e.sharedKey === y.e.sharedKey) parent[find(list[a])] = find(list[b]); continue; }
      const sameCourse = x.course === y.course;
      const sharesTeacher = x.tks.some((t) => y.tks.includes(t));
      const sameRoom = !!x.room && x.room === y.room && !isVirtualRoom(x.room);
      if ((sameCourse && (sharesTeacher || sameRoom)) || (sharesTeacher && sameRoom) || (sameCourse && x.start === y.start && (!x.tks.length || !y.tks.length))) parent[find(list[a])] = find(list[b]);
    }
    const clusters = new Map<number, typeof items>();
    items.forEach((x, k) => { const r = find(k); clusters.set(r, [...(clusters.get(r) ?? []), x]); });
    // شبكة الأوقات: اتحاد كل الفترات المستعملة، تُطبَّق على كل يوم دوام (حتى الأيام التي لا محاضرات فيها اليوم).
    const grid: Array<{ start: string; end: string }> = [];
    for (const x of items) if (!grid.some((g) => g.start === x.start && g.end === x.end)) grid.push({ start: x.start, end: x.end });
    grid.sort((a, b) => a.start.localeCompare(b.start) || a.end.localeCompare(b.end));
    // ساعات الدوام غير المحفوظة صراحةً تتسع لساعات البرنامج المنشور، كي لا تُعدّ محاضراته الأصلية «خارج الدوام».
    const firstStart = grid.reduce((m, g) => (g.start < m ? g.start : m), '23:59'), lastEnd = grid.reduce((m, g) => (g.end > m ? g.end : m), '00:00');
    const hoursOf = (w: WorkDay) => (cfgSaved ? w : { ...w, start: firstStart < w.start ? firstStart : w.start, end: lastEnd > w.end ? lastEnd : w.end });
    const slots = dayKeys.flatMap((day) => { const w = hoursOf(cfgOf.get(day)!); return grid.map((g, order) => ({ id: `${day}|${g.start}-${g.end}`, dayKey: day, order, label: `${g.start}–${g.end}`, start: g.start, end: g.end, offHours: (cfgSaved && !w.active) || g.start < w.start || g.end > w.end })); });
    const classrooms = await this.prisma.classroom.findMany({ select: { name: true, capacity: true, roomType: true, features: true } });
    const cr = new Map(classrooms.map((c) => [c.name.trim(), c]));
    const roomNames = [...new Set(items.map((x) => x.room).filter((r): r is string => !!r))];
    const rooms: Problem['rooms'] = roomNames.map((name) => (isVirtualRoom(name)
      ? { id: name, name, capacity: 100000, type: VIRTUAL_ROOM_TYPE, shared: true }
      : { id: name, name, capacity: cr.get(name)?.capacity ?? DEFAULT_ROOM_CAPACITY, type: cr.get(name)?.roomType ?? undefined, features: cr.get(name)?.features ?? [] }));
    const roomById = new Map(rooms.map((r) => [r.id, r]));
    // نوع المقرر (جامعة/كلية/قسم) من الخطة الدراسية، بمطابقة الاسم.
    const catRows = await this.prisma.studyPlanCurriculumCourse.findMany({ select: { category: true, course: { select: { nameAr: true } } } });
    const catOf = new Map<string, string>();
    for (const c of catRows) { const n = c.course.nameAr.trim(); if (!catOf.has(n)) catOf.set(n, c.category); }
    // جمهور على مستوى الكلية (بلا قسم) يشمل شعب أقسامها في السنة نفسها (وفي المسار نفسه إن كان له مسار).
    // لا يشمل شعبة أخرى مربوطة بالكلية أيضاً: كل كتلة في الملف شعبة طلاب مستقلة، ومسارات السنة نفسها (نفس عام/نفس تربوي…) لا تتعارض فيما بينها.
    const tokenOf = (e: { groupLabel: string; yearLevel: number; track: string | null }) => `${e.groupLabel}|${e.yearLevel}|${e.track ?? ''}`;
    const tokenInfo = new Map<string, { collegeId: string | null; departmentId: string | null; yearLevel: number; track: string | null }>();
    for (const e of batch.entries) tokenInfo.set(tokenOf(e), { collegeId: e.collegeId, departmentId: e.departmentId, yearLevel: e.yearLevel, track: e.track?.trim() || null });
    const audienceCovers: Record<string, string[]> = {};
    for (const [tok, info] of tokenInfo) {
      if (!info.collegeId || info.departmentId) continue;
      const subs = [...tokenInfo].filter(([t, o]) => t !== tok && !!o.departmentId && o.collegeId === info.collegeId && o.yearLevel === info.yearLevel && (!info.track || o.track === info.track)).map(([t]) => t);
      if (subs.length) audienceCovers[tok] = [tok, ...subs];
    }
    const events: Problem['events'] = []; const placements: Placement[] = [];
    let i = 0;
    for (const parts of clusters.values()) {
      i += 1; const id = `ev${i}`;
      // وقت المحاضرة المدمجة: أطول جزء (يغطي البقية عادةً).
      const main = parts.reduce((m, x) => (mins(x.end) - mins(x.start) > mins(m.end) - mins(m.start) ? x : m));
      const title = main.e.courseName;
      const audience = [...new Set(parts.map((x) => tokenOf(x.e)))];
      const teachers = [...new Set(parts.flatMap((x) => x.tks))];
      const roomIds = [...new Set(parts.map((x) => x.room).filter((r): r is string => !!r))];
      const physical = roomIds.filter((r) => !roomById.get(r)?.shared);
      const online = roomIds.length > 0 && physical.length === 0;
      // عدد الطلاب غير معروف من الملف: نقدّره بـ40 لكل قاعة دون تجاوز سعة القاعات التي استُعملت فعلاً، كي لا تظهر المحاضرة الأصلية «أكبر من قاعتها».
      const capUsed = physical.reduce((a, r) => a + (roomById.get(r)?.capacity ?? 0), 0);
      const size = physical.length ? Math.max(1, Math.min(40 * physical.length, capUsed)) : 0;
      const category = catOf.get(title.trim());
      events.push({ id, title, audience, teachers, size, allowSplitRooms: true, ...(online ? { roomType: VIRTUAL_ROOM_TYPE } : {}), meta: { parts: parts.map((x) => ({ groupLabel: x.e.groupLabel, collegeId: x.e.collegeId, departmentId: x.e.departmentId, yearLevel: x.e.yearLevel, track: x.e.track, courseName: x.e.courseName, teacherNames: x.e.teacherNames, teacherKeys: x.tks, teacherIds: x.e.teacherIds, sourceRow: x.e.sourceRow, roomName: x.e.roomName } satisfies EntryMeta)), category: category ?? null, categoryLabel: category ? CATEGORY_LABEL[category] : null, shared: audience.length > 1 } });
      placements.push({ eventId: id, slotId: `${main.e.day}|${main.start}-${main.end}`, roomIds });
    }
    // حد المحاضرات اليومي للشعبة لا يقلّ عمّا في البرنامج الأصلي (وإلا ظهر البرنامج الصحيح مخالفاً).
    const perDay = new Map<string, number>();
    const evById = new Map(events.map((e) => [e.id, e]));
    for (const pl of placements) {
      const ev = evById.get(pl.eventId)!; const day = pl.slotId.split('|')[0];
      for (const a of new Set(ev.audience.flatMap((x) => audienceCovers[x] ?? [x]))) perDay.set(`${a}|${day}`, (perDay.get(`${a}|${day}`) ?? 0) + 1);
    }
    const maxPerDayAudience = Math.max(5, ...perDay.values());
    const rules = await this.constraintRules(slots, events);
    const problem: Problem = { slots, rooms, events, rules: { maxPerDayAudience, ...rules }, audienceCovers };
    return { termLabel: batch.termLabel, problem, current: placements, report: analyze(problem, placements), workDays: cfg };
  }

  // تغطية متطلبات الجامعة: كل مقرر «متطلب جامعة» في الخطط المعتمدة، وأي كليات تدرّسه في البرنامج الحالي وأيها لا.
  // الخطة لا تحدد فصل كل متطلب، فالنتيجة تنبيه للمراجعة لا مخالفة.
  async universityCoverage(body: { events?: Problem['events'] }) {
    const events = Array.isArray(body.events) ? body.events.slice(0, MAX_EVENTS) : [];
    const [rows, colleges] = await Promise.all([
      this.prisma.studyPlanCurriculumCourse.findMany({ where: { category: 'UNIVERSITY', studyPlan: { status: 'APPROVED', program: { isActive: true } } }, select: { requirement: true, course: { select: { nameAr: true } }, studyPlan: { select: { program: { select: { id: true, collegeId: true, department: { select: { collegeId: true } } } } } } } }),
      this.prisma.college.findMany({ select: { id: true, nameAr: true } }),
    ]);
    const nameOf = new Map(colleges.map((c) => [c.id, c.nameAr]));
    const taught = new Map<string, EntryMeta[]>();
    for (const e of events) for (const p of ((e.meta as { parts?: EntryMeta[] } | undefined)?.parts ?? [])) { const k = norm(p.courseName ?? e.title); taught.set(k, [...(taught.get(k) ?? []), p]); }
    const courses = new Map<string, { name: string; mandatory: boolean; programs: Set<string>; colleges: Set<string> }>();
    for (const r of rows) {
      const name = r.course.nameAr.trim(); const c = courses.get(norm(name)) ?? { name, mandatory: false, programs: new Set<string>(), colleges: new Set<string>() };
      const prog = r.studyPlan.program; const college = prog.collegeId ?? prog.department?.collegeId;
      c.programs.add(prog.id); if (college) c.colleges.add(college); if (r.requirement === 'MANDATORY') c.mandatory = true;
      courses.set(norm(name), c);
    }
    return [...courses].map(([key, c]) => {
      const parts = taught.get(key) ?? [];
      const list = [...c.colleges].filter((x) => nameOf.has(x)).map((x) => ({ id: x, name: nameOf.get(x)!, groups: [...new Set(parts.filter((p) => p.collegeId === x).map((p) => `${p.groupLabel} — السنة ${p.yearLevel}`))] })).sort((a, b) => a.name.localeCompare(b.name, 'ar'));
      return { name: c.name, mandatory: c.mandatory, programs: c.programs.size, lectures: parts.length, colleges: list, missing: list.filter((x) => !x.groups.length).length };
    }).sort((a, b) => Number(b.mandatory) - Number(a.mandatory) || b.missing - a.missing || a.name.localeCompare(b.name, 'ar'));
  }

  // يحوّل توافر المحاضرين المحفوظ إلى قيود (غير متاح) وتفضيلات (أيام/أوقات) على فترات المسألة.
  private async constraintRules(slots: Problem['slots'], events: Problem['events']): Promise<Pick<NonNullable<Problem['rules']>, 'unavailable' | 'preferredDays' | 'preferredSlots'>> {
    const keys = [...new Set(events.flatMap((e) => e.teachers ?? []))];
    const rows = await this.prisma.teacherAvailability.findMany({ where: { teacherKey: { in: keys } } });
    const unavailable: Record<string, string[]> = {}; const preferredDays: Record<string, string[]> = {}; const preferredSlots: Record<string, string[]> = {};
    for (const r of rows) {
      const avail = (r.availableTimes as unknown as TimeRange[]) ?? [];
      const blocked = (r.blockedTimes as unknown as TimeRange[]) ?? [];
      const pt = (r.preferredTimes as unknown as TimeRange[]) ?? [];
      const bad = slots.filter((s) => (r.availableDays.length && !r.availableDays.includes(s.dayKey)) || (avail.length && !avail.some((a) => inRange(s, a))) || blocked.some((b) => overlaps(s, b))).map((s) => s.id);
      if (bad.length) unavailable[r.teacherKey] = bad;
      if (r.preferredDays.length) preferredDays[r.teacherKey] = r.preferredDays;
      if (pt.length) preferredSlots[r.teacherKey] = slots.filter((s) => pt.some((a) => inRange(s, a))).map((s) => s.id);
    }
    return { unavailable, preferredDays, preferredSlots };
  }

  /* ---------- القاعات (نوع وتجهيزات لمحرك الجدولة) ---------- */

  rooms() { return this.prisma.classroom.findMany({ orderBy: { name: 'asc' }, select: { id: true, name: true, capacity: true, examCapacity: true, roomType: true, features: true } }); }

  async saveRoom(id: string | null, body: { name?: string; capacity?: number | null; examCapacity?: number | null; roomType?: string | null; features?: string[] }) {
    const name = (body.name ?? '').trim();
    if (!name || name.length > 60) throw new BadRequestException(tr('common:theRoomNameIsRequiredUpTo'));
    if (body.capacity != null && (!Number.isInteger(body.capacity) || body.capacity < 1 || body.capacity > 2000)) throw new BadRequestException(tr('common:theCapacityMustBeAWholeNumber'));
    if (body.examCapacity != null && (!Number.isInteger(body.examCapacity) || body.examCapacity < 1 || body.examCapacity > 2000)) throw new BadRequestException(tr('academic:theExamCapacityMustBeAWhole'));
    const data = { name, capacity: body.capacity ?? null, examCapacity: body.examCapacity ?? null, roomType: body.roomType?.trim() || null, features: (body.features ?? []).map((f) => f.trim()).filter(Boolean).slice(0, 20) };
    return id ? this.prisma.classroom.update({ where: { id }, data }) : this.prisma.classroom.create({ data });
  }

  /* ---------- السيناريوهات المحفوظة ---------- */

  listScenarios(kind?: string) {
    return this.prisma.schedulingScenario.findMany({ where: kind === 'LECTURES' || kind === 'EXAMS' ? { kind } : {}, orderBy: { updatedAt: 'desc' }, select: { id: true, kind: true, name: true, status: true, semesterId: true, report: true, createdAt: true, updatedAt: true, publishedAt: true } });
  }

  async getScenario(id: string) {
    const row = await this.prisma.schedulingScenario.findUnique({ where: { id } });
    if (!row) throw new NotFoundException(tr('academic:theScenarioDoesNotExist'));
    return row;
  }

  async saveScenario(userId: string, body: { kind?: 'LECTURES' | 'EXAMS'; name?: string; semesterId?: string | null; problem?: Problem; placements?: Placement[] }) {
    const problem = this.check(body.problem);
    if (body.kind !== 'LECTURES' && body.kind !== 'EXAMS') throw new BadRequestException(tr('academic:theScenarioTypeIsNotValid'));
    const name = (body.name ?? '').trim();
    if (!name) throw new BadRequestException(tr('academic:theScenarioNameIsRequired'));
    const placements = body.placements ?? [];
    return this.prisma.schedulingScenario.create({ data: { kind: body.kind, name, semesterId: body.semesterId ?? null, problem: problem as never, placements: placements as never, report: analyze(problem, placements) as never, createdById: userId } });
  }

  // تعديل يدوي: نحفظ التوزيع الجديد ونُعيد تقرير التعارضات. المنشور لا يُعدَّل.
  async updatePlacements(id: string, body: { placements?: Placement[]; name?: string; rules?: Problem['rules']; events?: Problem['events'] }) {
    const row = await this.getScenario(id);
    if (row.status === 'PUBLISHED') throw new ConflictException(tr('academic:theScenarioIsPublishedCreateACopy'));
    const problem = row.problem as unknown as Problem;
    if (body.rules) problem.rules = body.rules;
    // ربط المحاضرات وفصلها وإضافتها يغيّر قائمة المحاضرات نفسها لا توزيعها فقط.
    if (body.events) { problem.events = body.events; this.check(problem); }
    const placements = body.placements ?? (row.placements as unknown as Placement[]);
    return this.prisma.schedulingScenario.update({ where: { id }, data: { placements: placements as never, problem: problem as never, report: analyze(problem, placements) as never, ...(body.name?.trim() ? { name: body.name.trim() } : {}) } });
  }

  async removeScenario(id: string) {
    const row = await this.getScenario(id);
    if (row.status === 'PUBLISHED') throw new ConflictException(tr('academic:aPublishedScenarioCannotBeDeleted'));
    await this.prisma.schedulingScenario.delete({ where: { id } });
    return { ok: true };
  }

  /* ---------- نشر برنامج المحاضرات: يصير البرنامج الفعّال الذي يراه الطلاب والمدرسون ---------- */

  async publishLectures(id: string, userId: string, force = false) {
    const row = await this.getScenario(id);
    if (row.kind !== 'LECTURES') throw new BadRequestException(tr('academic:thisIsNotALectureScenario'));
    const problem = row.problem as unknown as Problem;
    const placements = row.placements as unknown as Placement[];
    const report = analyze(problem, placements);
    if (!force && (report.hard.length || report.unplaced.length)) throw new ConflictException(tr('academic:conflictsLengthUnplacedLecturesLength1ResolveThem', { length: report.hard.length, length1: report.unplaced.length }));
    const slotOf = new Map(problem.slots.map((s) => [s.id, s]));
    const evOf = new Map(problem.events.map((e) => [e.id, e]));
    const entries: Array<Record<string, unknown>> = [];
    for (const pl of placements) {
      const ev = evOf.get(pl.eventId); const slot = slotOf.get(pl.slotId);
      if (!ev || !slot || !slot.start || !slot.end) continue;
      const parts = ((ev.meta as { parts?: EntryMeta[] } | undefined)?.parts) ?? [];
      const sharedKey = randomUUID();
      for (const part of parts) entries.push({ sharedKey, groupLabel: part.groupLabel, collegeId: part.collegeId, departmentId: part.departmentId, yearLevel: part.yearLevel, track: part.track, courseName: part.courseName, teacherNames: part.teacherNames, teacherKeys: part.teacherNames.map(teacherKey), teacherIds: part.teacherIds, roomName: (part.roomName && pl.roomIds.includes(part.roomName) ? part.roomName : pl.roomIds[0]) ?? null, day: slot.dayKey, slot: slot.order + 1, startTime: slot.start, endTime: slot.end, sourceRow: part.sourceRow });
    }
    if (!entries.length) throw new BadRequestException(tr('academic:thereAreNoLecturesToPublish'));
    await this.prisma.$transaction(async (tx) => {
      await tx.timetableBatch.updateMany({ where: { isActive: true }, data: { isActive: false } });
      await tx.timetableBatch.create({ data: { termLabel: row.name, sourceName: 'محرك الجدولة', isActive: true, createdById: userId, entries: { create: entries as never } } });
      await tx.schedulingScenario.update({ where: { id }, data: { status: 'PUBLISHED', publishedAt: new Date() } });
    });
    return { published: entries.length };
  }

  /* ---------- البرنامج الامتحاني ---------- */

  async semesters() {
    return this.prisma.semester.findMany({ select: { id: true, nameAr: true, academicYear: { select: { nameAr: true } } }, orderBy: { createdAt: 'desc' } });
  }

  // يبني مسألة الامتحانات من تسجيلات الفصل: كل مقرر امتحان واحد، وجمهوره طلابه المسجّلون فعلاً.
  async examsProblem(body: { semesterId?: string; dates?: string[]; periods?: Array<{ start: string; end: string }>; title?: string; minDaysBetween?: number; maxPerDay?: number }) {
    if (!body.semesterId) throw new BadRequestException(tr('common:chooseTheSemester'));
    const dates = [...new Set((body.dates ?? []).filter((d) => /^\d{4}-\d{2}-\d{2}$/.test(d)))].sort();
    const periods = (body.periods ?? []).filter((p) => /^\d{2}:\d{2}$/.test(p.start) && /^\d{2}:\d{2}$/.test(p.end));
    if (!dates.length || !periods.length) throw new BadRequestException(tr('academic:setTheExamDaysDatesAndTime'));
    const title = (body.title ?? 'نهائي').trim();
    const items = await this.prisma.enrollmentItem.findMany({
      where: { status: 'ACTIVE', section: { semesterId: body.semesterId }, enrollment: { status: { in: ['APPROVED', 'CONFIRMED'] } } },
      select: { courseId: true, course: { select: { code: true, nameAr: true } }, enrollment: { select: { studentId: true } } },
    });
    const byCourse = new Map<string, { code: string; name: string; students: Set<string> }>();
    for (const i of items) {
      const c = byCourse.get(i.courseId) ?? { code: i.course.code, name: i.course.nameAr, students: new Set<string>() };
      c.students.add(i.enrollment.studentId); byCourse.set(i.courseId, c);
    }
    if (!byCourse.size) throw new BadRequestException(tr('academic:thereAreNoApprovedRegistrationsInThis'));
    const classrooms = await this.prisma.classroom.findMany({ where: { OR: [{ capacity: { not: null } }, { examCapacity: { not: null } }] }, select: { id: true, name: true, capacity: true, examCapacity: true, roomType: true, features: true } });
    if (!classrooms.length) throw new BadRequestException(tr('academic:addRoomsWithTheirCapacitiesFirst'));
    const slots = dates.flatMap((d) => periods.map((p, order) => ({ id: `${d}|${p.start}-${p.end}`, dayKey: d, order, label: `${d} ${p.start}–${p.end}`, start: p.start, end: p.end })));
    const events = [...byCourse.entries()].map(([courseId, c]) => ({ id: courseId, title: [shownCode(c.code), c.name].filter(Boolean).join(' '), audience: [...c.students], size: c.students.size, allowSplitRooms: true, meta: { courseId, title } }));
    const problem: Problem = {
      slots, rooms: classrooms.map((r) => ({ id: r.id, name: r.name, capacity: r.examCapacity ?? r.capacity ?? 0, type: r.roomType ?? undefined, features: r.features })), events,
      rules: { dayOrder: dates, maxPerDayAudience: Math.max(1, Math.min(body.maxPerDay ?? 1, 5)), minDaysBetweenAudience: Math.max(0, Math.min(body.minDaysBetween ?? 0, 5)) || undefined },
    };
    return { problem, report: analyze(problem, []) };
  }

  // تطبيق سيناريو امتحانات: ينشئ/يحدّث جلسات الامتحان (مسودة) وقاعاتها. التوزيع على المقاعد والنشر يتمان من صفحة جدول الامتحانات.
  // أي جلسة منشورة تغيّر موعدها أو قاعاتها تعود مسودة ويُشعَر طلابها بالتغيير.
  async applyExams(id: string, userId: string, force = false) {
    const row = await this.getScenario(id);
    if (row.kind !== 'EXAMS' || !row.semesterId) throw new BadRequestException(tr('academic:thisIsNotAnExamScenarioFor'));
    const problem = row.problem as unknown as Problem; const placements = row.placements as unknown as Placement[];
    const report = analyze(problem, placements);
    if (!force && (report.hard.length || report.unplaced.length)) throw new ConflictException(tr('academic:conflictsLengthUnplacedExamsLength1', { length: report.hard.length, length1: report.unplaced.length }));
    const slotOf = new Map(problem.slots.map((s) => [s.id, s]));
    const evOf = new Map(problem.events.map((e) => [e.id, e]));
    let created = 0, updated = 0, notified = 0;
    for (const pl of placements) {
      const ev = evOf.get(pl.eventId); const slot = slotOf.get(pl.slotId); const m = ev?.meta as { courseId?: string; title?: string } | undefined;
      if (!ev || !slot?.start || !slot.end || !m?.courseId) continue;
      const title = m.title ?? 'نهائي';
      const date = new Date(`${slot.dayKey}T00:00:00.000Z`);
      const existing = await this.prisma.examSession.findUnique({ where: { courseId_semesterId_title: { courseId: m.courseId, semesterId: row.semesterId, title } }, include: { rooms: true } });
      const sameRooms = existing && existing.rooms.length === pl.roomIds.length && existing.rooms.every((r) => pl.roomIds.includes(r.classroomId));
      const changed = !existing || existing.date.toISOString().slice(0, 10) !== slot.dayKey || existing.startTime !== slot.start || existing.endTime !== slot.end || !sameRooms;
      if (existing && !changed && existing.status !== 'CANCELLED') continue;
      const session = await this.prisma.$transaction(async (tx) => {
        const s = existing
          ? await tx.examSession.update({ where: { id: existing.id }, data: { date, startTime: slot.start!, endTime: slot.end!, status: 'DRAFT', publishedAt: null } })
          : await tx.examSession.create({ data: { courseId: m.courseId!, semesterId: row.semesterId!, title, date, startTime: slot.start!, endTime: slot.end!, createdById: userId } });
        await tx.examSessionRoom.deleteMany({ where: { sessionId: s.id } });
        await tx.examSeat.deleteMany({ where: { sessionId: s.id } });
        await tx.examSessionRoom.createMany({ data: pl.roomIds.map((classroomId) => ({ sessionId: s.id, classroomId })) });
        return s;
      });
      existing ? (updated += 1) : (created += 1);
      if (existing?.status === 'PUBLISHED') notified += await this.notifyCourseStudents(m.courseId, row.semesterId, trLater('academic:theExamDateOfTitleHasChanged', { title: ev.title }), trLater('academic:newDateDaykeyFromStartToEnd', { dayKey: slot.dayKey, start: slot.start, end: slot.end }));
      void session;
    }
    await this.prisma.schedulingScenario.update({ where: { id }, data: { status: 'PUBLISHED', publishedAt: new Date() } });
    return { created, updated, notified };
  }

  private async notifyCourseStudents(courseId: string, semesterId: string, title: Text, body: Text): Promise<number> {
    const items = await this.prisma.enrollmentItem.findMany({ where: { courseId, status: 'ACTIVE', section: { semesterId }, enrollment: { status: { in: ['APPROVED', 'CONFIRMED'] } } }, select: { enrollment: { select: { student: { select: { userId: true } } } } } });
    const ids = [...new Set(items.map((i) => i.enrollment.student.userId).filter((x): x is string => !!x))];
    await notifyUsers(this.prisma, ids, { kind: 'EXAM_SCHEDULE_CHANGED', title, body, link: '/student/exam-card' });
    return ids.length;
  }

  // تغيير طارئ يدوي: إشعار الطلاب المتأثرين بمقرر محدد برسالة مخصصة.
  async notifyExamChange(body: { courseId?: string; semesterId?: string; message?: string }) {
    if (!body.courseId || !body.semesterId || !body.message?.trim()) throw new BadRequestException(tr('academic:theCourseTheSemesterAndTheMessage'));
    const course = await this.prisma.course.findUnique({ where: { id: body.courseId }, select: { nameAr: true } });
    return { notified: await this.notifyCourseStudents(body.courseId, body.semesterId, trLater('academic:examAlertV0', { v0: course?.nameAr ?? '' }), body.message.trim().slice(0, 500)) };
  }

  conflictsOf(problem: Problem, placements: Placement[]) { return checkHard(problem, placements); }
}
