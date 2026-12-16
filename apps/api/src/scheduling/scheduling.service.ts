import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';
import { teacherKey } from '../timetable/timetable-parse.js';
import { notifyUsers } from '../notifications/notify.js';
import { analyze, checkHard, reschedule, scenarios, solve } from './scheduling.engine.js';
import type { Placement, Problem, Weights } from './scheduling.types.js';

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

interface EntryMeta { groupLabel: string; collegeId: string | null; departmentId: string | null; yearLevel: number; track: string | null; courseName: string; teacherNames: string[]; teacherKeys: string[]; teacherIds: string[]; sourceRow: number | null; roomName?: string | null }

@Injectable()
export class SchedulingService {
  constructor(private readonly prisma: PrismaService) {}

  private check(problem: Problem | undefined): Problem {
    if (!problem || !Array.isArray(problem.slots) || !Array.isArray(problem.rooms) || !Array.isArray(problem.events)) throw new BadRequestException('بيانات المسألة غير صالحة (slots / rooms / events).');
    if (problem.events.length > MAX_EVENTS || problem.slots.length > MAX_SLOTS) throw new BadRequestException('حجم المسألة أكبر من المسموح.');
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
      if (!w) throw new BadRequestException(`يوم ${day} مفقود.`);
      if (!HHMM.test(w.start) || !HHMM.test(w.end) || w.start >= w.end) throw new BadRequestException(`ساعات ${day} غير صالحة (البداية قبل النهاية بصيغة HH:MM).`);
      clean.push({ day, active: !!w.active, start: w.start, end: w.end });
    }
    if (!clean.some((w) => w.active)) throw new BadRequestException('فعّل يوماً واحداً على الأقل.');
    await this.prisma.schedulingConfig.upsert({ where: { id: 'default' }, create: { id: 'default', workDays: clean as never, updatedById: userId }, update: { workDays: clean as never, updatedById: userId } });
    return this.getConfig();
  }

  private cleanRanges(list: unknown, allowDay = true): TimeRange[] {
    if (!Array.isArray(list)) return [];
    return list.slice(0, 60).map((r: TimeRange) => {
      if (!HHMM.test(r?.from) || !HHMM.test(r?.to) || r.from >= r.to) throw new BadRequestException('نطاق وقت غير صالح (من < إلى بصيغة HH:MM).');
      const day = allowDay && r.day ? String(r.day) : null;
      if (day && !DAY_ORDER.includes(day)) throw new BadRequestException('يوم غير معروف.');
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

  async saveAvailability(userId: string, body: { teacherName?: string; teacherKey?: string; availableDays?: string[]; preferredDays?: string[]; availableTimes?: TimeRange[]; preferredTimes?: TimeRange[]; blockedTimes?: TimeRange[]; note?: string | null }) {
    const name = (body.teacherName ?? '').trim();
    if (!name) throw new BadRequestException('اسم المحاضر مطلوب.');
    const key = body.teacherKey?.trim() || teacherKey(name);
    const days = (l?: string[]) => [...new Set((l ?? []).filter((d) => DAY_ORDER.includes(d)))];
    const data = { teacherName: name, availableDays: days(body.availableDays), preferredDays: days(body.preferredDays), availableTimes: this.cleanRanges(body.availableTimes) as never, preferredTimes: this.cleanRanges(body.preferredTimes) as never, blockedTimes: this.cleanRanges(body.blockedTimes) as never, note: body.note?.trim() || null, updatedById: userId };
    return this.prisma.teacherAvailability.upsert({ where: { teacherKey: key }, create: { teacherKey: key, ...data }, update: data });
  }

  async removeAvailability(id: string) { await this.prisma.teacherAvailability.delete({ where: { id } }); return { ok: true }; }

  // مسألة جاهزة مبنية على البرنامج المنشور الحالي (نقطة انطلاق «بالاعتماد على فصل سابق»).
  async lecturesFromActiveBatch() {
    const batch = await this.prisma.timetableBatch.findFirst({ where: { isActive: true }, orderBy: { createdAt: 'desc' }, include: { entries: true } });
    if (!batch) throw new BadRequestException('لا يوجد برنامج أسبوعي منشور للاعتماد عليه.');
    const cfg = (await this.getConfig()).workDays;
    const cfgOf = new Map(cfg.map((w) => [w.day, w]));
    const used = new Set(batch.entries.map((e) => e.day));
    const dayKeys = DAY_ORDER.filter((d) => cfgOf.get(d)?.active || used.has(d));
    // شبكة الأوقات: اتحاد كل الفترات المستعملة، تُطبَّق على كل يوم دوام (حتى الأيام التي لا محاضرات فيها اليوم).
    const grid: Array<{ start: string; end: string }> = [];
    for (const e of batch.entries) if (!grid.some((g) => g.start === e.startTime && g.end === e.endTime)) grid.push({ start: e.startTime, end: e.endTime });
    grid.sort((a, b) => a.start.localeCompare(b.start));
    const slots = dayKeys.flatMap((day) => { const w = cfgOf.get(day)!; return grid.map((g, order) => ({ id: `${day}|${g.start}-${g.end}`, dayKey: day, order, label: `${g.start}–${g.end}`, start: g.start, end: g.end, offHours: !w.active || g.start < w.start || g.end > w.end })); });
    const classrooms = await this.prisma.classroom.findMany({ select: { name: true, capacity: true, roomType: true, features: true } });
    const cr = new Map(classrooms.map((c) => [c.name.trim(), c]));
    const roomNames = [...new Set(batch.entries.map((e) => e.roomName).filter((r): r is string => !!r))];
    const rooms = roomNames.map((name) => ({ id: name, capacity: cr.get(name)?.capacity ?? DEFAULT_ROOM_CAPACITY, type: cr.get(name)?.roomType ?? undefined, features: cr.get(name)?.features ?? [] }));
    // المحاضرة الواحدة = المقرر نفسه في اليوم والوقت نفسهما مع المحاضر نفسه (حتى لو وُزّع طلابها على عدة قاعات أو شعب).
    const grouped = new Map<string, { title: string; audience: Set<string>; teachers: Set<string>; slotId: string; rooms: Set<string>; parts: EntryMeta[] }>();
    for (const e of batch.entries) {
      const tks = [...new Set(e.teacherNames.map(teacherKey))].sort().join('+');
      const key = `${e.courseName}|${e.day}|${e.startTime}|${tks}`;
      const g = grouped.get(key) ?? { title: e.courseName, audience: new Set<string>(), teachers: new Set<string>(), slotId: `${e.day}|${e.startTime}-${e.endTime}`, rooms: new Set<string>(), parts: [] };
      g.parts.push({ groupLabel: e.groupLabel, collegeId: e.collegeId, departmentId: e.departmentId, yearLevel: e.yearLevel, track: e.track, courseName: e.courseName, teacherNames: e.teacherNames, teacherKeys: e.teacherNames.map(teacherKey), teacherIds: e.teacherIds, sourceRow: e.sourceRow, roomName: e.roomName });
      g.audience.add(`${e.groupLabel}|${e.yearLevel}|${e.track ?? ''}`);
      e.teacherNames.forEach((n) => g.teachers.add(teacherKey(n)));
      if (e.roomName) g.rooms.add(e.roomName);
      grouped.set(key, g);
    }
    // نوع المقرر (جامعة/كلية/قسم) من الخطة الدراسية، بمطابقة الاسم.
    const catRows = await this.prisma.studyPlanCurriculumCourse.findMany({ select: { category: true, course: { select: { nameAr: true } } } });
    const catOf = new Map<string, string>();
    for (const c of catRows) { const n = c.course.nameAr.trim(); if (!catOf.has(n)) catOf.set(n, c.category); }
    // جمهور على مستوى الكلية (بلا قسم) يغطي كل شعب الكلية في السنة نفسها.
    const tokenInfo = new Map<string, { collegeId: string | null; departmentId: string | null; yearLevel: number }>();
    for (const e of batch.entries) tokenInfo.set(`${e.groupLabel}|${e.yearLevel}|${e.track ?? ''}`, { collegeId: e.collegeId, departmentId: e.departmentId, yearLevel: e.yearLevel });
    const audienceCovers: Record<string, string[]> = {};
    for (const [tok, info] of tokenInfo) if (info.collegeId && !info.departmentId) audienceCovers[tok] = [...tokenInfo].filter(([, o]) => o.collegeId === info.collegeId && o.yearLevel === info.yearLevel).map(([t]) => t);
    const events: Problem['events'] = []; const placements: Placement[] = [];
    let i = 0;
    for (const g of grouped.values()) {
      i += 1; const id = `ev${i}`;
      const category = catOf.get(g.title.trim());
      events.push({ id, title: g.title, audience: [...g.audience], teachers: [...g.teachers], size: 40 * Math.max(1, g.rooms.size), allowSplitRooms: true, meta: { parts: g.parts, category: category ?? null, categoryLabel: category ? CATEGORY_LABEL[category] : null, shared: g.audience.size > 1 } });
      if (g.rooms.size) placements.push({ eventId: id, slotId: g.slotId, roomIds: [...g.rooms] });
    }
    const rules = await this.constraintRules(slots, events);
    const problem: Problem = { slots, rooms, events, rules: { maxPerDayAudience: 5, ...rules }, audienceCovers };
    return { termLabel: batch.termLabel, problem, current: placements, report: analyze(problem, placements), workDays: cfg };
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
    if (!name || name.length > 60) throw new BadRequestException('اسم القاعة مطلوب (حتى 60 حرفاً).');
    if (body.capacity != null && (!Number.isInteger(body.capacity) || body.capacity < 1 || body.capacity > 2000)) throw new BadRequestException('السعة عدد صحيح بين 1 و2000.');
    if (body.examCapacity != null && (!Number.isInteger(body.examCapacity) || body.examCapacity < 1 || body.examCapacity > 2000)) throw new BadRequestException('سعة الامتحان عدد صحيح بين 1 و2000.');
    const data = { name, capacity: body.capacity ?? null, examCapacity: body.examCapacity ?? null, roomType: body.roomType?.trim() || null, features: (body.features ?? []).map((f) => f.trim()).filter(Boolean).slice(0, 20) };
    return id ? this.prisma.classroom.update({ where: { id }, data }) : this.prisma.classroom.create({ data });
  }

  /* ---------- السيناريوهات المحفوظة ---------- */

  listScenarios(kind?: string) {
    return this.prisma.schedulingScenario.findMany({ where: kind === 'LECTURES' || kind === 'EXAMS' ? { kind } : {}, orderBy: { updatedAt: 'desc' }, select: { id: true, kind: true, name: true, status: true, semesterId: true, report: true, createdAt: true, updatedAt: true, publishedAt: true } });
  }

  async getScenario(id: string) {
    const row = await this.prisma.schedulingScenario.findUnique({ where: { id } });
    if (!row) throw new NotFoundException('السيناريو غير موجود.');
    return row;
  }

  async saveScenario(userId: string, body: { kind?: 'LECTURES' | 'EXAMS'; name?: string; semesterId?: string | null; problem?: Problem; placements?: Placement[] }) {
    const problem = this.check(body.problem);
    if (body.kind !== 'LECTURES' && body.kind !== 'EXAMS') throw new BadRequestException('نوع السيناريو غير صالح.');
    const name = (body.name ?? '').trim();
    if (!name) throw new BadRequestException('اسم السيناريو مطلوب.');
    const placements = body.placements ?? [];
    return this.prisma.schedulingScenario.create({ data: { kind: body.kind, name, semesterId: body.semesterId ?? null, problem: problem as never, placements: placements as never, report: analyze(problem, placements) as never, createdById: userId } });
  }

  // تعديل يدوي: نحفظ التوزيع الجديد ونُعيد تقرير التعارضات. المنشور لا يُعدَّل.
  async updatePlacements(id: string, body: { placements?: Placement[]; name?: string; rules?: Problem['rules'] }) {
    const row = await this.getScenario(id);
    if (row.status === 'PUBLISHED') throw new ConflictException('السيناريو منشور، أنشئ نسخة منه للتعديل.');
    const problem = row.problem as unknown as Problem;
    if (body.rules) problem.rules = body.rules;
    const placements = body.placements ?? (row.placements as unknown as Placement[]);
    return this.prisma.schedulingScenario.update({ where: { id }, data: { placements: placements as never, problem: problem as never, report: analyze(problem, placements) as never, ...(body.name?.trim() ? { name: body.name.trim() } : {}) } });
  }

  async removeScenario(id: string) {
    const row = await this.getScenario(id);
    if (row.status === 'PUBLISHED') throw new ConflictException('لا يمكن حذف سيناريو منشور.');
    await this.prisma.schedulingScenario.delete({ where: { id } });
    return { ok: true };
  }

  /* ---------- نشر برنامج المحاضرات: يصير البرنامج الفعّال الذي يراه الطلاب والمدرسون ---------- */

  async publishLectures(id: string, userId: string, force = false) {
    const row = await this.getScenario(id);
    if (row.kind !== 'LECTURES') throw new BadRequestException('هذا ليس سيناريو محاضرات.');
    const problem = row.problem as unknown as Problem;
    const placements = row.placements as unknown as Placement[];
    const report = analyze(problem, placements);
    if (!force && (report.hard.length || report.unplaced.length)) throw new ConflictException(`يوجد ${report.hard.length} تعارض و${report.unplaced.length} محاضرة غير موزعة. عالجها أو انشر بالإجبار.`);
    const slotOf = new Map(problem.slots.map((s) => [s.id, s]));
    const evOf = new Map(problem.events.map((e) => [e.id, e]));
    const entries: Array<Record<string, unknown>> = [];
    for (const pl of placements) {
      const ev = evOf.get(pl.eventId); const slot = slotOf.get(pl.slotId);
      if (!ev || !slot || !slot.start || !slot.end) continue;
      const parts = ((ev.meta as { parts?: EntryMeta[] } | undefined)?.parts) ?? [];
      for (const part of parts) entries.push({ groupLabel: part.groupLabel, collegeId: part.collegeId, departmentId: part.departmentId, yearLevel: part.yearLevel, track: part.track, courseName: part.courseName, teacherNames: part.teacherNames, teacherKeys: part.teacherNames.map(teacherKey), teacherIds: part.teacherIds, roomName: (part.roomName && pl.roomIds.includes(part.roomName) ? part.roomName : pl.roomIds[0]) ?? null, day: slot.dayKey, slot: slot.order + 1, startTime: slot.start, endTime: slot.end, sourceRow: part.sourceRow });
    }
    if (!entries.length) throw new BadRequestException('لا توجد محاضرات قابلة للنشر.');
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
    if (!body.semesterId) throw new BadRequestException('اختر الفصل.');
    const dates = [...new Set((body.dates ?? []).filter((d) => /^\d{4}-\d{2}-\d{2}$/.test(d)))].sort();
    const periods = (body.periods ?? []).filter((p) => /^\d{2}:\d{2}$/.test(p.start) && /^\d{2}:\d{2}$/.test(p.end));
    if (!dates.length || !periods.length) throw new BadRequestException('حدد أيام الامتحانات (تواريخ) والفترات (من/إلى).');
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
    if (!byCourse.size) throw new BadRequestException('لا توجد تسجيلات معتمدة في هذا الفصل لبناء البرنامج الامتحاني.');
    const classrooms = await this.prisma.classroom.findMany({ where: { OR: [{ capacity: { not: null } }, { examCapacity: { not: null } }] }, select: { id: true, name: true, capacity: true, examCapacity: true, roomType: true, features: true } });
    if (!classrooms.length) throw new BadRequestException('أضف قاعات بسعاتها أولاً.');
    const slots = dates.flatMap((d) => periods.map((p, order) => ({ id: `${d}|${p.start}-${p.end}`, dayKey: d, order, label: `${d} ${p.start}–${p.end}`, start: p.start, end: p.end })));
    const events = [...byCourse.entries()].map(([courseId, c]) => ({ id: courseId, title: `${c.code} ${c.name}`, audience: [...c.students], size: c.students.size, allowSplitRooms: true, meta: { courseId, title } }));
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
    if (row.kind !== 'EXAMS' || !row.semesterId) throw new BadRequestException('هذا ليس سيناريو امتحانات لفصل محدد.');
    const problem = row.problem as unknown as Problem; const placements = row.placements as unknown as Placement[];
    const report = analyze(problem, placements);
    if (!force && (report.hard.length || report.unplaced.length)) throw new ConflictException(`يوجد ${report.hard.length} تعارض و${report.unplaced.length} امتحان غير موزع.`);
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
      if (existing?.status === 'PUBLISHED') notified += await this.notifyCourseStudents(m.courseId, row.semesterId, `تغيّر موعد امتحان ${ev.title}`, `الموعد الجديد: ${slot.dayKey} من ${slot.start} إلى ${slot.end}. راجع بطاقة الامتحان.`);
      void session;
    }
    await this.prisma.schedulingScenario.update({ where: { id }, data: { status: 'PUBLISHED', publishedAt: new Date() } });
    return { created, updated, notified };
  }

  private async notifyCourseStudents(courseId: string, semesterId: string, title: string, body: string): Promise<number> {
    const items = await this.prisma.enrollmentItem.findMany({ where: { courseId, status: 'ACTIVE', section: { semesterId }, enrollment: { status: { in: ['APPROVED', 'CONFIRMED'] } } }, select: { enrollment: { select: { student: { select: { userId: true } } } } } });
    const ids = [...new Set(items.map((i) => i.enrollment.student.userId).filter((x): x is string => !!x))];
    await notifyUsers(this.prisma, ids, { kind: 'EXAM_SCHEDULE_CHANGED', title, body, link: '/student/exam-card' });
    return ids.length;
  }

  // تغيير طارئ يدوي: إشعار الطلاب المتأثرين بمقرر محدد برسالة مخصصة.
  async notifyExamChange(body: { courseId?: string; semesterId?: string; message?: string }) {
    if (!body.courseId || !body.semesterId || !body.message?.trim()) throw new BadRequestException('المقرر والفصل ونص الرسالة مطلوبة.');
    const course = await this.prisma.course.findUnique({ where: { id: body.courseId }, select: { nameAr: true } });
    return { notified: await this.notifyCourseStudents(body.courseId, body.semesterId, `تنبيه امتحان ${course?.nameAr ?? ''}`.trim(), body.message.trim().slice(0, 500)) };
  }

  conflictsOf(problem: Problem, placements: Placement[]) { return checkHard(problem, placements); }
}
