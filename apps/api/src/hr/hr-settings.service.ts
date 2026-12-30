import { tr, trTerm } from '../i18n/index.js';
import { ACCOUNT_TYPE_LABEL, type AccountType } from '../access-control/account-types.js';
import { auditActionWhere, auditKind, auditUnit } from './hr-audit.js';
import { BadRequestException, ConflictException, Injectable, Logger, NotFoundException, type OnModuleInit } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';
import type { Actor } from '../access-control/access-control.service.js';
import { HrCoreService, dateNeed, day, need, num, numOrNull, text, type Change } from './hr-core.service.js';
import { isTime, minutes, type ScheduleDay } from './hr-calc.js';
import { APPROVER_LABEL, CATEGORIES, DEFAULT_PAY_RULES, DEFAULT_SCHEDULE, LEAVE_SEEDS, LOOKUP_KINDS, LOOKUP_SEEDS, type PayRules } from './hr-defs.js';

const DAYS = ['الأحد', 'الاثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة', 'السبت'];
const RULE_LABEL: Record<keyof PayRules, string> = { monthDays: 'أيام الشهر للاحتساب', absenceDayPercent: 'نسبة حسم يوم الغياب', deductAbsence: 'حسم الغياب', deductUnpaidLeave: 'حسم الإجازة غير المدفوعة', deductLate: 'حسم التأخير', prorate: 'احتساب جزء الشهر' };
const show = (v: unknown) => (v === true ? 'نعم' : v === false ? 'لا' : v === null || v === undefined || v === '' ? 'غير محدد' : String(v));

// T092: كل ما هو قابل للتغيير يديره مدير النظام من هنا، وكل تعديل يُسجَّل.
@Injectable()
export class HrSettingsService implements OnModuleInit {
  private readonly log = new Logger('HrSettings');
  constructor(private readonly prisma: PrismaService, private readonly core: HrCoreService) {}

  async onModuleInit() { try { await this.seed(); } catch (e) { this.log.error(`تعذر إنشاء القوائم الابتدائية: ${e instanceof Error ? e.message : String(e)}`); } }

  // القيم الابتدائية مرة واحدة فقط لكل قائمة فارغة، ولا تُستبدل بعد ذلك.
  async seed() {
    for (const [kind, seeds] of Object.entries(LOOKUP_SEEDS)) {
      if (await this.prisma.hrLookup.count({ where: { kind } })) continue;
      await this.prisma.hrLookup.createMany({ data: seeds.map(([nameAr, meta], position) => ({ kind, nameAr, position, meta: (meta ?? {}) as object })), skipDuplicates: true });
    }
    if (!(await this.prisma.hrLeaveType.count())) await this.prisma.hrLeaveType.createMany({ data: LEAVE_SEEDS.map((s, position) => ({ ...s, position })), skipDuplicates: true });
    if (!(await this.prisma.hrWorkSchedule.count())) await this.prisma.hrWorkSchedule.create({ data: DEFAULT_SCHEDULE });
  }

  kinds() { return Object.entries(LOOKUP_KINDS).map(([kind, d]) => ({ kind, ...d })); }

  // كل ما تحتاجه الشاشات لملء القوائم المنسدلة.
  async options() {
    const [lookups, colleges, departments, schedules, leaveTypes, terms] = await Promise.all([
      this.core.lookups(),
      this.prisma.college.findMany({ where: { isActive: true }, select: { id: true, nameAr: true }, orderBy: { nameAr: 'asc' } }),
      this.prisma.department.findMany({ where: { isActive: true }, select: { id: true, nameAr: true, collegeId: true }, orderBy: { nameAr: 'asc' } }),
      this.prisma.hrWorkSchedule.findMany({ where: { isActive: true }, select: { id: true, nameAr: true }, orderBy: { nameAr: 'asc' } }),
      this.prisma.hrLeaveType.findMany({ where: { isActive: true }, select: { id: true, nameAr: true, unit: true }, orderBy: { position: 'asc' } }),
      this.prisma.universityTerm.findMany({ select: { id: true, nameAr: true, yearLabel: true, status: true }, orderBy: { startDate: 'desc' } }),
    ]);
    return { lookups, colleges, departments, schedules, leaveTypes, terms };
  }

  /* ---------- القوائم ---------- */

  private cleanMeta(kind: string, meta: unknown) {
    const def = LOOKUP_KINDS[kind]; const src = (meta && typeof meta === 'object' ? meta : {}) as Record<string, unknown>; const out: Record<string, unknown> = {};
    for (const f of def.meta) {
      const v = src[f.key];
      if (f.options) { if (typeof v !== 'string' || !(v in f.options)) throw new BadRequestException(tr('hr:labelChooseAValue', { label: trTerm(f.label) })); out[f.key] = v; }
      else if (f.number) out[f.key] = numOrNull(v, f.label, 0, 100);
      else if (f.bool) out[f.key] = Boolean(v);
    }
    return out;
  }
  private metaText(kind: string, meta: Record<string, unknown>) { return LOOKUP_KINDS[kind].meta.map((f) => `${f.label}: ${f.options ? f.options[String(meta[f.key])] ?? '' : show(meta[f.key])}`).join('، '); }

  async saveLookup(actor: Actor, id: string | null, b: { kind?: string; nameAr?: string; meta?: unknown; isActive?: boolean; position?: number }) {
    const old = id ? await this.prisma.hrLookup.findUnique({ where: { id } }) : null;
    if (id && !old) throw new NotFoundException(tr('common:theItemDoesNotExist'));
    const kind = old?.kind ?? String(b.kind ?? '');
    if (!(kind in LOOKUP_KINDS)) throw new BadRequestException(tr('hr:theListIsNotValid'));
    const nameAr = need(b.nameAr ?? old?.nameAr, 'الاسم', 100); const meta = this.cleanMeta(kind, b.meta ?? old?.meta);
    const isActive = b.isActive ?? old?.isActive ?? true;
    if (await this.prisma.hrLookup.findFirst({ where: { kind, nameAr, ...(id ? { id: { not: id } } : {}) } })) throw new ConflictException(tr('hr:thisNameIsAlreadyInTheList'));
    // حالة «على رأس عمله» لازمة لإنشاء الملفات، فلا تُعطَّل آخر واحدة.
    if (kind === 'STATUS' && old && (old.meta as Record<string, unknown>).effect === 'ACTIVE' && (!isActive || meta.effect !== 'ACTIVE') && !(await this.core.lookups(['STATUS'])).some((s) => s.id !== id && s.isActive && s.meta.effect === 'ACTIVE')) throw new BadRequestException(tr('hr:atLeastOneActiveStatusWithThe'));
    const data = { nameAr, meta: meta as object, isActive, position: b.position ?? old?.position ?? (await this.prisma.hrLookup.count({ where: { kind } })) };
    const row = id ? await this.prisma.hrLookup.update({ where: { id }, data }) : await this.prisma.hrLookup.create({ data: { kind, ...data } });
    const changes: Change[] = [];
    if (old) {
      if (old.nameAr !== nameAr) changes.push({ label: 'الاسم', from: old.nameAr, to: nameAr });
      if (old.isActive !== isActive) changes.push({ label: 'الحالة', from: old.isActive ? 'فعّال' : 'معطّل', to: isActive ? 'فعّال' : 'معطّل' });
      const a = this.metaText(kind, old.meta as Record<string, unknown>), z = this.metaText(kind, meta); if (a !== z) changes.push({ label: 'الخصائص', from: a, to: z });
    }
    await this.core.audit(actor, old ? 'HR_LIST_UPDATED' : 'HR_LIST_CREATED', 'HrLookup', row.id, `${LOOKUP_KINDS[kind].label}: ${nameAr}`, changes);
    return { ...row, meta };
  }

  private async lookupUsage(kind: string, id: string) {
    const p = this.prisma;
    switch (kind) {
      case 'CLASSIFICATION': return (await p.hrEmployee.count({ where: { classificationId: id } })) + (await p.hrWorkSchedule.count({ where: { appliesTo: { has: id } } }));
      case 'JOB_TITLE': return p.hrEmployee.count({ where: { jobTitleId: id } });
      case 'RANK': return p.hrEmployee.count({ where: { rankId: id } });
      case 'UNIT': return p.hrEmployee.count({ where: { unitId: id } });
      case 'STATUS': return p.hrEmployee.count({ where: { statusId: id } });
      case 'DEGREE': return p.hrQualification.count({ where: { degreeId: id } });
      case 'DECISION': return p.hrDecision.count({ where: { typeId: id } });
      case 'CONTRACT_TYPE': return p.hrContract.count({ where: { typeId: id } });
      case 'CONTRACT_STATUS': return p.hrContract.count({ where: { statusId: id } });
      case 'LOAD_TYPE': return p.hrLoadAssignment.count({ where: { typeId: id } });
      default: return p.hrPayItem.count({ where: { typeId: id } });
    }
  }
  async deleteLookup(actor: Actor, id: string) {
    const row = await this.prisma.hrLookup.findUnique({ where: { id } }); if (!row) throw new NotFoundException(tr('common:theItemDoesNotExist'));
    if (await this.lookupUsage(row.kind, id)) throw new ConflictException(tr('hr:thisValueIsUsedInExistingFiles'));
    if (row.kind === 'STATUS' && (row.meta as Record<string, unknown>).effect === 'ACTIVE' && !(await this.core.lookups(['STATUS'])).some((s) => s.id !== id && s.isActive && s.meta.effect === 'ACTIVE')) throw new BadRequestException(tr('hr:atLeastOneActiveStatusWithThe'));
    await this.prisma.hrLookup.delete({ where: { id } });
    await this.core.audit(actor, 'HR_LIST_DELETED', 'HrLookup', id, `${LOOKUP_KINDS[row.kind]?.label ?? ''}: ${row.nameAr}`);
    return { ok: true };
  }

  /* ---------- أنواع الإجازات ---------- */

  async leaveTypes() {
    const rows = await this.prisma.hrLeaveType.findMany({ orderBy: [{ position: 'asc' }, { nameAr: 'asc' }] });
    const ids = rows.flatMap((r) => r.approvalPath.filter((s) => s.startsWith('USER:')).map((s) => s.slice(5)));
    const users = new Map((await this.prisma.user.findMany({ where: { id: { in: ids } }, select: { id: true, displayName: true, username: true } })).map((u) => [u.id, u.displayName || u.username || 'مستخدم']));
    return rows.map((r) => ({ ...r, annualBalance: num(r.annualBalance), maxPerRequest: num(r.maxPerRequest), maxCarryOver: num(r.maxCarryOver) ?? 0, path: r.approvalPath.map((s) => ({ key: s, label: s.startsWith('USER:') ? users.get(s.slice(5)) ?? 'مستخدم محذوف' : APPROVER_LABEL[s] ?? '' })) }));
  }

  async saveLeaveType(actor: Actor, id: string | null, b: Record<string, unknown>) {
    const old = id ? (await this.leaveTypes()).find((t) => t.id === id) : null;
    if (id && !old) throw new NotFoundException(tr('hr:theLeaveTypeDoesNotExist'));
    const path = Array.isArray(b.approvalPath) ? [...new Set(b.approvalPath.filter((x): x is string => typeof x === 'string'))] : [];
    if (!path.length) throw new BadRequestException(tr('hr:setAtLeastOneApprovingParty'));
    for (const s of path) {
      if (s.startsWith('USER:')) { const u = await this.prisma.user.findUnique({ where: { id: s.slice(5) }, select: { role: { select: { code: true } } } }); if (!u || u.role.code === 'STUDENT') throw new BadRequestException(tr('hr:theSelectedApproverIsNotValid')); }
      else if (!(s in APPROVER_LABEL)) throw new BadRequestException(tr('hr:theApprovingPartyIsNotValid'));
    }
    const data = {
      nameAr: need(b.nameAr, 'اسم النوع', 100), unit: b.unit === 'HOUR' ? 'HOUR' : 'DAY',
      annualBalance: numOrNull(b.annualBalance, 'الرصيد السنوي', 0, 1000), maxPerRequest: numOrNull(b.maxPerRequest, 'الحد الأقصى للطلب', 0.25, 1000),
      maxTimesPerYear: Math.round(numOrNull(b.maxTimesPerYear, 'عدد المرات في السنة', 1, 366) ?? 0) || null, minServiceMonths: Math.round(numOrNull(b.minServiceMonths, 'مدة الخدمة المطلوبة', 0, 600) ?? 0),
      maxCarryOver: numOrNull(b.maxCarryOver, 'الرصيد المرحَّل', 0, 1000) ?? 0, payPercent: Math.round(numOrNull(b.payPercent, 'نسبة الأجر', 0, 100) ?? 100),
      countHolidays: Boolean(b.countHolidays), requiresAttachment: Boolean(b.requiresAttachment), category: typeof b.category === 'string' && b.category in CATEGORIES ? b.category : null,
      gender: b.gender === 'MALE' || b.gender === 'FEMALE' ? b.gender : null, conditions: text(b.conditions, 500), approvalPath: path, isActive: b.isActive === undefined ? old?.isActive ?? true : Boolean(b.isActive),
    };
    if (await this.prisma.hrLeaveType.findFirst({ where: { nameAr: data.nameAr, ...(id ? { id: { not: id } } : {}) } })) throw new ConflictException(tr('hr:thereIsATypeWithThisName'));
    if (old && old.unit !== data.unit && (await this.prisma.hrLeaveRequest.count({ where: { typeId: old.id } }))) throw new BadRequestException(tr('hr:theUnitOfATypeThatHas'));
    const row = id ? await this.prisma.hrLeaveType.update({ where: { id }, data }) : await this.prisma.hrLeaveType.create({ data: { ...data, position: await this.prisma.hrLeaveType.count() } });
    const now = (await this.leaveTypes()).find((t) => t.id === row.id)!;
    const LABELS: Array<[keyof typeof now, string, Record<string, string>?]> = [['nameAr', 'الاسم'], ['unit', 'الوحدة', { DAY: 'أيام', HOUR: 'ساعات' }], ['annualBalance', 'الرصيد السنوي'], ['maxPerRequest', 'الحد الأقصى للطلب'], ['maxTimesPerYear', 'عدد المرات في السنة'], ['minServiceMonths', 'أشهر الخدمة المطلوبة'], ['maxCarryOver', 'الحد الأقصى للترحيل'], ['payPercent', 'نسبة الأجر'], ['countHolidays', 'حساب العطل ضمن المدة'], ['requiresAttachment', 'يتطلب مرفقاً'], ['category', 'الفئة', CATEGORIES], ['gender', 'الجنس', { MALE: 'ذكر', FEMALE: 'أنثى' }], ['conditions', 'الشروط'], ['isActive', 'فعّال']];
    const f = (v: unknown, m?: Record<string, string>) => (m && typeof v === 'string' ? m[v] ?? v : show(v));
    const changes: Change[] = old ? LABELS.filter(([k]) => show(old[k]) !== show(now[k])).map(([k, label, m]) => ({ label, from: f(old[k], m), to: f(now[k], m) })) : [];
    if (old) { const a = old.path.map((x) => x.label).join('، ثم '), z = now.path.map((x) => x.label).join('، ثم '); if (a !== z) changes.push({ label: 'مسار الاعتماد', from: a, to: z }); }
    await this.core.audit(actor, old ? 'HR_LEAVE_TYPE_UPDATED' : 'HR_LEAVE_TYPE_CREATED', 'HrLeaveType', row.id, `نوع إجازة: ${row.nameAr}`, changes);
    return now;
  }

  /* ---------- أنظمة الدوام والعطل ---------- */

  async schedules() { return this.prisma.hrWorkSchedule.findMany({ include: { _count: { select: { employees: true } } }, orderBy: [{ isDefault: 'desc' }, { nameAr: 'asc' }] }); }

  async saveSchedule(actor: Actor, id: string | null, b: Record<string, unknown>) {
    const old = id ? await this.prisma.hrWorkSchedule.findUnique({ where: { id } }) : null;
    if (id && !old) throw new NotFoundException(tr('hr:theWorkScheduleDoesNotExist'));
    const days: ScheduleDay[] = [];
    for (const d of Array.isArray(b.days) ? (b.days as Array<Record<string, unknown>>) : []) {
      const n = Number(d.day);
      if (!Number.isInteger(n) || n < 0 || n > 6 || days.some((x) => x.day === n)) throw new BadRequestException(tr('hr:theWorkingDaysAreNotValid'));
      if (!isTime(d.start) || !isTime(d.end) || minutes(d.end) <= minutes(d.start)) throw new BadRequestException(tr('hr:v0TheEndTimeMustBeAfter', { v0: trTerm(DAYS[n]) }));
      days.push({ day: n, start: d.start, end: d.end });
    }
    if (!days.length) throw new BadRequestException(tr('hr:chooseAtLeastOneWorkingDay'));
    days.sort((a, z) => a.day - z.day);
    const classes = new Set((await this.core.lookups(['CLASSIFICATION'])).map((c) => c.id));
    const appliesTo = (Array.isArray(b.appliesTo) ? b.appliesTo : []).filter((x): x is string => typeof x === 'string' && (x in CATEGORIES || classes.has(x)));
    const data = { nameAr: need(b.nameAr, 'اسم نظام الدوام', 100), days: days as unknown as object, graceMinutes: Math.round(numOrNull(b.graceMinutes, 'دقائق السماح', 0, 240) ?? 0), appliesTo, isDefault: Boolean(b.isDefault), isActive: b.isActive === undefined ? true : Boolean(b.isActive) };
    if (old?.isDefault && (!data.isDefault || !data.isActive)) throw new BadRequestException(tr('hr:thisIsTheDefaultScheduleSetAnother'));
    if (data.isDefault && !data.isActive) throw new BadRequestException(tr('hr:theDefaultScheduleMustBeActive'));
    if (await this.prisma.hrWorkSchedule.findFirst({ where: { nameAr: data.nameAr, ...(id ? { id: { not: id } } : {}) } })) throw new ConflictException(tr('hr:thereIsAWorkScheduleWithThis'));
    const row = await this.prisma.$transaction(async (tx) => {
      if (data.isDefault) await tx.hrWorkSchedule.updateMany({ where: { isDefault: true, ...(id ? { id: { not: id } } : {}) }, data: { isDefault: false } });
      return id ? tx.hrWorkSchedule.update({ where: { id }, data }) : tx.hrWorkSchedule.create({ data });
    });
    const plan = (d: ScheduleDay[]) => d.map((x) => `${DAYS[x.day]} ${x.start}–${x.end}`).join('، ');
    const changes: Change[] = [];
    if (old) {
      if (old.nameAr !== data.nameAr) changes.push({ label: 'الاسم', from: old.nameAr, to: data.nameAr });
      const a = plan(old.days as unknown as ScheduleDay[]), z = plan(days); if (a !== z) changes.push({ label: 'أيام وساعات العمل', from: a, to: z });
      if (old.graceMinutes !== data.graceMinutes) changes.push({ label: 'دقائق السماح', from: String(old.graceMinutes), to: String(data.graceMinutes) });
      if (old.isActive !== data.isActive) changes.push({ label: 'فعّال', from: show(old.isActive), to: show(data.isActive) });
    }
    await this.core.audit(actor, old ? 'HR_SCHEDULE_UPDATED' : 'HR_SCHEDULE_CREATED', 'HrWorkSchedule', row.id, `نظام دوام: ${row.nameAr}`, changes);
    return row;
  }

  async holidayList() {
    const [own, cal] = await Promise.all([
      this.prisma.hrHoliday.findMany({ orderBy: { fromDate: 'desc' } }),
      this.prisma.calendarEvent.findMany({ where: { type: 'HOLIDAY', scope: 'UNIVERSITY', isCancelled: false, term: { status: { not: 'DRAFT' } } }, select: { id: true, title: true, startAt: true, endAt: true }, orderBy: { startAt: 'desc' }, take: 50 }),
    ]);
    return { own: own.map((h) => ({ id: h.id, nameAr: h.nameAr, from: day(h.fromDate), to: day(h.toDate) })), calendar: cal.map((e) => ({ id: e.id, nameAr: e.title, from: day(e.startAt), to: day(e.endAt) })) };
  }
  async addHoliday(actor: Actor, b: { nameAr?: string; from?: string; to?: string }) {
    const nameAr = need(b.nameAr, 'اسم العطلة', 100); const fromDate = dateNeed(b.from, 'تاريخ البداية'); const toDate = dateNeed(b.to || b.from, 'تاريخ النهاية');
    if (toDate < fromDate) throw new BadRequestException(tr('hr:theHolidayEndsBeforeItStarts'));
    if (toDate.getTime() - fromDate.getTime() > 120 * 86_400_000) throw new BadRequestException(tr('hr:theHolidayIsLongerThanReasonable120'));
    const row = await this.prisma.hrHoliday.create({ data: { nameAr, fromDate, toDate } });
    await this.core.audit(actor, 'HR_HOLIDAY_CREATED', 'HrHoliday', row.id, `عطلة: ${nameAr} (${day(fromDate)} – ${day(toDate)})`);
    return row;
  }
  async deleteHoliday(actor: Actor, id: string) {
    const h = await this.prisma.hrHoliday.findUnique({ where: { id } }); if (!h) throw new NotFoundException(tr('hr:theHolidayDoesNotExist'));
    await this.prisma.hrHoliday.delete({ where: { id } });
    await this.core.audit(actor, 'HR_HOLIDAY_DELETED', 'HrHoliday', id, `عطلة: ${h.nameAr} (${day(h.fromDate)} – ${day(h.toDate)})`);
    return { ok: true };
  }

  /* ---------- قواعد الراتب ---------- */

  payRules() { return this.core.setting('payRules', DEFAULT_PAY_RULES); }
  async savePayRules(actor: Actor, b: Partial<PayRules>) {
    const old = await this.payRules();
    const value: PayRules = {
      monthDays: Math.round(numOrNull(b.monthDays, 'أيام الشهر', 20, 31) ?? old.monthDays), absenceDayPercent: numOrNull(b.absenceDayPercent, 'نسبة حسم يوم الغياب', 0, 500) ?? old.absenceDayPercent,
      deductAbsence: b.deductAbsence ?? old.deductAbsence, deductUnpaidLeave: b.deductUnpaidLeave ?? old.deductUnpaidLeave, deductLate: b.deductLate ?? old.deductLate, prorate: b.prorate ?? old.prorate,
    };
    await this.prisma.hrSetting.upsert({ where: { key: 'payRules' }, create: { key: 'payRules', value: value as unknown as object }, update: { value: value as unknown as object } });
    const changes = (Object.keys(RULE_LABEL) as Array<keyof PayRules>).filter((k) => old[k] !== value[k]).map((k) => ({ label: RULE_LABEL[k], from: show(old[k]), to: show(value[k]) }));
    if (changes.length) await this.core.audit(actor, 'HR_PAY_RULES_UPDATED', 'HrSetting', 'payRules', 'قواعد احتساب الرواتب', changes);
    return value;
  }

  /* ---------- سجل التعديلات ---------- */

  async auditList(q: { page?: string; size?: string; kind?: string; unit?: string; search?: string; from?: string; to?: string; entityId?: string; pay?: boolean }) {
    const page = Math.max(1, Number(q.page) || 1); const size = [10, 25, 50].includes(Number(q.size)) ? Number(q.size) : 10; const and: object[] = [{ action: { startsWith: 'HR_' } }];
    // تعديلات الرواتب تحمل مبالغ: تظهر لمن يملك عرض الرواتب فقط.
    if (!q.pay) and.push({ NOT: { entity: 'HrPay' } });
    const s = text(q.search, 100);
    if (s) { const users = await this.prisma.user.findMany({ where: { OR: [{ displayName: { contains: s, mode: 'insensitive' } }, { username: { contains: s, mode: 'insensitive' } }] }, select: { id: true }, take: 100 }); and.push({ OR: [{ details: { contains: s, mode: 'insensitive' } }, { userId: { in: users.map((u) => u.id) } }] }); }
    if (q.entityId) and.push({ entityId: q.entityId });
    const byAction = auditActionWhere(q.kind, q.unit); if (byAction) and.push(byAction);
    if (q.from) and.push({ createdAt: { gte: dateNeed(q.from, 'من تاريخ') } });
    if (q.to) and.push({ createdAt: { lt: new Date(dateNeed(q.to, 'إلى تاريخ').getTime() + 86_400_000) } });
    const where = { AND: and };
    const [total, rows] = await Promise.all([this.prisma.auditLog.count({ where }), this.prisma.auditLog.findMany({ where, orderBy: { createdAt: 'desc' }, skip: (page - 1) * size, take: size })]);
    const users = new Map((await this.prisma.user.findMany({ where: { id: { in: rows.map((r) => r.userId).filter((x): x is string => !!x) } }, select: { id: true, displayName: true, username: true } })).map((u) => [u.id, u.displayName || u.username || 'مستخدم']));
    const employee = await this.auditEmployees(rows.map((r) => r.entityId).filter((x): x is string => !!x));
    return { total, page, pages: Math.max(1, Math.ceil(total / size)), rows: rows.map((r) => { let d: { summary?: string; changes?: Change[] } = {}; try { d = JSON.parse(r.details ?? '{}'); } catch { /* سجل قديم */ } return { id: r.id, action: r.action, entity: r.entity, kind: auditKind(r.action), unit: auditUnit(r.action), employee: employee.get(r.entityId ?? '') ?? null, at: r.createdAt, by: r.userId ? users.get(r.userId) ?? 'مستخدم محذوف' : 'النظام', summary: d.summary ?? '', changes: d.changes ?? [] }; }) };
  }

  // الموظف الذي تخصّه كل عملية (من ملفه أو عقده أو طلب إجازته).
  private async auditEmployees(ids: string[]) {
    const select = { fullName: true, number: true, user: { select: { role: { select: { code: true } } } } } as const; const where = { id: { in: ids } };
    const [own, contracts, leaves] = await Promise.all([this.prisma.hrEmployee.findMany({ where, select: { id: true, ...select } }), this.prisma.hrContract.findMany({ where, select: { id: true, employee: { select } } }), this.prisma.hrLeaveRequest.findMany({ where, select: { id: true, employee: { select } } })]);
    return new Map([...own.map((e) => ({ id: e.id, employee: e })), ...contracts, ...leaves].map(({ id, employee: e }) => [id, { name: e.fullName, number: e.number, account: e.user ? ACCOUNT_TYPE_LABEL[e.user.role.code as AccountType] ?? null : null }]));
  }
}
