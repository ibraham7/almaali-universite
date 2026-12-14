import { BadRequestException, Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';
import { analyze, reschedule, scenarios, solve } from './scheduling.engine.js';
import type { Placement, Problem, Weights } from './scheduling.types.js';

const MAX_EVENTS = 2000;
const MAX_SLOTS = 400;
const DAY_ORDER = ['السبت', 'الأحد', 'الاثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة'];
const DEFAULT_ROOM_CAPACITY = 60;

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
    const variants = (body.variants?.length ? body.variants : [{ name: 'متوازن', seed: 1 }, { name: 'أقل فراغات', seed: 2, weights: { gaps: 8 } }, { name: 'توزيع الأيام', seed: 3, weights: { balance: 6 } }]).slice(0, 6);
    return scenarios(problem, variants, { locked: body.locked, restarts: 3 });
  }

  analyze(body: { problem?: Problem; placements?: Placement[] }) {
    return analyze(this.check(body.problem), body.placements ?? []);
  }

  reschedule(body: { problem?: Problem; placements?: Placement[]; changeIds?: string[] }) {
    return reschedule(this.check(body.problem), body.placements ?? [], body.changeIds ?? []);
  }

  // مسألة جاهزة مبنية على البرنامج المنشور الحالي (نقطة انطلاق «بالاعتماد على فصل سابق»).
  async lecturesFromActiveBatch() {
    const batch = await this.prisma.timetableBatch.findFirst({ where: { isActive: true }, orderBy: { createdAt: 'desc' }, include: { entries: true } });
    if (!batch) throw new BadRequestException('لا يوجد برنامج أسبوعي منشور للاعتماد عليه.');
    const dayKeys = [...new Set(batch.entries.map((e) => e.day))].sort((a, b) => DAY_ORDER.indexOf(a) - DAY_ORDER.indexOf(b));
    const slotsByDay = new Map<string, Array<{ start: string; end: string }>>();
    for (const e of batch.entries) {
      const list = slotsByDay.get(e.day) ?? [];
      if (!list.some((s) => s.start === e.startTime && s.end === e.endTime)) list.push({ start: e.startTime, end: e.endTime });
      slotsByDay.set(e.day, list);
    }
    const slots = dayKeys.flatMap((day) => (slotsByDay.get(day) ?? []).sort((a, b) => a.start.localeCompare(b.start)).map((s, order) => ({ id: `${day}|${s.start}-${s.end}`, dayKey: day, order, label: `${s.start}–${s.end}` })));
    const classrooms = await this.prisma.classroom.findMany({ select: { name: true, capacity: true } });
    const cap = new Map(classrooms.map((c) => [c.name.trim(), c.capacity ?? DEFAULT_ROOM_CAPACITY]));
    const roomNames = [...new Set(batch.entries.map((e) => e.roomName).filter((r): r is string => !!r))];
    const rooms = roomNames.map((name) => ({ id: name, capacity: cap.get(name) ?? DEFAULT_ROOM_CAPACITY }));
    // نجمّع السطور المتطابقة (مقرر مشترك) في حدث واحد.
    const grouped = new Map<string, { title: string; audience: Set<string>; teachers: Set<string>; slotId: string; room: string | null }>();
    for (const e of batch.entries) {
      const key = `${e.courseName}|${e.day}|${e.startTime}|${e.roomName ?? ''}`;
      const g = grouped.get(key) ?? { title: e.courseName, audience: new Set<string>(), teachers: new Set<string>(), slotId: `${e.day}|${e.startTime}-${e.endTime}`, room: e.roomName };
      g.audience.add(`${e.groupLabel}|${e.yearLevel}|${e.track ?? ''}`);
      e.teacherKeys.forEach((t) => g.teachers.add(t));
      grouped.set(key, g);
    }
    const events: Problem['events'] = []; const placements: Placement[] = [];
    let i = 0;
    for (const g of grouped.values()) {
      i += 1; const id = `ev${i}`;
      events.push({ id, title: g.title, audience: [...g.audience], teachers: [...g.teachers], size: 40 });
      if (g.room) placements.push({ eventId: id, slotId: g.slotId, roomIds: [g.room] });
    }
    const problem: Problem = { slots, rooms, events, rules: { maxPerDayAudience: 5 } };
    return { termLabel: batch.termLabel, problem, current: placements, report: analyze(problem, placements) };
  }
}
