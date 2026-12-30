import { tr, type Text } from '../i18n/index.js';
import { BadRequestException, ForbiddenException, Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';
import type { Prisma, QaUnit } from '../generated/prisma/client.js';
import { AccessControlService, isAdmin, type Actor } from '../access-control/access-control.service.js';
import { localToday } from '../teaching/attendance-calc.js';
import { notifyUsers } from '../notifications/notify.js';

export type Tx = Prisma.TransactionClient;
export type Body = Record<string, unknown>;
export const K = {
  view: 'quality.office.view', planning: 'quality.planning.manage', standards: 'quality.standards.manage', cycles: 'quality.evaluations.manage', review: 'quality.review.update',
  approve: 'quality.approval.approve', improve: 'quality.improvement.manage', complaints: 'quality.complaints.manage', surveys: 'quality.surveys.manage', results: 'quality.results.view',
} as const;
// من يعمل بالمكتب يرى سجلاته كلها عدا الشكاوى.
export const OFFICE = [K.view, K.planning, K.standards, K.cycles, K.review, K.approve, K.improve];
export type Side = 'OFFICER' | 'MANAGER';
export const LINK = { office: '/quality', unit: '/my-quality', complaints: '/complaints' };

@Injectable()
export class QualityCoreService {
  constructor(private readonly prisma: PrismaService, private readonly access: AccessControlService) {}

  today() { return localToday(); }

  // الشكاوى سرية: لا يقرؤها مدير النظام بحكم دوره، بل من مُنح صلاحيتها صراحةً.
  async keys(a: Actor): Promise<Set<string>> {
    if (a.role === 'STUDENT') return new Set();
    const eff = await this.access.effective(a.id); const admin = isAdmin(a);
    return new Set(eff.items.filter((i) => i.key.startsWith('quality.') && !i.denied && i.sources.some((s) => !(admin && s.type === 'BASE' && i.key === K.complaints))).map((i) => i.key));
  }
  async can(a: Actor, ...keys: string[]) { const own = await this.keys(a); return keys.some((k) => own.has(k)); }
  async need(a: Actor, ...keys: string[]) { if (!(await this.can(a, ...keys))) throw new ForbiddenException(tr('common:youDoNotHaveThePermissionRequired')); }

  sideOf(a: Actor, u: Pick<QaUnit, 'officerId' | 'managerId'>): Side | null { return u.officerId === a.id ? 'OFFICER' : u.managerId === a.id ? 'MANAGER' : null; }
  myUnits(a: Actor) { return this.prisma.qaUnit.findMany({ where: { isActive: true, OR: [{ officerId: a.id }, { managerId: a.id }] }, orderBy: [{ position: 'asc' }, { nameAr: 'asc' }] }); }

  async names(ids: Iterable<string | null | undefined>) {
    const list = [...new Set([...ids].filter((x): x is string => Boolean(x)))];
    if (!list.length) return new Map<string, string>();
    const users = await this.prisma.user.findMany({ where: { id: { in: list } }, select: { id: true, displayName: true, username: true, email: true } });
    return new Map(users.map((u) => [u.id, u.displayName?.trim() || u.username || u.email]));
  }
  async nameOf(id: string) { return (await this.names([id])).get(id) ?? 'موظف'; }
  async unitNames() { return new Map((await this.prisma.qaUnit.findMany({ select: { id: true, nameAr: true } })).map((u) => [u.id, u.nameAr])); }
  async unit(id: string) { const u = await this.prisma.qaUnit.findUnique({ where: { id } }); if (!u) throw new BadRequestException(tr('common:theUnitDoesNotExist')); return u; }

  // من يملكون الصلاحية عبر دور مُسند ساري (لإشعارهم فقط).
  async holders(...keys: string[]) {
    const rows = await this.prisma.roleAssignment.findMany({ where: { isActive: true, startsAt: { lte: new Date() }, OR: [{ endsAt: null }, { endsAt: { gt: new Date() } }], user: { status: 'ACTIVE' }, jobRole: { isActive: true, permissions: { some: { permission: { key: { in: keys } } } } } }, select: { userId: true }, take: 100 });
    // ومن مُنح الصلاحية نفسها مباشرة دون دور.
    const direct = await this.prisma.userPermissionOverride.findMany({ where: { isActive: true, effect: 'GRANT', OR: [{ expiresAt: null }, { expiresAt: { gt: new Date() } }], user: { status: 'ACTIVE' }, permission: { key: { in: keys } } }, select: { userId: true }, take: 100 });
    return [...new Set([...rows, ...direct].map((r) => r.userId))];
  }
  notify(tx: Tx, users: Array<string | null | undefined>, title: Text, body: Text | null, link: string) { return notifyUsers(tx, users, { kind: 'QUALITY', title, body, link }); }

  log(tx: Tx, a: Actor | null, action: string, entity: string, entityId: string | null, details: Record<string, unknown> = {}) {
    return tx.auditLog.create({ data: { action, entity, entityId, userId: a?.id ?? null, details: JSON.stringify(details) } });
  }

  // رقم متسلسل لكل سنة. القفل داخل المعاملة يمنع رقمين متطابقين.
  async number(tx: Tx, table: 'qaCycle' | 'qaDocument' | 'qaFinding' | 'qaComplaint', prefix: string) {
    await tx.$executeRawUnsafe('SELECT pg_advisory_xact_lock(hashtext($1))', `qa-number-${table}`);
    const head = `${prefix}-${this.today().slice(0, 4)}-`; const t = tx[table] as unknown as { findMany(a: object): Promise<Array<{ number: string }>> };
    const last = (await t.findMany({ where: { number: { startsWith: head } }, select: { number: true } })).reduce((m, r) => Math.max(m, Number(r.number.slice(head.length)) || 0), 0);
    return `${head}${String(last + 1).padStart(3, '0')}`;
  }
}
