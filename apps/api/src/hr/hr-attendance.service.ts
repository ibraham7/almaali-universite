import { tr } from '../i18n/index.js';
import { BadRequestException, Injectable } from '@nestjs/common';
import * as XLSX from 'xlsx';
import { PrismaService } from '../prisma/prisma.service.js';
import type { Prisma } from '../generated/prisma/client.js';
import type { Actor } from '../access-control/access-control.service.js';
import { HrCoreService, day, text, today } from './hr-core.service.js';
import { dayResult, eachDay, isDay, isMonth, isTime, iso, minutes, monthRange, round2, toDate, type DayResult, type Holidays, type Schedule } from './hr-calc.js';

type Emp = { id: string; scheduleId: string | null; classificationId: string | null; category: string; hireDate: Date | null; startDate: Date | null; endDate: Date | null };
export interface DayRow extends DayResult { date: string; checkIn: string | null; checkOut: string | null; absent: boolean; excused: boolean; source: string | null; note: string | null }

const pad = (n: number) => String(n).padStart(2, '0');
const fromSerial = (n: number) => { const d = new Date(Math.round((n - 25569) * 86_400_000)); return { date: iso(d), time: `${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())}` }; };
// خلية تاريخ من ملف جهاز البصمة: رقم Excel أو نص «2027-01-03» أو «03/01/2027»، مع وقت اختياري.
export function parseDateCell(v: unknown): { date: string; time: string | null } | null {
  if (typeof v === 'number' && v > 20000 && v < 80000) { const s = fromSerial(v); return { date: s.date, time: Number.isInteger(v) ? null : s.time }; }
  const m = /^(\d{1,4})[-/.](\d{1,2})[-/.](\d{1,4})(?:[ T]+(.+))?$/.exec(String(v ?? '').trim()); if (!m) return null;
  const [y, mo, d] = m[1].length === 4 ? [m[1], m[2], m[3]] : [m[3], m[2], m[1]];
  const date = `${y}-${pad(Number(mo))}-${pad(Number(d))}`;
  return isDay(date) ? { date, time: m[4] ? parseTimeCell(m[4]) : null } : null;
}
export function parseTimeCell(v: unknown): string | null {
  if (typeof v === 'number') return v >= 0 && v < 1 ? (() => { const m = Math.min(1439, Math.round(v * 1440)); return `${pad(Math.floor(m / 60))}:${pad(m % 60)}`; })() : v > 20000 ? fromSerial(v).time : null;
  const m = /^(\d{1,2}):(\d{2})(?::\d{2})?\s*(am|pm|ص|م)?$/i.exec(String(v ?? '').trim()); if (!m) return null;
  let h = Number(m[1]); const p = m[3]?.toLowerCase(); if ((p === 'pm' || p === 'م') && h < 12) h += 12; if ((p === 'am' || p === 'ص') && h === 12) h = 0;
  const t = `${pad(h)}:${m[2]}`; return isTime(t) ? t : null;
}
// ملفات CSV بترميز UTF-8 أو ويندوز العربي (1256)، وملفات Excel كما هي.
function readBook(buffer: Buffer) {
  const excel = (buffer[0] === 0x50 && buffer[1] === 0x4b) || (buffer[0] === 0xd0 && buffer[1] === 0xcf);
  if (excel) return XLSX.read(buffer, { type: 'buffer' });
  let body: string; try { body = new TextDecoder('utf-8', { fatal: true }).decode(buffer); } catch { body = new TextDecoder('windows-1256').decode(buffer); }
  return XLSX.read(body, { type: 'string', raw: true });
}
export interface ImportRow { line: number; code: string; date: string; times: string[] }
// يقرأ جدولاً رؤوسه: رقم الموظف/البصمة، التاريخ، ثم «الدخول» و«الخروج» أو «الوقت» (بصمات متفرقة).
export function parseAttendanceSheet(grid: unknown[][]): { rows: ImportRow[]; errors: string[] } {
  const norm = (v: unknown) => String(v ?? '').trim().toLowerCase().replace(/[أإآ]/g, 'ا').replace(/ة/g, 'ه');
  const find = (h: string[], words: string[]) => h.findIndex((c) => c && words.some((w) => c.includes(w)));
  for (let i = 0; i < Math.min(grid.length, 15); i += 1) {
    const h = (grid[i] ?? []).map(norm);
    const cDate = find(h, ['تاريخ', 'date']); if (cDate < 0) continue;
    const cCode = h.findIndex((c, k) => k !== cDate && ['رقم', 'بصم', 'code', 'id', 'no'].some((w) => c.includes(w)));
    const cIn = h.findIndex((c, k) => k !== cDate && k !== cCode && ['دخول', 'حضور', 'check in', 'checkin', 'clock in'].some((w) => c.includes(w)) || c === 'in'); const cOut = h.findIndex((c, k) => (k !== cDate && k !== cCode && ['خروج', 'انصراف', 'check out', 'checkout', 'clock out'].some((w) => c.includes(w))) || c === 'out');
    const cTime = h.findIndex((c, k) => k !== cDate && k !== cIn && k !== cOut && ['وقت', 'ساعه', 'time'].some((w) => c.includes(w)));
    if (cCode < 0) return { rows: [], errors: [tr('hr:employeeNumberColumnNotFound')] };
    const rows: ImportRow[] = [], errors: string[] = [];
    grid.slice(i + 1).forEach((r, k) => {
      const line = i + k + 2; if (!r || r.every((c) => c === null || c === undefined || c === '')) return;
      const code = String(r[cCode] ?? '').trim(); const d = parseDateCell(r[cDate]);
      if (!code || !d) { errors.push(tr('hr:rowLineV1', { line, v1: !code ? tr('hr:theEmployeeNumberIsMissing') : tr('hr:theDateCouldNotBeRead') })); return; }
      const cells = [cIn, cOut, cTime].filter((c) => c >= 0).map((c) => r[c]).filter((v) => v !== null && v !== undefined && v !== '');
      const parsed = cells.map(parseTimeCell); if (parsed.some((t) => !t)) { errors.push(tr('hr:rowLineTheTimeCouldNotBe', { line })); return; }
      const times = [...(parsed as string[]), ...(d.time ? [d.time] : [])];
      if (times.length) rows.push({ line, code, date: d.date, times });
    });
    return { rows, errors };
  }
  return { rows: [], errors: [tr('hr:headerRowNotFound')] };
}

// T089: أنظمة دوام لكل فئة، تسجيل يدوي أو استيراد من جهاز، واحتساب الساعات الفعلية والتأخير والغياب.
@Injectable()
export class HrAttendanceService {
  constructor(private readonly prisma: PrismaService, private readonly core: HrCoreService) {}

  private async context(from: string, to: string, employeeIds: string[]) {
    const range = { gte: toDate(from), lte: toDate(to) };
    const [holidays, resolve, records, leaves] = await Promise.all([
      this.core.holidays(from, to), this.core.scheduleResolver(),
      this.prisma.hrAttendance.findMany({ where: { employeeId: { in: employeeIds }, date: range } }),
      this.prisma.hrLeaveRequest.findMany({ where: { employeeId: { in: employeeIds }, status: 'APPROVED', fromDate: { lte: range.lte }, toDate: { gte: range.gte } }, include: { type: { select: { unit: true, payPercent: true } } } }),
    ]);
    const byKey = new Map(records.map((r) => [`${r.employeeId}|${day(r.date)}`, r]));
    const leavesOf = new Map<string, typeof leaves>(); for (const l of leaves) leavesOf.set(l.employeeId, [...(leavesOf.get(l.employeeId) ?? []), l]);
    return { holidays, resolve, byKey, leavesOf };
  }

  private rowOf(e: Emp, date: string, ctx: Awaited<ReturnType<HrAttendanceService['context']>>, schedule: Schedule | null): DayRow {
    const r = ctx.byKey.get(`${e.id}|${date}`) ?? null; const mine = (ctx.leavesOf.get(e.id) ?? []).filter((l) => day(l.fromDate)! <= date && day(l.toDate)! >= date);
    const onLeave = mine.some((l) => l.type.unit === 'DAY'); const excused = mine.filter((l) => l.type.unit === 'HOUR').reduce((a, l) => a + minutes(l.toTime!) - minutes(l.fromTime!), 0);
    // قبل المباشرة وبعد انتهاء الخدمة لا دوام مطلوباً.
    const start = day(e.startDate ?? e.hireDate), end = day(e.endDate); const outside = Boolean((start && date < start) || (end && date > end));
    const res = dayResult(date, r, outside ? { days: [], graceMinutes: 0 } : schedule, ctx.holidays as Holidays, onLeave, excused);
    return { date, checkIn: r?.checkIn ?? null, checkOut: r?.checkOut ?? null, absent: r?.absent ?? false, excused: r?.excused ?? false, source: r?.source ?? null, note: r?.note ?? null, ...res };
  }

  private async employees(where: Prisma.HrEmployeeWhereInput, from: string) {
    const ended = await this.core.statusIds('ENDED');
    return this.prisma.hrEmployee.findMany({ where: { AND: [where, { OR: [{ statusId: { notIn: ended } }, { endDate: { gte: toDate(from) } }] }] }, include: { college: { select: { nameAr: true } }, department: { select: { nameAr: true } } }, orderBy: { fullName: 'asc' } });
  }
  private filter(q: { category?: string; collegeId?: string; unitId?: string; search?: string }): Prisma.HrEmployeeWhereInput {
    const s = text(q.search, 100);
    return { ...(q.category ? { category: q.category } : {}), ...(q.collegeId ? { collegeId: q.collegeId } : {}), ...(q.unitId ? { unitId: q.unitId } : {}), ...(s ? { OR: [{ fullName: { contains: s, mode: 'insensitive' } }, { number: { contains: s } }] } : {}) };
  }

  async dayView(actor: Actor, q: Record<string, string | undefined>) {
    const date = q.date && isDay(q.date) ? q.date : today();
    const list = await this.employees({ AND: [await this.core.scope(actor, 'hr.attendance.view'), this.filter(q)] }, date); const ctx = await this.context(date, date, list.map((e) => e.id));
    return { date, holiday: ctx.holidays.has(date), rows: list.map((e) => { const s = ctx.resolve(e); return { employeeId: e.id, number: e.number, fullName: e.fullName, place: e.department?.nameAr ?? e.college?.nameAr ?? null, schedule: s?.nameAr ?? null, ...this.rowOf(e, date, ctx, s?.plan ?? null) }; }) };
  }

  static summary(days: DayRow[]) {
    const n = (...s: string[]) => days.filter((d) => s.includes(d.state)).length; const sum = (k: 'workedMinutes' | 'lateMinutes' | 'earlyMinutes' | 'extraMinutes' | 'requiredMinutes') => days.reduce((a, d) => a + d[k], 0);
    return { present: n('PRESENT', 'LATE', 'EARLY', 'LATE_EARLY', 'INCOMPLETE'), late: n('LATE', 'LATE_EARLY'), incomplete: n('INCOMPLETE'), absent: n('ABSENT'), excused: n('EXCUSED'), leave: n('LEAVE'), missing: n('NONE'), workedHours: round2(sum('workedMinutes') / 60), requiredHours: round2(sum('requiredMinutes') / 60), extraHours: round2(sum('extraMinutes') / 60), lateMinutes: sum('lateMinutes'), earlyMinutes: sum('earlyMinutes') };
  }
  private range(month?: string) { const m = isMonth(month) ? month : today().slice(0, 7); const r = monthRange(m); return { month: m, from: r.from, to: r.to < today() ? r.to : today() }; }

  async monthOf(where: Prisma.HrEmployeeWhereInput, month?: string) {
    const r = this.range(month); if (r.from > r.to) return { month: r.month, rows: [] };
    const list = await this.employees(where, r.from); const ctx = await this.context(r.from, r.to, list.map((e) => e.id)); const dates = eachDay(r.from, r.to);
    return { month: r.month, rows: list.map((e) => { const s = ctx.resolve(e)?.plan ?? null; const days = dates.map((d) => this.rowOf(e, d, ctx, s)); return { employeeId: e.id, number: e.number, fullName: e.fullName, place: e.department?.nameAr ?? e.college?.nameAr ?? null, ...HrAttendanceService.summary(days), days }; }) };
  }
  async monthView(actor: Actor, q: Record<string, string | undefined>) { const r = await this.monthOf({ AND: [await this.core.scope(actor, 'hr.attendance.view'), this.filter(q)] }, q.month); return { month: r.month, rows: r.rows.map(({ days: _d, ...x }) => { void _d; return x; }) }; }
  async employeeMonth(actor: Actor, id: string, month?: string) { await this.core.employee(actor, id, 'hr.attendance.view'); return this.selfMonth(id, month); }
  async selfMonth(id: string, month?: string) { const r = await this.monthOf({ id }, month); return { month: r.month, row: r.rows[0] ?? null }; }

  /* ---------- التسجيل ---------- */

  async save(actor: Actor, b: { date?: string; rows?: Array<{ employeeId?: string; checkIn?: string | null; checkOut?: string | null; absent?: boolean; excused?: boolean; note?: string | null }> }) {
    if (!isDay(b.date)) throw new BadRequestException(tr('common:theDateIsNotValid2')); if (b.date > today()) throw new BadRequestException(tr('hr:attendanceCannotBeRecordedForADay'));
    const rows = Array.isArray(b.rows) ? b.rows : []; if (!rows.length) return { saved: 0 };
    const scope = await this.core.scope(actor, 'hr.attendance.manage'); const list = await this.prisma.hrEmployee.findMany({ where: { AND: [scope, { id: { in: rows.map((r) => String(r.employeeId)) } }] }, select: { id: true, fullName: true } }); const names = new Map(list.map((e) => [e.id, e.fullName]));
    const by = await this.core.nameOf(actor.id); const date = toDate(b.date);
    const clean = rows.map((r) => {
      const name = names.get(String(r.employeeId)); if (!name) throw new BadRequestException(tr('hr:anEmployeeDoesNotExistOrIs'));
      const checkIn = r.checkIn || null, checkOut = r.checkOut || null, absent = Boolean(r.absent);
      if ((checkIn && !isTime(checkIn)) || (checkOut && !isTime(checkOut))) throw new BadRequestException(tr('hr:nameTheTimeIsNotValid', { name }));
      if (checkIn && checkOut && minutes(checkOut) <= minutes(checkIn)) throw new BadRequestException(tr('hr:nameTheCheckOutTimeMustBe', { name }));
      if (absent && (checkIn || checkOut)) throw new BadRequestException(tr('hr:nameAnAbsenceCannotHaveACheck', { name }));
      return { employeeId: String(r.employeeId), name, checkIn, checkOut, absent, excused: absent && Boolean(r.excused), note: text(r.note, 300) };
    });
    const old = new Map((await this.prisma.hrAttendance.findMany({ where: { date, employeeId: { in: clean.map((c) => c.employeeId) } } })).map((r) => [r.employeeId, r]));
    const show = (r?: { checkIn: string | null; checkOut: string | null; absent: boolean; excused: boolean } | null) => (!r ? 'غير مسجَّل' : r.absent ? (r.excused ? 'غياب بعذر' : 'غياب') : `${r.checkIn ?? '—'} إلى ${r.checkOut ?? '—'}`);
    await this.prisma.$transaction(async (tx) => {
      for (const { name: _n, ...c } of clean) {
        void _n; const empty = !c.checkIn && !c.checkOut && !c.absent;
        if (empty) await tx.hrAttendance.deleteMany({ where: { employeeId: c.employeeId, date } });
        else { const data = { ...c, source: 'MANUAL', createdByName: by }; await tx.hrAttendance.upsert({ where: { employeeId_date: { employeeId: c.employeeId, date } }, create: { ...data, date }, update: data }); }
      }
      const changes = clean.map((c) => ({ label: c.name, from: show(old.get(c.employeeId)), to: !c.checkIn && !c.checkOut && !c.absent ? 'غير مسجَّل' : show(c) })).filter((c) => c.from !== c.to);
      if (changes.length) await this.core.audit(actor, 'HR_ATTENDANCE_UPDATED', 'HrAttendance', b.date!, `دوام يوم ${b.date} (${changes.length} موظف)`, changes.slice(0, 100), tx);
    }, { timeout: 60_000 });
    return { saved: clean.length };
  }

  // تثبيت الغياب لمن لا سجل له في يوم عمله ولا إجازة ولا عطلة.
  async markAbsent(actor: Actor, date?: string) {
    if (!isDay(date) || date > today()) throw new BadRequestException(tr('common:theDateIsNotValid2'));
    const active = await this.core.statusIds('ACTIVE');
    const list = await this.employees({ AND: [await this.core.scope(actor, 'hr.attendance.manage'), { statusId: { in: active } }] }, date); const ctx = await this.context(date, date, list.map((e) => e.id));
    const miss = list.filter((e) => this.rowOf(e, date, ctx, ctx.resolve(e)?.plan ?? null).state === 'NONE'); if (!miss.length) return { count: 0 };
    const by = await this.core.nameOf(actor.id);
    await this.prisma.$transaction(async (tx) => {
      await tx.hrAttendance.createMany({ data: miss.map((e) => ({ employeeId: e.id, date: toDate(date), absent: true, createdByName: by })), skipDuplicates: true });
      await this.core.audit(actor, 'HR_ABSENCE_MARKED', 'HrAttendance', date, `تثبيت غياب يوم ${date}: ${miss.length} موظف`, miss.slice(0, 100).map((e) => ({ label: e.fullName, from: 'غير مسجَّل', to: 'غياب' })), tx);
    });
    return { count: miss.length };
  }

  async importFile(actor: Actor, file?: { buffer: Buffer }) {
    if (!file?.buffer?.length) throw new BadRequestException(tr('common:chooseAFile'));
    let grid: unknown[][];
    try { const wb = readBook(file.buffer); grid = XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]], { header: 1, raw: true, defval: null }) as unknown[][]; } catch { throw new BadRequestException(tr('hr:theFileCouldNotBeReadExcel')); }
    const p = parseAttendanceSheet(grid); if (!p.rows.length) throw new BadRequestException(p.errors[0] ?? tr('hr:thereAreNoRecordsInTheFile'));
    return this.importRows(actor, p.rows, 'IMPORT', p.errors);
  }

  // أول بصمة دخول وآخرها خروج. ما سجّله الموظف المختص يدوياً لا يُستبدل. نفس المدخل يصلح لأجهزة البصمة لاحقاً.
  async importRows(actor: Actor, rows: ImportRow[], source: 'IMPORT' | 'DEVICE', errors: string[] = []) {
    if (rows.length > 100_000) throw new BadRequestException(tr('hr:theFileIsTooLargeSplitIt'));
    const scope = await this.core.scope(actor, 'hr.attendance.manage'); const list = await this.prisma.hrEmployee.findMany({ where: scope, select: { id: true, number: true, attendanceCode: true } });
    const byCode = new Map<string, string>(); for (const e of list) byCode.set(e.number, e.id); for (const e of list) if (e.attendanceCode) byCode.set(e.attendanceCode, e.id);
    const group = new Map<string, { employeeId: string; date: string; times: string[] }>(); const unknown = new Set<string>();
    for (const r of rows) {
      const id = byCode.get(r.code); if (!id) { unknown.add(r.code); continue; }
      if (!isDay(r.date) || r.date > today()) { errors.push(tr('hr:rowLineTheDateIsInThe', { line: r.line })); continue; }
      const k = `${id}|${r.date}`; const g = group.get(k) ?? { employeeId: id, date: r.date, times: [] }; g.times.push(...r.times.filter(isTime)); group.set(k, g);
    }
    const items = [...group.values()].filter((g) => g.times.length); const dates = items.map((g) => g.date).sort();
    const old = new Map((items.length ? await this.prisma.hrAttendance.findMany({ where: { employeeId: { in: [...new Set(items.map((i) => i.employeeId))] }, date: { gte: toDate(dates[0]), lte: toDate(dates[dates.length - 1]) } } }) : []).map((r) => [`${r.employeeId}|${day(r.date)}`, r]));
    const by = await this.core.nameOf(actor.id); let saved = 0, kept = 0;
    await this.prisma.$transaction(async (tx) => {
      for (const g of items) {
        const o = old.get(`${g.employeeId}|${g.date}`); if (o && o.source === 'MANUAL') { kept += 1; continue; }
        const times = [...new Set([...g.times, ...(o?.checkIn ? [o.checkIn] : []), ...(o?.checkOut ? [o.checkOut] : [])])].sort(); const data = { checkIn: times[0], checkOut: times.length > 1 ? times[times.length - 1] : null, absent: false, excused: false, source, createdByName: by };
        await tx.hrAttendance.upsert({ where: { employeeId_date: { employeeId: g.employeeId, date: toDate(g.date) } }, create: { ...data, employeeId: g.employeeId, date: toDate(g.date) }, update: data }); saved += 1;
      }
      await this.core.audit(actor, 'HR_ATTENDANCE_IMPORTED', 'HrAttendance', dates[0] ?? today(), `استيراد دوام: ${saved} سجل${dates.length ? ` (${dates[0]} – ${dates[dates.length - 1]})` : ''}`, [], tx);
    }, { timeout: 300_000 });
    return { saved, kept, unknown: [...unknown].slice(0, 50), errors: errors.slice(0, 50) };
  }
}
