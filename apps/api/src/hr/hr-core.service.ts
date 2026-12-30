import { tr, trTerm } from '../i18n/index.js';
import { BadRequestException, CanActivate, ExecutionContext, ForbiddenException, Injectable, NotFoundException, SetMetadata } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { PrismaService } from '../prisma/prisma.service.js';
import type { Prisma } from '../generated/prisma/client.js';
import { AccessControlService, type Actor, type Scope } from '../access-control/access-control.service.js';
import { isAdminAccount } from '../access-control/account-types.js';
import { isDay, iso, toDate, type Holidays, type Schedule, type ScheduleDay } from './hr-calc.js';
import type { Category } from './hr-defs.js';

const HR_KEY = 'hr_permission';
// صلاحية (أو أكثر، تكفي واحدة) لمسارات الموارد البشرية.
export const HrPermission = (...keys: string[]) => SetMetadata(HR_KEY, keys);

export type Tx = Prisma.TransactionClient;
export interface Change { label: string; from: string; to: string }

export const text = (v: unknown, max = 200): string | null => { const s = typeof v === 'string' ? v.trim() : ''; return s ? s.slice(0, max) : null; };
export const need = (v: unknown, label: string, max = 200) => { const s = text(v, max); if (!s) throw new BadRequestException(tr('common:labelIsRequired', { label: trTerm(label) })); return s; };
export const dateOrNull = (v: unknown, label: string) => { if (v === undefined || v === null || v === '') return null; if (!isDay(v)) throw new BadRequestException(tr('hr:labelTheDateIsNotValid', { label: trTerm(label) })); return toDate(v); };
export const dateNeed = (v: unknown, label: string) => { const d = dateOrNull(v, label); if (!d) throw new BadRequestException(tr('common:labelIsRequired', { label: trTerm(label) })); return d; };
export const numOrNull = (v: unknown, label: string, min: number, max: number) => {
  if (v === undefined || v === null || v === '') return null;
  const n = Number(v);
  if (!Number.isFinite(n) || n < min || n > max) throw new BadRequestException(tr('hr:labelTheValueMustBeBetweenMin', { label: trTerm(label), min, max }));
  return Math.round(n * 100) / 100;
};
export const today = () => iso(new Date());
export const num = (v: unknown) => (v == null ? null : Number(v));
export const day = (d: Date | null | undefined) => (d ? iso(d) : null);

@Injectable()
export class HrCoreService {
  constructor(private readonly prisma: PrismaService, private readonly access: AccessControlService) {}

  /* ---------- الوصول ---------- */

  // مدير النظام يملك صلاحيات الموارد البشرية عدا الرواتب: تفتح بالمنح الصريح فقط (كقاعدة الشؤون المالية).
  async grants(actor: Actor): Promise<Map<string, Scope[]>> {
    const eff = await this.access.effective(actor.id);
    const admin = isAdminAccount(eff.user.legacyRole);
    const out = new Map<string, Scope[]>();
    for (const item of eff.items) {
      if (item.denied || (!item.key.startsWith('hr.') && item.key !== 'requests.director.approve')) continue;
      const sources = item.sources.filter((s) => !(admin && s.type === 'BASE' && item.key.startsWith('hr.payroll.')));
      if (sources.length) out.set(item.key, sources.map((s) => ({ scopeType: s.scopeType, scopeId: s.scopeId })));
    }
    return out;
  }

  async can(actor: Actor, ...keys: string[]) { const g = await this.grants(actor); return keys.some((k) => g.has(k)); }

  // شرط الموظفين ضمن نطاق المنفّذ (الجامعة: الكل، وإلا كلياته وأقسامه).
  async scope(actor: Actor, ...keys: string[]): Promise<Prisma.HrEmployeeWhereInput> {
    const g = await this.grants(actor);
    const scopes = keys.flatMap((k) => g.get(k) ?? []);
    if (!scopes.length) throw new ForbiddenException(tr('common:youDoNotHaveThePermissionRequired'));
    if (scopes.some((s) => s.scopeType === 'UNIVERSITY')) return {};
    const pick = (t: string) => scopes.filter((s) => s.scopeType === t && s.scopeId).map((s) => s.scopeId!);
    return { OR: [{ collegeId: { in: pick('COLLEGE') } }, { departmentId: { in: pick('DEPARTMENT') } }] };
  }

  async employee(actor: Actor, id: string, ...keys: string[]) {
    const e = await this.prisma.hrEmployee.findFirst({ where: { AND: [{ id }, await this.scope(actor, ...keys)] } });
    if (!e) throw new NotFoundException(tr('hr:theEmployeeDoesNotExistOrIs'));
    return e;
  }

  async usersWith(key: string): Promise<string[]> {
    const now = new Date(); const window = { startsAt: { lte: now }, OR: [{ endsAt: null }, { endsAt: { gt: now } }] };
    const [a, o] = await Promise.all([
      this.prisma.roleAssignment.findMany({ where: { isActive: true, ...window, jobRole: { isActive: true, permissions: { some: { permission: { key } } } }, user: { status: 'ACTIVE' } }, select: { userId: true } }),
      this.prisma.userPermissionOverride.findMany({ where: { isActive: true, effect: 'GRANT', permission: { key }, OR: [{ expiresAt: null }, { expiresAt: { gt: now } }], user: { status: 'ACTIVE' } }, select: { userId: true } }),
    ]);
    const ids = [...new Set([...a, ...o].map((x) => x.userId))];
    if (ids.length) return ids;
    // لا أحد مكلّف بعد: ينبَّه مدير النظام حتى لا يضيع التنبيه.
    return (await this.prisma.user.findMany({ where: { status: 'ACTIVE', role: { code: { in: ['SUPER_ADMIN', 'SYSTEM_ADMIN'] } } }, select: { id: true } })).map((u) => u.id);
  }

  async nameOf(userId: string) {
    const u = await this.prisma.user.findUnique({ where: { id: userId }, select: { displayName: true, username: true, email: true } });
    return u?.displayName || u?.username || u?.email || 'مستخدم';
  }

  /* ---------- التدقيق ---------- */

  async audit(actor: Actor | null, action: string, entity: string, entityId: string, summary: string, changes: Change[] = [], tx: Tx = this.prisma) {
    await tx.auditLog.create({ data: { action, entity, entityId, userId: actor?.id ?? null, details: JSON.stringify({ summary, ...(changes.length ? { changes } : {}) }) } });
  }

  async nextNumber(tx: Tx, table: 'employee' | 'contract' | 'leave') {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`hr-${table}`}))`;
    const year = new Date().getFullYear();
    const prefix = table === 'employee' ? 'E' : table === 'contract' ? `EC${year}-` : `L${year}-`;
    const args = { where: { number: { startsWith: prefix } }, select: { number: true } };
    const rows = table === 'employee' ? await tx.hrEmployee.findMany(args) : table === 'contract' ? await tx.hrContract.findMany(args) : await tx.hrLeaveRequest.findMany(args);
    const last = rows.reduce((m, r) => { const n = Number(r.number.slice(prefix.length)); return Number.isInteger(n) && n > m ? n : m; }, 0);
    return `${prefix}${String(last + 1).padStart(4, '0')}`;
  }

  /* ---------- القوائم ---------- */

  async lookups(kinds?: string[]) {
    const rows = await this.prisma.hrLookup.findMany({ where: kinds ? { kind: { in: kinds } } : {}, orderBy: [{ kind: 'asc' }, { position: 'asc' }, { nameAr: 'asc' }] });
    return rows.map((r) => ({ id: r.id, kind: r.kind, nameAr: r.nameAr, meta: (r.meta ?? {}) as Record<string, unknown>, isActive: r.isActive, position: r.position }));
  }
  async names(kinds?: string[]) { const m = new Map<string, string>(); (await this.lookups(kinds)).forEach((l) => m.set(l.id, l.nameAr)); return m; }

  async lookup(kind: string, id: unknown, label: string) {
    const row = typeof id === 'string' && id ? await this.prisma.hrLookup.findUnique({ where: { id } }) : null;
    if (!row || row.kind !== kind) throw new BadRequestException(tr('hr:labelChooseAValueFromTheList', { label: trTerm(label) }));
    return { ...row, meta: (row.meta ?? {}) as Record<string, unknown> };
  }
  async statusIds(...effects: string[]) { return (await this.lookups(['STATUS'])).filter((s) => effects.includes(String(s.meta.effect))).map((s) => s.id); }

  async setting<T extends object>(key: string, fallback: T): Promise<T> {
    const row = await this.prisma.hrSetting.findUnique({ where: { key } });
    return { ...fallback, ...((row?.value ?? {}) as Partial<T>) };
  }

  /* ---------- الدوام والعطل ---------- */

  // عطل الموارد البشرية + عطل التقويم الجامعي العامة (على مستوى الجامعة وغير الملغاة).
  async holidays(from: string, to: string): Promise<Holidays> {
    const a = toDate(from), b = new Date(toDate(to).getTime() + 86_399_999);
    const [own, cal] = await Promise.all([
      this.prisma.hrHoliday.findMany({ where: { fromDate: { lte: b }, toDate: { gte: a } } }),
      this.prisma.calendarEvent.findMany({ where: { type: 'HOLIDAY', scope: 'UNIVERSITY', isCancelled: false, startAt: { lte: b }, endAt: { gte: a }, term: { status: { not: 'DRAFT' } } }, select: { startAt: true, endAt: true } }),
    ]);
    const set = new Set<string>();
    for (const r of [...own.map((h) => [h.fromDate, h.toDate] as const), ...cal.map((e) => [e.startAt, e.endAt] as const)]) {
      for (let t = Math.max(toDate(iso(r[0])).getTime(), a.getTime()); t <= Math.min(r[1].getTime(), b.getTime()); t += 86_400_000) set.add(iso(new Date(t)));
    }
    return set;
  }

  // نظام الدوام للموظف: الخاص به، ثم نظام تصنيفه، ثم نظام فئته، ثم الافتراضي.
  async scheduleResolver() {
    const all = (await this.prisma.hrWorkSchedule.findMany({ where: { isActive: true } })).map((s) => ({ ...s, plan: { days: s.days as unknown as ScheduleDay[], graceMinutes: s.graceMinutes } as Schedule }));
    return (e: { scheduleId: string | null; classificationId: string | null; category: string }) =>
      all.find((s) => s.id === e.scheduleId) ?? all.find((s) => e.classificationId && s.appliesTo.includes(e.classificationId)) ?? all.find((s) => s.appliesTo.includes(e.category as Category)) ?? all.find((s) => s.isDefault) ?? null;
  }
}

@Injectable()
export class HrGuard implements CanActivate {
  constructor(private readonly reflector: Reflector, private readonly core: HrCoreService) {}
  async canActivate(context: ExecutionContext): Promise<boolean> {
    const keys = this.reflector.get<string[] | undefined>(HR_KEY, context.getHandler());
    if (!keys?.length) return true;
    const user = context.switchToHttp().getRequest<{ user?: Actor }>().user;
    if (user && (await this.core.can(user, ...keys))) return true;
    throw new ForbiddenException(tr('common:youDoNotHaveThePermissionRequired'));
  }
}
