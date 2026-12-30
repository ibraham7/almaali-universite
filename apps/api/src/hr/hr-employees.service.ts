import { tr, trLater } from '../i18n/index.js';
import { BadRequestException, ConflictException, Injectable, Logger, NotFoundException, type OnModuleDestroy, type OnModuleInit } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';
import type { Prisma } from '../generated/prisma/client.js';
import type { Actor } from '../access-control/access-control.service.js';
import { notifyUsers } from '../notifications/notify.js';
import { HrCoreService, dateNeed, dateOrNull, day, need, num, numOrNull, text, today, type Change, type Tx } from './hr-core.service.js';
import { toDate } from './hr-calc.js';
import { CATEGORIES, RECORD_KINDS } from './hr-defs.js';
import { UPDATE_TEXT, updateText } from './hr-updates.js';

type Body = Record<string, unknown>;
const GENDER: Record<string, string> = { MALE: 'ذكر', FEMALE: 'أنثى' };
const MARITAL: Record<string, string> = { SINGLE: 'أعزب', MARRIED: 'متزوج', DIVORCED: 'مطلق', WIDOWED: 'أرمل' };
const TEXTS: Array<[string, string, number]> = [['fatherName', 'اسم الأب', 80], ['motherName', 'اسم الأم', 80], ['nationalId', 'الرقم الوطني', 40], ['nationality', 'الجنسية', 60], ['birthPlace', 'مكان الولادة', 80], ['phone', 'الهاتف', 40], ['email', 'البريد الإلكتروني', 120], ['address', 'العنوان', 200], ['emergencyContact', 'جهة اتصال للطوارئ', 150], ['attendanceCode', 'رقم البصمة', 40], ['note', 'ملاحظات', 1000], ['generalSpecialty', 'الاختصاص العام', 120], ['fineSpecialty', 'الاختصاص الدقيق', 120]];
const DATES: Array<[string, string]> = [['birthDate', 'تاريخ الولادة'], ['hireDate', 'تاريخ التعيين'], ['startDate', 'تاريخ المباشرة'], ['endDate', 'تاريخ انتهاء الخدمة']];
// الحقول المرتبطة بقائمة: المفتاح، التسمية، نوع القائمة.
const LISTS: Array<[string, string, string]> = [['classificationId', 'التصنيف الوظيفي', 'CLASSIFICATION'], ['jobTitleId', 'المسمى الوظيفي', 'JOB_TITLE'], ['rankId', 'الرتبة العلمية', 'RANK'], ['statusId', 'الحالة الوظيفية', 'STATUS'], ['unitId', 'الإدارة', 'UNIT']];
const JOB_LABEL: Record<string, string> = { category: 'الفئة', ...Object.fromEntries(LISTS.map(([k, l]) => [k, l])), collegeId: 'الكلية', departmentId: 'القسم', managerId: 'المدير المباشر', scheduleId: 'نظام الدوام', ...Object.fromEntries(DATES) };
// ما يحق لكل أثر قرار أن يغيّره في الملف.
const DECISION_FIELDS: Record<string, string[]> = {
  APPOINT: ['category', 'classificationId', 'jobTitleId', 'rankId', 'collegeId', 'departmentId', 'unitId'], START: ['statusId'], CHANGE: ['category', 'classificationId', 'jobTitleId', 'rankId'],
  TRANSFER: ['collegeId', 'departmentId', 'unitId', 'managerId'], STATUS: ['statusId'], END: ['statusId'], NOTE: [],
};

@Injectable()
export class HrEmployeesService implements OnModuleInit, OnModuleDestroy {
  private readonly log = new Logger('HrEmployees');
  private timer?: ReturnType<typeof setInterval>;
  constructor(private readonly prisma: PrismaService, private readonly core: HrCoreService) {}

  onModuleInit() {
    if (process.env.HR_ALERTS === 'off') return;
    const run = () => this.sweep().catch((e: unknown) => this.log.error(`تعذر الفحص الدوري: ${e instanceof Error ? e.message : String(e)}`));
    setTimeout(run, 40_000).unref();
    this.timer = setInterval(run, 6 * 3600_000); this.timer.unref();
  }
  onModuleDestroy() { if (this.timer) clearInterval(this.timer); }

  // كل ست ساعات: تطبيق القرارات التي حلّ موعدها، ثم تنبيهات العقود.
  async sweep() { await this.applyDue(); await this.contractAlerts(); }

  /* ---------- أسماء العرض ---------- */

  private async labeler() {
    const [names, colleges, departments, schedules] = await Promise.all([this.core.names(), this.prisma.college.findMany({ select: { id: true, nameAr: true } }), this.prisma.department.findMany({ select: { id: true, nameAr: true } }), this.prisma.hrWorkSchedule.findMany({ select: { id: true, nameAr: true } })]);
    for (const x of [...colleges, ...departments, ...schedules]) names.set(x.id, x.nameAr);
    return names;
  }
  private async managerNames(ids: Array<unknown>) { const list = ids.filter((x): x is string => typeof x === 'string'); return new Map((await this.prisma.hrEmployee.findMany({ where: { id: { in: list } }, select: { id: true, fullName: true } })).map((m) => [m.id, m.fullName])); }

  private async describe(before: Body, after: Body, keys: string[]): Promise<Change[]> {
    const names = await this.labeler(); (await this.managerNames([before.managerId, after.managerId])).forEach((v, k) => names.set(k, v));
    const label: Record<string, string> = { fullName: 'الاسم الكامل', gender: 'الجنس', maritalStatus: 'الحالة الاجتماعية', quotaHours: 'النصاب الخاص', ...JOB_LABEL, ...Object.fromEntries(TEXTS.map(([k, l]) => [k, l])) };
    const show = (k: string, v: unknown) => (v === null || v === undefined || v === '' ? 'غير محدد' : v instanceof Date ? day(v)! : k === 'category' ? CATEGORIES[v as keyof typeof CATEGORIES] ?? '' : k === 'gender' ? GENDER[String(v)] ?? '' : k === 'maritalStatus' ? MARITAL[String(v)] ?? '' : k.endsWith('Id') && k !== 'nationalId' ? names.get(String(v)) ?? 'محذوف' : String(v));
    return keys.filter((k) => label[k]).map((k) => ({ label: label[k], from: show(k, before[k]), to: show(k, after[k]) })).filter((c) => c.from !== c.to);
  }

  /* ---------- القائمة ---------- */

  async list(actor: Actor, q: Record<string, string | undefined>) {
    const and: Prisma.HrEmployeeWhereInput[] = [await this.core.scope(actor, 'hr.employees.view', 'hr.contracts.view', 'hr.contracts.manage', 'hr.leaves.manage', 'hr.load.view', 'hr.payroll.view')];
    const s = text(q.search, 100);
    if (s) and.push({ OR: [{ fullName: { contains: s, mode: 'insensitive' } }, { number: { contains: s, mode: 'insensitive' } }, { nationalId: { contains: s } }, { phone: { contains: s } }] });
    for (const k of ['category', 'classificationId', 'jobTitleId', 'statusId', 'collegeId', 'departmentId', 'unitId'] as const) if (q[k]) and.push({ [k]: q[k] });
    if (q.effect) and.push({ statusId: { in: await this.core.statusIds(q.effect) } });
    if (q.account === 'yes') and.push({ userId: { not: null } });
    if (q.account === 'no') and.push({ userId: null });
    const page = Math.max(1, Number(q.page) || 1); const size = q.all ? 5000 : 25;
    const [total, rows, names] = await Promise.all([
      this.prisma.hrEmployee.count({ where: { AND: and } }),
      this.prisma.hrEmployee.findMany({ where: { AND: and }, orderBy: { fullName: 'asc' }, skip: q.all ? 0 : (page - 1) * size, take: size, include: { college: { select: { nameAr: true } }, department: { select: { nameAr: true } }, user: { select: { status: true } } } }),
      this.core.names(),
    ]);
    const effects = new Map((await this.core.lookups(['STATUS'])).map((x) => [x.id, String(x.meta.effect)]));
    return { total, page, pages: Math.max(1, Math.ceil(total / size)), rows: rows.map((e) => ({
      id: e.id, number: e.number, fullName: e.fullName, category: e.category, classification: names.get(e.classificationId ?? '') ?? null, jobTitle: names.get(e.jobTitleId ?? '') ?? null, rank: names.get(e.rankId ?? '') ?? null,
      status: names.get(e.statusId) ?? null, effect: effects.get(e.statusId) ?? 'ACTIVE', college: e.college?.nameAr ?? null, department: e.department?.nameAr ?? null, unit: names.get(e.unitId ?? '') ?? null, phone: e.phone, hireDate: day(e.hireDate), account: e.user ? (e.user.status === 'ACTIVE' ? 'ACTIVE' : 'STOPPED') : 'NONE',
    })) };
  }

  // الملف الكامل. نستثني معرّف الطرف المالي: الراتب في قسم الرواتب بصلاحيته.
  async profile(id: string) {
    const e = await this.prisma.hrEmployee.findUnique({ where: { id }, include: {
      college: { select: { nameAr: true } }, department: { select: { nameAr: true } }, manager: { select: { id: true, fullName: true } }, schedule: { select: { nameAr: true } },
      user: { select: { id: true, username: true, email: true, displayName: true, status: true, lastLoginAt: true, role: { select: { name: true } } } }, teacher: { select: { id: true, name: true } },
      qualifications: { orderBy: { grantedAt: 'desc' } }, records: { orderBy: [{ kind: 'asc' }, { fromDate: 'desc' }] }, _count: { select: { team: true } },
    } });
    if (!e) throw new NotFoundException(tr('common:theEmployeeDoesNotExist'));
    const names = await this.core.names(); const n = (x: string | null) => names.get(x ?? '') ?? null;
    const status = (await this.core.lookups(['STATUS'])).find((s) => s.id === e.statusId);
    const { partyId: _party, _count, ...rest } = e; void _party;
    return {
      ...rest, birthDate: day(e.birthDate), hireDate: day(e.hireDate), startDate: day(e.startDate), endDate: day(e.endDate), quotaHours: num(e.quotaHours), teamCount: _count.team,
      names: { classification: n(e.classificationId), jobTitle: n(e.jobTitleId), rank: n(e.rankId), status: n(e.statusId), unit: n(e.unitId) }, effect: String(status?.meta.effect ?? 'ACTIVE'),
      qualifications: e.qualifications.map((q) => ({ ...q, degree: n(q.degreeId), grantedAt: day(q.grantedAt) })), records: e.records.map((r) => ({ ...r, kindLabel: RECORD_KINDS[r.kind] ?? '', fromDate: day(r.fromDate), toDate: day(r.toDate) })),
    };
  }
  async get(actor: Actor, id: string) { await this.core.employee(actor, id, 'hr.employees.view'); return this.profile(id); }

  // «أحدث التحديثات» في صفحة الموظف نفسه: ما تغيّر ومتى، دون المنفّذ ولا القيم. الملاحظات الداخلية والقرارات التي لم يحن موعدها لا تظهر له.
  async updatesOf(id: string) {
    const [logs, decisions] = await Promise.all([
      this.prisma.auditLog.findMany({ where: { entity: 'HrEmployee', entityId: id, action: { in: Object.keys(UPDATE_TEXT) } }, orderBy: { createdAt: 'desc' }, take: 100, select: { id: true, action: true, details: true, createdAt: true } }),
      this.prisma.hrDecision.findMany({ where: { employeeId: id, appliedAt: { not: null }, cancelledAt: null }, orderBy: { appliedAt: 'desc' }, take: 50, select: { id: true, appliedAt: true } }),
    ]);
    const rows = logs.flatMap((l) => { const text = updateText(l.action, l.details); return text ? [{ id: l.id, at: l.createdAt, ...text }] : []; });
    return [...rows, ...decisions.map((d) => ({ id: d.id, at: d.appliedAt!, text: 'تم تحديث بياناتك الوظيفية بقرار', tone: 'JOB' }))].sort((a, b) => b.at.getTime() - a.at.getTime()).slice(0, 50);
  }

  /* ---------- الإنشاء والتعديل ---------- */

  private async jobFields(b: Body, cur: { collegeId?: string | null; departmentId?: string | null; category?: string }, selfId?: string) {
    const out: Record<string, unknown> = {};
    if (b.category !== undefined) { if (!(String(b.category) in CATEGORIES)) throw new BadRequestException(tr('hr:chooseTheCategoryAcademicOrAdministrative')); out.category = b.category; }
    const category = String(out.category ?? cur.category ?? '');
    for (const [k, label, kind] of LISTS) {
      if (b[k] === undefined) continue;
      if (!b[k]) { if (k === 'statusId') throw new BadRequestException(tr('hr:theEmploymentStatusIsRequired')); out[k] = null; continue; }
      const row = await this.core.lookup(kind, b[k], label);
      if (kind === 'CLASSIFICATION' && category && row.meta.category !== category) throw new BadRequestException(tr('hr:theSelectedClassificationDoesNotBelongTo'));
      out[k] = row.id;
    }
    if (out.category && out.category !== cur.category && b.classificationId === undefined) out.classificationId = null;
    if (b.departmentId) { const d = await this.prisma.department.findUnique({ where: { id: String(b.departmentId) } }); if (!d) throw new BadRequestException(tr('hr:theDepartmentDoesNotExist')); out.departmentId = d.id; out.collegeId = d.collegeId; if (b.collegeId && b.collegeId !== d.collegeId) throw new BadRequestException(tr('hr:theDepartmentDoesNotBelongToThe')); }
    else {
      if (b.departmentId !== undefined) out.departmentId = null;
      if (b.collegeId) { if (!(await this.prisma.college.count({ where: { id: String(b.collegeId) } }))) throw new BadRequestException(tr('common:theCollegeDoesNotExist')); out.collegeId = b.collegeId; if (b.collegeId !== cur.collegeId) out.departmentId = null; }
      else if (b.collegeId !== undefined) { out.collegeId = null; out.departmentId = null; }
    }
    if (b.managerId !== undefined) {
      if (!b.managerId) out.managerId = null;
      else {
        if (b.managerId === selfId) throw new BadRequestException(tr('hr:anEmployeeCannotBeTheirOwnManager'));
        // منع الحلقة: لا يكون المدير تابعاً للموظف نفسه.
        let up: string | null = String(b.managerId);
        for (let i = 0; up && i < 50; i += 1) { const m: { managerId: string | null } | null = await this.prisma.hrEmployee.findUnique({ where: { id: up }, select: { managerId: true } }); if (!m) { if (i === 0) throw new BadRequestException(tr('hr:theDirectManagerDoesNotExist')); break; } if (m.managerId === selfId && selfId) throw new BadRequestException(tr('hr:theSelectedManagerReportsToThisEmployee')); up = m.managerId; }
        out.managerId = b.managerId;
      }
    }
    if (b.scheduleId !== undefined) { if (b.scheduleId && !(await this.prisma.hrWorkSchedule.count({ where: { id: String(b.scheduleId) } }))) throw new BadRequestException(tr('hr:theWorkScheduleDoesNotExist')); out.scheduleId = b.scheduleId || null; }
    return out;
  }

  private async clean(b: Body, cur: Record<string, unknown> | null) {
    const out: Record<string, unknown> = {};
    if (!cur || b.fullName !== undefined) out.fullName = need(b.fullName, 'الاسم الكامل', 150);
    for (const [k, , max] of TEXTS) if (b[k] !== undefined) out[k] = text(b[k], max);
    if (typeof out.email === 'string' && !/^\S+@\S+\.\S+$/.test(out.email)) throw new BadRequestException(tr('common:theEmailIsNotValid'));
    for (const [k, label] of DATES) if (b[k] !== undefined) out[k] = dateOrNull(b[k], label);
    if (b.gender !== undefined) out.gender = String(b.gender) in GENDER ? b.gender : null;
    if (b.maritalStatus !== undefined) out.maritalStatus = String(b.maritalStatus) in MARITAL ? b.maritalStatus : null;
    if (b.quotaHours !== undefined) out.quotaHours = numOrNull(b.quotaHours, 'النصاب الأسبوعي', 0, 60);
    Object.assign(out, await this.jobFields(b, (cur ?? {}) as never, cur?.id as string | undefined));
    const v = { ...(cur ?? {}), ...out } as { birthDate?: Date | null; hireDate?: Date | null; startDate?: Date | null; endDate?: Date | null };
    if (v.birthDate && v.birthDate > new Date()) throw new BadRequestException(tr('hr:theDateOfBirthIsInThe'));
    if (v.hireDate && v.startDate && v.startDate < v.hireDate) throw new BadRequestException(tr('hr:theStartOfWorkDateIsBefore'));
    if (v.endDate && (v.startDate ?? v.hireDate) && v.endDate < (v.startDate ?? v.hireDate)!) throw new BadRequestException(tr('hr:theEndOfServiceDateIsBefore'));
    return out;
  }

  private async unique(b: Record<string, unknown>, id?: string) {
    const not = id ? { id: { not: id } } : {};
    if (b.nationalId) { const x = await this.prisma.hrEmployee.findFirst({ where: { nationalId: String(b.nationalId), ...not }, select: { fullName: true } }); if (x) throw new ConflictException(tr('hr:thisNationalIdNumberIsRegisteredTo', { fullName: x.fullName })); }
    if (b.attendanceCode) { const x = await this.prisma.hrEmployee.findFirst({ where: { attendanceCode: String(b.attendanceCode), ...not }, select: { fullName: true } }); if (x) throw new ConflictException(tr('hr:thisFingerprintNumberIsUsedByThe', { fullName: x.fullName })); }
    if (b.number) { const x = await this.prisma.hrEmployee.findFirst({ where: { number: String(b.number), ...not }, select: { fullName: true } }); if (x) throw new ConflictException(tr('hr:thisEmployeeNumberIsUsedByThe', { fullName: x.fullName })); }
  }

  // من نطاقه كلية أو قسم لا ينقل موظفاً ولا ينشئه خارج نطاقه.
  private async assertInScope(actor: Actor, key: string, e: { collegeId?: unknown; departmentId?: unknown }) {
    const w = (await this.core.scope(actor, key)) as { OR?: [{ collegeId: { in: string[] } }, { departmentId: { in: string[] } }] };
    if (w.OR && !w.OR[0].collegeId.in.includes(String(e.collegeId ?? '')) && !w.OR[1].departmentId.in.includes(String(e.departmentId ?? ''))) throw new BadRequestException(tr('hr:theCollegeOrDepartmentIsOutsideYour'));
  }

  async create(actor: Actor, b: Body) {
    if (!b.category) throw new BadRequestException(tr('hr:chooseTheCategoryAcademicOrAdministrative'));
    const data = await this.clean(b, null);
    if (!data.statusId) data.statusId = (await this.core.lookups(['STATUS'])).find((s) => s.isActive && s.meta.effect === 'ACTIVE')?.id;
    if (!data.statusId) throw new BadRequestException(tr('hr:thereIsNoActiveEmploymentStatusAdd'));
    const custom = text(b.number, 30); await this.unique({ ...data, number: custom }); await this.assertInScope(actor, 'hr.employees.manage', data);
    const row = await this.prisma.$transaction(async (tx) => {
      const number = custom ?? (await this.core.nextNumber(tx, 'employee'));
      const e = await tx.hrEmployee.create({ data: { ...data, number } as Prisma.HrEmployeeUncheckedCreateInput });
      await this.core.audit(actor, 'HR_EMPLOYEE_CREATED', 'HrEmployee', e.id, `ملف وظيفي: ${e.fullName} (${e.number})`, [], tx);
      return e;
    });
    return { id: row.id, number: row.number };
  }

  async update(actor: Actor, id: string, b: Body) {
    const cur = await this.core.employee(actor, id, 'hr.employees.manage');
    const data = await this.clean(b, cur as unknown as Record<string, unknown>);
    const number = b.number !== undefined ? need(b.number, 'الرقم الوظيفي', 30) : cur.number; if (number !== cur.number) data.number = number;
    await this.unique(data, id); await this.assertInScope(actor, 'hr.employees.manage', { ...cur, ...data });
    const changes = await this.describe(cur as unknown as Body, { ...cur, ...data }, Object.keys(data)); if (number !== cur.number) changes.unshift({ label: 'الرقم الوظيفي', from: cur.number, to: number });
    if (!changes.length) return { ok: true };
    await this.prisma.$transaction(async (tx) => { await tx.hrEmployee.update({ where: { id }, data: data as Prisma.HrEmployeeUncheckedUpdateInput }); await this.core.audit(actor, 'HR_EMPLOYEE_UPDATED', 'HrEmployee', id, `ملف وظيفي: ${cur.fullName} (${cur.number})`, changes, tx); });
    return { ok: true };
  }

  /* ---------- الاستيراد من الموجود ---------- */

  private async sources() {
    const [teachers, users] = await Promise.all([
      this.prisma.teacher.findMany({ where: { hrEmployee: null }, select: { id: true, name: true, email: true, phone: true, specialization: true, userId: true, user: { select: { hrEmployee: { select: { id: true } } } } }, orderBy: { name: 'asc' } }),
      this.prisma.user.findMany({ where: { hrEmployee: null, teacherProfile: null, role: { code: { in: ['EMPLOYEE', 'FACULTY_STAFF'] } } }, select: { id: true, displayName: true, username: true, email: true, phone: true, role: { select: { code: true } } } }),
    ]);
    return { teachers, users };
  }
  async sourceCounts() { const s = await this.sources(); return { teachers: s.teachers.length, staff: s.users.length }; }

  // ملفات للمدرّسين المسجّلين ولحسابات الموظفين الموجودة (لا ينشئ حسابات، بل يربط الموجود). من له ملف بنفس الاسم يُربط بدل أن يتكرر.
  async importExisting(actor: Actor, source: string) {
    await this.assertInScope(actor, 'hr.employees.manage', {});
    const statusId = (await this.core.lookups(['STATUS'])).find((s) => s.isActive && s.meta.effect === 'ACTIVE')?.id;
    if (!statusId) throw new BadRequestException(tr('hr:thereIsNoActiveEmploymentStatusAdd'));
    const s = await this.sources(); let created = 0, linked = 0;
    const list = source === 'TEACHERS'
      ? s.teachers.map((t) => ({ name: t.name, email: t.email, phone: t.phone, category: 'ACADEMIC', generalSpecialty: t.specialization, teacherId: t.id as string | null, userId: t.user?.hrEmployee ? null : t.userId }))
      : s.users.map((u) => ({ name: u.displayName || u.username || u.email, email: u.email, phone: u.phone, category: u.role.code === 'FACULTY_STAFF' ? 'ACADEMIC' : 'ADMIN', generalSpecialty: null, teacherId: null as string | null, userId: u.id as string | null }));
    await this.prisma.$transaction(async (tx) => {
      for (const x of list) {
        const link = { ...(x.teacherId ? { teacherId: x.teacherId } : {}), ...(x.userId ? { userId: x.userId } : {}) };
        const same = await tx.hrEmployee.findMany({ where: { fullName: x.name.trim(), ...(x.teacherId ? { teacherId: null } : { userId: null }) } });
        if (same.length === 1 && !(x.userId && same[0].userId && same[0].userId !== x.userId)) { await tx.hrEmployee.update({ where: { id: same[0].id }, data: link }); linked += 1; continue; }
        await tx.hrEmployee.create({ data: { number: await this.core.nextNumber(tx, 'employee'), fullName: x.name.trim().slice(0, 150), email: x.email, phone: x.phone, category: x.category, generalSpecialty: x.generalSpecialty, statusId, ...link } }); created += 1;
      }
      if (created + linked) await this.core.audit(actor, 'HR_EMPLOYEES_IMPORTED', 'HrEmployee', source, `${source === 'TEACHERS' ? 'إنشاء ملفات من سجل المدرّسين' : 'إنشاء ملفات من حسابات الموظفين'}: ${created} جديد، ${linked} مربوط`, [], tx);
    }, { timeout: 120_000 });
    return { created, linked };
  }

  /* ---------- حساب الدخول وسجل المدرّس ---------- */

  async accountSearch(q?: string) {
    const s = text(q, 100); if (!s || s.length < 2) return [];
    const rows = await this.prisma.user.findMany({ where: { hrEmployee: null, role: { code: { not: 'STUDENT' } }, OR: [{ displayName: { contains: s, mode: 'insensitive' } }, { username: { contains: s, mode: 'insensitive' } }, { email: { contains: s, mode: 'insensitive' } }] }, select: { id: true, displayName: true, username: true, email: true, role: { select: { name: true } } }, take: 15 });
    return rows.map((u) => ({ id: u.id, name: u.displayName || u.username || u.email, username: u.username, email: u.email, role: u.role.name }));
  }
  async linkAccount(actor: Actor, id: string, userId: string | null) {
    const e = await this.core.employee(actor, id, 'hr.accounts.manage');
    if (userId) {
      const u = await this.prisma.user.findUnique({ where: { id: userId }, include: { role: true, hrEmployee: { select: { id: true, fullName: true } } } });
      if (!u) throw new BadRequestException(tr('common:theAccountDoesNotExist'));
      if (u.role.code === 'STUDENT') throw new BadRequestException(tr('hr:anEmploymentFileCannotBeLinkedTo'));
      if (u.hrEmployee && u.hrEmployee.id !== id) throw new ConflictException(tr('hr:theAccountIsLinkedToTheFile', { fullName: u.hrEmployee.fullName }));
    }
    if ((e.userId ?? null) === (userId ?? null)) return { ok: true };
    const [a, z] = [e.userId ? await this.core.nameOf(e.userId) : 'بلا حساب', userId ? await this.core.nameOf(userId) : 'بلا حساب'];
    await this.prisma.hrEmployee.update({ where: { id }, data: { userId } });
    await this.core.audit(actor, userId ? 'HR_ACCOUNT_LINKED' : 'HR_ACCOUNT_UNLINKED', 'HrEmployee', id, `حساب دخول: ${e.fullName}`, [{ label: 'الحساب', from: a, to: z }]);
    return { ok: true };
  }
  async teacherSearch(q?: string) {
    const s = text(q, 100);
    return this.prisma.teacher.findMany({ where: { hrEmployee: null, ...(s ? { name: { contains: s, mode: 'insensitive' } } : {}) }, select: { id: true, name: true, specialization: true }, orderBy: { name: 'asc' }, take: 20 });
  }
  async linkTeacher(actor: Actor, id: string, teacherId: string | null) {
    const e = await this.core.employee(actor, id, 'hr.employees.manage');
    const t = teacherId ? await this.prisma.teacher.findUnique({ where: { id: teacherId }, include: { hrEmployee: { select: { id: true, fullName: true } } } }) : null;
    if (teacherId && !t) throw new BadRequestException(tr('hr:theInstructorDoesNotExist'));
    if (t?.hrEmployee && t.hrEmployee.id !== id) throw new ConflictException(tr('hr:theInstructorIsLinkedToTheFile', { fullName: t.hrEmployee.fullName }));
    await this.prisma.hrEmployee.update({ where: { id }, data: { teacherId } });
    await this.core.audit(actor, 'HR_TEACHER_LINKED', 'HrEmployee', id, teacherId ? `ربط ${e.fullName} بشعب المدرّس ${t!.name}` : `فك ربط ${e.fullName} عن سجل المدرّس`);
    return { ok: true };
  }

  /* ---------- المؤهلات والخبرات ---------- */

  async saveQualification(actor: Actor, employeeId: string, id: string | null, b: Body) {
    const e = await this.core.employee(actor, employeeId, 'hr.employees.manage');
    const degree = b.degreeId ? await this.core.lookup('DEGREE', b.degreeId, 'المؤهل') : null;
    const data = { degreeId: degree?.id ?? null, title: need(b.title ?? degree?.nameAr, 'اسم الشهادة', 200), generalSpecialty: text(b.generalSpecialty, 120), fineSpecialty: text(b.fineSpecialty, 120), institution: text(b.institution, 200), country: text(b.country, 80), grantedAt: dateOrNull(b.grantedAt, 'تاريخ المنح'), grade: text(b.grade, 60), note: text(b.note, 500) };
    if (id) { if (!(await this.prisma.hrQualification.updateMany({ where: { id, employeeId }, data })).count) throw new NotFoundException(tr('hr:theQualificationDoesNotExist')); }
    else await this.prisma.hrQualification.create({ data: { ...data, employeeId } });
    await this.core.audit(actor, id ? 'HR_QUALIFICATION_UPDATED' : 'HR_QUALIFICATION_CREATED', 'HrEmployee', employeeId, `مؤهل ${data.title} — ${e.fullName}`);
    return this.profile(employeeId);
  }
  async deleteQualification(actor: Actor, employeeId: string, id: string) {
    const e = await this.core.employee(actor, employeeId, 'hr.employees.manage');
    const q = await this.prisma.hrQualification.findFirst({ where: { id, employeeId } }); if (!q) throw new NotFoundException(tr('hr:theQualificationDoesNotExist'));
    await this.prisma.hrQualification.delete({ where: { id } });
    await this.core.audit(actor, 'HR_QUALIFICATION_DELETED', 'HrEmployee', employeeId, `مؤهل ${q.title} — ${e.fullName}`);
    return this.profile(employeeId);
  }
  async saveRecord(actor: Actor, employeeId: string, id: string | null, b: Body) {
    const e = await this.core.employee(actor, employeeId, 'hr.employees.manage');
    if (!(String(b.kind) in RECORD_KINDS)) throw new BadRequestException(tr('hr:chooseTheRecordType'));
    const data = { kind: String(b.kind), title: need(b.title, 'العنوان', 250), organization: text(b.organization, 200), fromDate: dateOrNull(b.fromDate, 'من تاريخ'), toDate: dateOrNull(b.toDate, 'إلى تاريخ'), details: text(b.details, 1000) };
    if (data.fromDate && data.toDate && data.toDate < data.fromDate) throw new BadRequestException(tr('common:theEndDateIsBeforeTheStart'));
    if (id) { if (!(await this.prisma.hrCareerRecord.updateMany({ where: { id, employeeId }, data })).count) throw new NotFoundException(tr('hr:theRecordDoesNotExist')); }
    else await this.prisma.hrCareerRecord.create({ data: { ...data, employeeId } });
    await this.core.audit(actor, id ? 'HR_RECORD_UPDATED' : 'HR_RECORD_CREATED', 'HrEmployee', employeeId, `${RECORD_KINDS[data.kind]}: ${data.title} — ${e.fullName}`);
    return this.profile(employeeId);
  }
  async deleteRecord(actor: Actor, employeeId: string, id: string) {
    const e = await this.core.employee(actor, employeeId, 'hr.employees.manage');
    const r = await this.prisma.hrCareerRecord.findFirst({ where: { id, employeeId } }); if (!r) throw new NotFoundException(tr('hr:theRecordDoesNotExist'));
    await this.prisma.hrCareerRecord.delete({ where: { id } });
    await this.core.audit(actor, 'HR_RECORD_DELETED', 'HrEmployee', employeeId, `${RECORD_KINDS[r.kind] ?? ''}: ${r.title} — ${e.fullName}`);
    return this.profile(employeeId);
  }

  /* ---------- القرارات الوظيفية ---------- */

  async decisions(actor: Actor, q: { employeeId?: string; typeId?: string; from?: string; to?: string }) {
    const employee = await this.core.scope(actor, 'hr.contracts.view');
    const rows = await this.prisma.hrDecision.findMany({ where: { employee, ...(q.employeeId ? { employeeId: q.employeeId } : {}), ...(q.typeId ? { typeId: q.typeId } : {}), effectiveAt: { ...(q.from ? { gte: dateNeed(q.from, 'من تاريخ') } : {}), ...(q.to ? { lte: dateNeed(q.to, 'إلى تاريخ') } : {}) } }, include: { employee: { select: { fullName: true, number: true } } }, orderBy: [{ effectiveAt: 'desc' }, { createdAt: 'desc' }], take: 500 });
    const names = await this.core.names(['DECISION']); const out = [];
    for (const d of rows) out.push({ id: d.id, employeeId: d.employeeId, employee: d.employee.fullName, employeeNumber: d.employee.number, typeId: d.typeId, type: names.get(d.typeId) ?? 'قرار', number: d.number, decidedAt: day(d.decidedAt), effectiveAt: day(d.effectiveAt), pending: !d.appliedAt && !d.cancelledAt, cancelled: Boolean(d.cancelledAt), cancelledBy: d.cancelledByName, note: d.note, by: d.createdByName, changes: (d.after as { changes?: Change[] }).changes ?? [] });
    return out;
  }

  async addDecision(actor: Actor, b: Body) {
    const e = await this.core.employee(actor, String(b.employeeId ?? ''), 'hr.contracts.manage');
    const type = await this.core.lookup('DECISION', b.typeId, 'نوع القرار'); const effect = String(type.meta.effect);
    const decidedAt = dateNeed(b.decidedAt, 'تاريخ القرار'); const effectiveAt = dateOrNull(b.effectiveAt, 'تاريخ النفاذ') ?? decidedAt;
    const allowed = DECISION_FIELDS[effect] ?? []; const input: Body = {};
    for (const k of allowed) if (b[k] !== undefined && b[k] !== '') input[k] = b[k];
    const fields = await this.jobFields(input, e, e.id);
    if (['CHANGE', 'TRANSFER', 'STATUS'].includes(effect) && !Object.keys(fields).some((k) => (e as unknown as Body)[k] !== fields[k])) throw new BadRequestException(tr('hr:setWhatChangesWithThisDecision'));
    const statuses = await this.core.lookups(['STATUS']);
    if (effect === 'END') {
      if (!fields.statusId) throw new BadRequestException(tr('hr:chooseTheEmploymentStatusAfterTheEnd'));
      if (statuses.find((s) => s.id === fields.statusId)?.meta.effect !== 'ENDED') throw new BadRequestException(tr('hr:chooseAStatusWhoseEffectIsService'));
      const from = e.startDate ?? e.hireDate; if (from && effectiveAt < from) throw new BadRequestException(tr('hr:theEndOfServiceDateIsBefore'));
      fields.endDate = day(effectiveAt);
    }
    if (effect === 'APPOINT') fields.hireDate = day(effectiveAt);
    if (effect === 'START') { if (e.hireDate && effectiveAt < e.hireDate) throw new BadRequestException(tr('hr:theStartOfWorkDateIsBefore')); fields.startDate = day(effectiveAt); if (!fields.statusId && statuses.find((s) => s.id === e.statusId)?.meta.effect !== 'ACTIVE') fields.statusId = statuses.find((s) => s.isActive && s.meta.effect === 'ACTIVE')?.id; }
    // العودة للعمل بعد انتهاء الخدمة تمسح تاريخ الانتهاء.
    if ((effect === 'STATUS' || effect === 'START' || effect === 'APPOINT') && e.endDate && statuses.find((s) => s.id === (fields.statusId ?? e.statusId))?.meta.effect !== 'ENDED') fields.endDate = null;
    if (effect === 'TRANSFER') await this.assertInScope(actor, 'hr.contracts.manage', { ...e, ...fields });
    const by = await this.core.nameOf(actor.id); const due = effectiveAt <= toDate(today());
    const asDates = this.asDates(fields); const changes = await this.describe(e as unknown as Body, { ...e, ...asDates }, Object.keys(fields));
    const before = Object.fromEntries(Object.keys(fields).map((k) => { const v = (e as unknown as Body)[k]; return [k, v instanceof Date ? day(v) : v ?? null]; }));
    await this.prisma.$transaction(async (tx) => {
      const d = await tx.hrDecision.create({ data: { employeeId: e.id, typeId: type.id, number: text(b.number, 60), decidedAt, effectiveAt, before: before as object, after: { fields, changes } as object, note: text(b.note, 1000), createdById: actor.id, createdByName: by } });
      if (due) await this.apply(tx, d.id, e.id, fields);
      await this.core.audit(actor, 'HR_DECISION_CREATED', 'HrEmployee', e.id, `${type.nameAr} — ${e.fullName}${due ? '' : ` (يُطبّق بتاريخ ${day(effectiveAt)})`}`, changes, tx);
    });
    // انتهاء الخدمة لا يمسّ حساب الدخول تلقائياً؛ ننبّه الواجهة ليُوقَف عند الحاجة.
    const accountActive = effect === 'END' && e.userId ? (await this.prisma.user.findUnique({ where: { id: e.userId }, select: { status: true } }))?.status === 'ACTIVE' : false;
    return { ok: true, applied: due, accountActive };
  }
  private asDates(fields: Body): Body { return Object.fromEntries(Object.entries(fields).map(([k, v]) => [k, ['hireDate', 'startDate', 'endDate'].includes(k) && typeof v === 'string' ? toDate(v) : v])); }
  private async apply(tx: Tx, id: string, employeeId: string, fields: Body) {
    if (Object.keys(fields).length) await tx.hrEmployee.update({ where: { id: employeeId }, data: this.asDates(fields) as Prisma.HrEmployeeUncheckedUpdateInput });
    await tx.hrDecision.update({ where: { id, cancelledAt: null }, data: { appliedAt: new Date() } });
  }
  async applyDue() {
    const rows = await this.prisma.hrDecision.findMany({ where: { appliedAt: null, cancelledAt: null, effectiveAt: { lte: toDate(today()) } }, include: { employee: { select: { fullName: true } } }, orderBy: { effectiveAt: 'asc' } });
    for (const d of rows) {
      try { await this.prisma.$transaction(async (tx) => { await this.apply(tx, d.id, d.employeeId, (d.after as { fields?: Body }).fields ?? {}); await this.core.audit(null, 'HR_DECISION_APPLIED', 'HrEmployee', d.employeeId, `حلّ موعد القرار — ${d.employee.fullName}`, (d.after as { changes?: Change[] }).changes ?? [], tx); }); }
      catch (e) { this.log.error(`تعذر تطبيق قرار ${d.id}: ${e instanceof Error ? e.message : String(e)}`); }
    }
    return rows.length;
  }
  async cancelDecision(actor: Actor, id: string) {
    const d = await this.prisma.hrDecision.findUnique({ where: { id } }); if (!d) throw new NotFoundException(tr('hr:theDecisionDoesNotExist'));
    const e = await this.core.employee(actor, d.employeeId, 'hr.contracts.manage');
    if (d.appliedAt) throw new BadRequestException(tr('hr:theDecisionHasBeenAppliedToThe'));
    if (d.cancelledAt) throw new BadRequestException(tr('hr:theDecisionHasAlreadyBeenCancelled'));
    const done = await this.prisma.hrDecision.updateMany({ where: { id, appliedAt: null, cancelledAt: null }, data: { cancelledAt: new Date(), cancelledByName: await this.core.nameOf(actor.id) } });
    if (!done.count) throw new ConflictException(tr('hr:theDecisionStatusHasChangedRefreshThe'));
    await this.core.audit(actor, 'HR_DECISION_CANCELLED', 'HrEmployee', e.id, `قرار لم يحن موعده (${day(d.effectiveAt)}) — ${e.fullName}`);
    return { ok: true };
  }

  /* ---------- العقود ---------- */

  static state(c: { endDate: Date | null; alertDays: number; renewal?: unknown }, effect: string, now = today()) {
    const daysLeft = c.endDate ? Math.round((c.endDate.getTime() - toDate(now).getTime()) / 86_400_000) : null;
    if (c.renewal) return { state: 'RENEWED', daysLeft };
    if (effect === 'DRAFT') return { state: 'DRAFT', daysLeft };
    if (effect === 'CLOSED') return { state: 'CLOSED', daysLeft };
    if (daysLeft === null) return { state: 'ACTIVE', daysLeft };
    return { state: daysLeft < 0 ? 'EXPIRED' : daysLeft <= c.alertDays ? 'EXPIRING' : 'ACTIVE', daysLeft };
  }

  async contracts(actor: Actor, q: { employeeId?: string; state?: string; typeId?: string; search?: string }) {
    const s = text(q.search, 100);
    const employee: Prisma.HrEmployeeWhereInput = { AND: [await this.core.scope(actor, 'hr.contracts.view'), ...(s ? [{ OR: [{ fullName: { contains: s, mode: 'insensitive' as const } }, { number: { contains: s } }, { contracts: { some: { number: { contains: s, mode: 'insensitive' as const } } } }] }] : [])] };
    const [rows, lookups] = await Promise.all([this.prisma.hrContract.findMany({ where: { employee, ...(q.employeeId ? { employeeId: q.employeeId } : {}), ...(q.typeId ? { typeId: q.typeId } : {}) }, include: { employee: { select: { fullName: true, number: true } }, renewal: { select: { id: true, number: true } }, renewedFrom: { select: { number: true } } }, orderBy: [{ endDate: 'asc' }, { startDate: 'desc' }], take: 2000 }), this.core.lookups(['CONTRACT_TYPE', 'CONTRACT_STATUS'])]);
    const by = new Map(lookups.map((l) => [l.id, l]));
    return rows.map((c) => ({ id: c.id, number: c.number, employeeId: c.employeeId, employee: c.employee.fullName, employeeNumber: c.employee.number, typeId: c.typeId, type: by.get(c.typeId)?.nameAr ?? '', statusId: c.statusId, status: by.get(c.statusId)?.nameAr ?? '', startDate: day(c.startDate), endDate: day(c.endDate), weeklyHours: num(c.weeklyHours), alertDays: c.alertDays, note: c.note, renewalNumber: c.renewal?.number ?? null, renewedFrom: c.renewedFrom?.number ?? null, ...HrEmployeesService.state(c, String(by.get(c.statusId)?.meta.effect)) })).filter((c) => !q.state || c.state === q.state);
  }

  private async cleanContract(b: Body) {
    const type = await this.core.lookup('CONTRACT_TYPE', b.typeId, 'نوع العقد'); const status = await this.core.lookup('CONTRACT_STATUS', b.statusId, 'حالة العقد');
    const startDate = dateNeed(b.startDate, 'بداية العقد'); const endDate = dateOrNull(b.endDate, 'نهاية العقد');
    if (endDate && endDate <= startDate) throw new BadRequestException(tr('hr:theContractMustEndAfterItStarts'));
    return { typeId: type.id, statusId: status.id, startDate, endDate, weeklyHours: numOrNull(b.weeklyHours, 'الساعات الأسبوعية', 0, 80), alertDays: Math.round(numOrNull(b.alertDays, 'مدة التنبيه', 1, 365) ?? 30), note: text(b.note, 1000) };
  }

  async saveContract(actor: Actor, id: string | null, b: Body) {
    const old = id ? await this.prisma.hrContract.findUnique({ where: { id }, include: { renewal: true } }) : null; if (id && !old) throw new NotFoundException(tr('common:theContractDoesNotExist'));
    const e = await this.core.employee(actor, old?.employeeId ?? String(b.employeeId ?? ''), 'hr.contracts.manage');
    if (old?.renewal) throw new BadRequestException(tr('hr:thisContractHasBeenRenewedEditThe'));
    const data = await this.cleanContract(b); const names = await this.core.names(['CONTRACT_TYPE', 'CONTRACT_STATUS']); const custom = text(b.number, 40);
    if (custom && (await this.prisma.hrContract.findFirst({ where: { number: custom, ...(id ? { id: { not: id } } : {}) } }))) throw new ConflictException(tr('hr:thisContractNumberIsAlreadyUsed'));
    const by = await this.core.nameOf(actor.id);
    return this.prisma.$transaction(async (tx) => {
      const c = old ? await tx.hrContract.update({ where: { id: old.id }, data: { ...data, ...(custom ? { number: custom } : {}), ...(day(old.endDate) !== day(data.endDate) ? { alertedFor: null } : {}) } }) : await tx.hrContract.create({ data: { ...data, employeeId: e.id, number: custom ?? (await this.core.nextNumber(tx, 'contract')), createdByName: by } });
      const changes: Change[] = old ? ([['نوع العقد', names.get(old.typeId), names.get(c.typeId)], ['حالة العقد', names.get(old.statusId), names.get(c.statusId)], ['البداية', day(old.startDate), day(c.startDate)], ['النهاية', day(old.endDate) ?? 'مفتوح', day(c.endDate) ?? 'مفتوح'], ['الساعات الأسبوعية', num(old.weeklyHours) ?? 'غير محدد', num(c.weeklyHours) ?? 'غير محدد']] as Array<[string, unknown, unknown]>).filter(([, a, z]) => String(a) !== String(z)).map(([label, a, z]) => ({ label, from: String(a ?? ''), to: String(z ?? '') })) : [];
      await this.core.audit(actor, old ? 'HR_CONTRACT_UPDATED' : 'HR_CONTRACT_CREATED', 'HrContract', c.id, `عقد ${c.number} — ${e.fullName}`, changes, tx);
      return { id: c.id, number: c.number };
    });
  }

  async renewContract(actor: Actor, id: string, b: Body) {
    const old = await this.prisma.hrContract.findUnique({ where: { id }, include: { renewal: true } }); if (!old) throw new NotFoundException(tr('common:theContractDoesNotExist'));
    const e = await this.core.employee(actor, old.employeeId, 'hr.contracts.manage');
    if (old.renewal) throw new ConflictException(tr('hr:theContractHasAlreadyBeenRenewed'));
    const statuses = await this.core.lookups(['CONTRACT_STATUS']); const active = statuses.find((s) => s.isActive && s.meta.effect === 'ACTIVE'); if (!active) throw new BadRequestException(tr('hr:thereIsNoActiveContractStatusWhose'));
    const closed = statuses.find((s) => s.meta.effect === 'CLOSED' && s.nameAr.includes('مجد')) ?? statuses.find((s) => s.meta.effect === 'CLOSED');
    const data = await this.cleanContract({ typeId: b.typeId || old.typeId, statusId: active.id, startDate: b.startDate, endDate: b.endDate, weeklyHours: b.weeklyHours ?? num(old.weeklyHours), alertDays: b.alertDays ?? old.alertDays, note: b.note });
    if (data.startDate <= old.startDate) throw new BadRequestException(tr('hr:theNewContractMustStartAfterThe'));
    const by = await this.core.nameOf(actor.id);
    return this.prisma.$transaction(async (tx) => {
      const c = await tx.hrContract.create({ data: { ...data, employeeId: e.id, number: await this.core.nextNumber(tx, 'contract'), renewedFromId: old.id, createdByName: by } });
      if (closed) await tx.hrContract.update({ where: { id: old.id }, data: { statusId: closed.id } });
      await this.core.audit(actor, 'HR_CONTRACT_RENEWED', 'HrContract', c.id, `تجديد العقد ${old.number} بالعقد ${c.number} — ${e.fullName}`, [{ label: 'النهاية', from: day(old.endDate) ?? 'مفتوح', to: day(c.endDate) ?? 'مفتوح' }], tx);
      return { id: c.id, number: c.number };
    });
  }

  async contractAlerts() {
    const active = (await this.core.lookups(['CONTRACT_STATUS'])).filter((s) => s.meta.effect === 'ACTIVE').map((s) => s.id); const ended = await this.core.statusIds('ENDED');
    const rows = await this.prisma.hrContract.findMany({ where: { statusId: { in: active }, renewal: null, endDate: { not: null }, employee: { statusId: { notIn: ended } } }, include: { employee: { select: { fullName: true } } } });
    const due = rows.filter((c) => { const s = HrEmployeesService.state(c, 'ACTIVE'); return (s.state === 'EXPIRING' || s.state === 'EXPIRED') && day(c.alertedFor) !== day(c.endDate); });
    if (!due.length) return 0;
    const users = await this.core.usersWith('hr.contracts.manage');
    for (const c of due) {
      await notifyUsers(this.prisma, users, { kind: 'HR_CONTRACT', title: trLater('hr:v0ContractOfFullname', { v0: c.endDate! < toDate(today()) ? trLater('hr:expired') : trLater('hr:expiringSoon'), fullName: c.employee.fullName }), body: trLater('hr:contractNumberEndsOnEnddate', { number: c.number, endDate: day(c.endDate) }), link: '/human-resources?tab=contracts' });
      await this.prisma.hrContract.update({ where: { id: c.id }, data: { alertedFor: c.endDate } });
    }
    return due.length;
  }
}
