import { tr, trTerm } from '../i18n/index.js';
import { BadRequestException, ForbiddenException, Injectable, Logger, NotFoundException, OnModuleInit } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';
import type { AccessScopeType, DelegationKind, OverrideEffect } from '../generated/prisma/client.js';
import { CONFLICT_RULES, MODULE_LABELS, PERMISSIONS, SEEDED_ROLES, SYSTEM_ROLES } from './permissions.defs.js';
import { isAccountType, isAdminAccount } from './account-types.js';

export interface Actor { id: string; role: string; roles?: string[]; accountType?: string }
// مدير النظام أو مدير النظام الأعلى: يملكان كل الصلاحيات.
// صلاحيات الشؤون المالية لا تأتي من صلاحيات مدير النظام الشاملة، فيجوز منحها أو تفويضها له صراحةً.
const financeOnly = (keys: string[]) => keys.length > 0 && keys.every((k) => k.startsWith('finance.'));
export const isAdmin = (actor: Actor) => isAdminAccount(actor.role) || isAdminAccount(actor.accountType);
// مدير النظام الأعلى وحده: تعريف الأدوار وصلاحياتها وإدارة حسابات المدير الأعلى.
export const isSuperAdmin = (actor: Actor) => actor.accountType === 'SUPER_ADMIN' || actor.role === 'SUPER_ADMIN' || Boolean(actor.roles?.includes('SUPER_ADMIN'));
export interface Scope { scopeType: AccessScopeType; scopeId: string | null }
export interface PermissionSource extends Scope { type: 'BASE' | 'ROLE' | 'DELEGATION' | 'GRANT'; label: string; scopeLabel: string; until: Date | null }
export interface EffectivePermission {
  key: string; nameAr: string; description: string; module: string; moduleLabel: string; page: string; action: string; sensitive: boolean; enforced: boolean;
  sources: PermissionSource[]; denied: { reason: string | null } | null;
}

const SCOPE_TYPES: AccessScopeType[] = ['UNIVERSITY', 'COLLEGE', 'DEPARTMENT', 'PROGRAM'];
const MAX_DELEGATION_DAYS = 366;

@Injectable()
export class AccessControlService implements OnModuleInit {
  private readonly log = new Logger(AccessControlService.name);
  constructor(private readonly prisma: PrismaService) {}

  async onModuleInit() {
    try { await this.sync(); } catch (error) { this.log.error(`فشلت مزامنة سجل الصلاحيات: ${error instanceof Error ? error.message : String(error)}`); }
  }

  /* ---------- المزامنة من السجل البرمجي ---------- */

  // تُحدَّث تعريفات الصلاحيات دائماً من الكود. الأدوار النظامية تُنشأ مرة واحدة بصلاحياتها الابتدائية ولا تُستبدل لاحقاً.
  async sync() {
    for (const def of PERMISSIONS) {
      const data = { nameAr: def.nameAr, description: def.description, module: def.module, page: def.page, action: def.action, isSensitive: Boolean(def.sensitive), isEnforced: Boolean(def.enforced), isActive: true };
      await this.prisma.permission.upsert({ where: { key: def.key }, update: data, create: { key: def.key, ...data } });
    }
    await this.prisma.permission.updateMany({ where: { key: { notIn: PERMISSIONS.map((p) => p.key) } }, data: { isActive: false } });
    const byKey = new Map((await this.prisma.permission.findMany({ select: { id: true, key: true } })).map((p) => [p.key, p.id]));
    const link = (keys: string[]) => keys.filter((k) => byKey.has(k)).map((k) => ({ permissionId: byKey.get(k)! }));
    for (const role of SYSTEM_ROLES) {
      if (await this.prisma.jobRole.findUnique({ where: { legacyRole: role.legacy } })) continue;
      await this.prisma.jobRole.create({ data: { code: role.code, nameAr: role.nameAr, description: role.description, isSystem: true, legacyRole: role.legacy, permissions: { create: role.keys === 'ALL' ? [] : link(role.keys) } } });
    }
    for (const role of SEEDED_ROLES) {
      if (await this.prisma.jobRole.findUnique({ where: { code: role.code } })) continue;
      await this.prisma.jobRole.create({ data: { code: role.code, nameAr: role.nameAr, description: role.description, permissions: { create: link(role.keys) } } });
    }
  }

  /* ---------- الصلاحيات الفعلية ---------- */

  private now() { return new Date(); }

  private async scopeLabels(scopes: Scope[]) {
    const ids = (t: AccessScopeType) => [...new Set(scopes.filter((s) => s.scopeType === t && s.scopeId).map((s) => s.scopeId!))];
    const [colleges, departments, programs] = await Promise.all([
      this.prisma.college.findMany({ where: { id: { in: ids('COLLEGE') } }, select: { id: true, nameAr: true } }),
      this.prisma.department.findMany({ where: { id: { in: ids('DEPARTMENT') } }, select: { id: true, nameAr: true } }),
      this.prisma.program.findMany({ where: { id: { in: ids('PROGRAM') } }, select: { id: true, nameAr: true } }),
    ]);
    const map = new Map<string, string>();
    colleges.forEach((c) => map.set(`COLLEGE:${c.id}`, `كلية ${c.nameAr}`));
    departments.forEach((c) => map.set(`DEPARTMENT:${c.id}`, `قسم ${c.nameAr}`));
    programs.forEach((c) => map.set(`PROGRAM:${c.id}`, `برنامج ${c.nameAr}`));
    return (s: Scope) => (s.scopeType === 'UNIVERSITY' || !s.scopeId ? 'الجامعة' : map.get(`${s.scopeType}:${s.scopeId}`) ?? 'نطاق محذوف');
  }

  async effective(userId: string) {
    const user = await this.prisma.user.findUnique({ where: { id: userId }, select: { id: true, username: true, email: true, displayName: true, status: true, lastLoginAt: true, role: { select: { code: true, name: true } } } });
    if (!user) throw new NotFoundException(tr('common:theUserDoesNotExist'));
    const now = this.now();
    const perms = await this.prisma.permission.findMany({ where: { isActive: true } });
    const defByKey = new Map(perms.map((p) => [p.key, p]));
    const byKey = new Map<string, EffectivePermission>();
    const ensure = (key: string) => {
      const p = defByKey.get(key);
      if (!p) return null;
      let item = byKey.get(key);
      if (!item) {
        item = { key, nameAr: p.nameAr, description: p.description, module: p.module, moduleLabel: MODULE_LABELS[p.module] ?? p.module, page: p.page, action: p.action, sensitive: p.isSensitive, enforced: p.isEnforced, sources: [], denied: null };
        byKey.set(key, item);
      }
      return item;
    };
    type Raw = { key: string; type: PermissionSource['type']; label: string; scopeType: AccessScopeType; scopeId: string | null; until: Date | null };
    const raws: Raw[] = [];
    const uni = { scopeType: 'UNIVERSITY' as AccessScopeType, scopeId: null };

    // 1) الدور الأساسي (نظامي مقابل دور الدخول). مدير النظام: كل الصلاحيات.
    const base = await this.prisma.jobRole.findUnique({ where: { legacyRole: user.role.code }, include: { permissions: { include: { permission: true } } } });
    if (base?.isActive) {
      const keys = isAdminAccount(user.role.code) ? perms.map((p) => p.key) : base.permissions.map((rp) => rp.permission.key);
      keys.forEach((key) => raws.push({ key, type: 'BASE', label: tr('system:primaryRoleNamear', { nameAr: trTerm(base.nameAr) }), ...uni, until: null }));
    }
    // 2) الأدوار المسندة
    const assignments = await this.prisma.roleAssignment.findMany({ where: { userId, isActive: true, startsAt: { lte: now }, OR: [{ endsAt: null }, { endsAt: { gt: now } }], jobRole: { isActive: true } }, include: { jobRole: { include: { permissions: { include: { permission: true } } } } } });
    for (const a of assignments) a.jobRole.permissions.forEach((rp) => raws.push({ key: rp.permission.key, type: 'ROLE', label: tr('system:roleNamear', { nameAr: trTerm(a.jobRole.nameAr) }), scopeType: a.scopeType, scopeId: a.scopeId, until: a.endsAt }));
    // 3) التفويضات السارية
    const delegations = await this.prisma.delegation.findMany({ where: { toUserId: userId, status: 'ACTIVE', startsAt: { lte: now }, endsAt: { gt: now } }, include: { permission: true, jobRole: { include: { permissions: { include: { permission: true } } } }, fromUser: { select: { displayName: true, username: true } } } });
    for (const g of delegations) {
      const from = g.fromUser.displayName ?? g.fromUser.username ?? '—';
      if (g.kind === 'PERMISSION' && g.permission) raws.push({ key: g.permission.key, type: 'DELEGATION', label: tr('system:delegationFromFrom', { from }), scopeType: g.scopeType, scopeId: g.scopeId, until: g.endsAt });
      if (g.kind === 'ROLE' && g.jobRole?.isActive) g.jobRole.permissions.forEach((rp) => raws.push({ key: rp.permission.key, type: 'DELEGATION', label: tr('system:delegationOfTheRoleNamearFromFrom', { nameAr: trTerm(g.jobRole!.nameAr), from }), scopeType: g.scopeType, scopeId: g.scopeId, until: g.endsAt }));
    }
    // 4) المنح والسحب المباشر
    const overrides = await this.prisma.userPermissionOverride.findMany({ where: { userId, isActive: true, OR: [{ expiresAt: null }, { expiresAt: { gt: now } }] }, include: { permission: true } });
    for (const o of overrides) if (o.effect === 'GRANT') raws.push({ key: o.permission.key, type: 'GRANT', label: tr('system:directGrantToTheUser'), scopeType: o.scopeType, scopeId: o.scopeId, until: o.expiresAt });

    const labeler = await this.scopeLabels(raws);
    for (const raw of raws) ensure(raw.key)?.sources.push({ type: raw.type, label: raw.label, scopeType: raw.scopeType, scopeId: raw.scopeId, scopeLabel: labeler(raw), until: raw.until });
    for (const o of overrides) if (o.effect === 'DENY') { const item = ensure(o.permission.key); if (item) item.denied = { reason: o.reason }; }
    const items = [...byKey.values()].sort((a, b) => a.module.localeCompare(b.module) || a.key.localeCompare(b.key));
    return { user: { id: user.id, username: user.username, email: user.email, displayName: user.displayName, status: user.status, legacyRole: user.role.code, roleName: user.role.name, lastLoginAt: user.lastLoginAt }, items };
  }

  // مفاتيح الصلاحيات السارية فعلاً (بعد السحب) مع نطاقاتها: للحارس وللتحقق من حدود المنفّذ.
  async grants(userId: string): Promise<Map<string, Scope[]>> {
    const { items } = await this.effective(userId);
    return new Map(items.filter((i) => !i.denied && i.sources.length).map((i) => [i.key, i.sources.map((s) => ({ scopeType: s.scopeType, scopeId: s.scopeId }))]));
  }

  async has(actor: Actor, keys: string[]) {
    if (isAdmin(actor)) return true;
    const grants = await this.grants(actor.id);
    return keys.some((k) => grants.has(k));
  }

  // هل يملك المنفّذ أيّاً من الصلاحيات ضمن نطاق الهدف؟ (للمسارات التي تتحقق من النطاق: كشوف العلامات...)
  async hasWithin(actor: Actor, keys: string[], target: Scope) {
    if (isAdmin(actor)) return true;
    const grants = await this.grants(actor.id);
    for (const key of keys) {
      const scopes = grants.get(key);
      if (scopes && (await this.within(scopes, target))) return true;
    }
    return false;
  }

  // يحسب صلاحيات المنفّذ مرة واحدة ويعيد دالة تفحص أي مفتاح ضمن نطاق الهدف (تجنباً لتكرار الاستعلامات).
  async scopeChecker(actor: Actor, target: Scope): Promise<(key: string) => Promise<boolean>> {
    if (isAdmin(actor)) return async () => true;
    const grants = await this.grants(actor.id);
    return async (key: string) => {
      const scopes = grants.get(key);
      return Boolean(scopes && (await this.within(scopes, target)));
    };
  }

  /* ---------- النطاق ---------- */

  private async ancestry(scope: Scope): Promise<Scope[]> {
    const chain: Scope[] = [{ scopeType: 'UNIVERSITY', scopeId: null }];
    if (scope.scopeType === 'COLLEGE' && scope.scopeId) chain.push(scope);
    if (scope.scopeType === 'DEPARTMENT' && scope.scopeId) {
      const dep = await this.prisma.department.findUnique({ where: { id: scope.scopeId }, select: { collegeId: true } });
      if (dep) chain.push({ scopeType: 'COLLEGE', scopeId: dep.collegeId });
      chain.push(scope);
    }
    if (scope.scopeType === 'PROGRAM' && scope.scopeId) {
      const prog = await this.prisma.program.findUnique({ where: { id: scope.scopeId }, select: { collegeId: true, department: { select: { id: true, collegeId: true } } } });
      const collegeId = prog?.collegeId ?? prog?.department?.collegeId;
      if (collegeId) chain.push({ scopeType: 'COLLEGE', scopeId: collegeId });
      if (prog?.department) chain.push({ scopeType: 'DEPARTMENT', scopeId: prog.department.id });
      chain.push(scope);
    }
    return chain;
  }

  // هل نطاق الهدف داخل أحد نطاقات المنفّذ؟ (الجامعة تشمل الكل، الكلية تشمل أقسامها وبرامجها...)
  private async within(actorScopes: Scope[], target: Scope) {
    const chain = await this.ancestry(target);
    return actorScopes.some((a) => chain.some((c) => c.scopeType === a.scopeType && (c.scopeId ?? null) === (a.scopeId ?? null)));
  }

  private normalizeScope(scopeType: unknown, scopeId: unknown): Scope {
    const type = SCOPE_TYPES.includes(scopeType as AccessScopeType) ? (scopeType as AccessScopeType) : 'UNIVERSITY';
    if (type === 'UNIVERSITY') return { scopeType: type, scopeId: null };
    if (typeof scopeId !== 'string' || !scopeId) throw new BadRequestException(tr('system:setTheCollegeDepartmentOrProgramFor'));
    return { scopeType: type, scopeId };
  }

  private async assertScopeExists(scope: Scope) {
    if (scope.scopeType === 'UNIVERSITY') return;
    const found = scope.scopeType === 'COLLEGE' ? await this.prisma.college.findUnique({ where: { id: scope.scopeId! }, select: { id: true } })
      : scope.scopeType === 'DEPARTMENT' ? await this.prisma.department.findUnique({ where: { id: scope.scopeId! }, select: { id: true } })
        : await this.prisma.program.findUnique({ where: { id: scope.scopeId! }, select: { id: true } });
    if (!found) throw new BadRequestException(tr('system:theSelectedScopeDoesNotExist'));
  }

  // قيود غير المدير (مدير وحدة مثلاً): داخل نطاقه، بما يملكه هو فقط، لا صلاحيات حساسة، ولا على نفسه ولا على مدير نظام.
  private async assertDelegable(actor: Actor, manageKey: string, targetUserId: string, scope: Scope, permissionKeys: string[]) {
    if (isAdmin(actor)) {
      if (!isSuperAdmin(actor)) {
        const t = await this.prisma.user.findUnique({ where: { id: targetUserId }, select: { role: { select: { code: true } } } });
        if (t?.role.code === 'SUPER_ADMIN') throw new ForbiddenException(tr('system:onlyTheSuperAdministratorCanEditThe'));
      }
      return;
    }
    if (targetUserId === actor.id) throw new ForbiddenException(tr('system:youCannotEditYourOwnPermissions'));
    const target = await this.prisma.user.findUnique({ where: { id: targetUserId }, select: { role: { select: { code: true } } } });
    if (!target) throw new NotFoundException(tr('common:theUserDoesNotExist'));
    if (isAdminAccount(target.role.code) && !financeOnly(permissionKeys)) throw new ForbiddenException(tr('system:theSystemAdministratorsPermissionsCannotBeEdited'));
    const grants = await this.grants(actor.id);
    if (!(await this.within(grants.get(manageKey) ?? [], scope))) throw new ForbiddenException(tr('system:thisScopeIsOutsideYourUnit'));
    const defs = new Map((await this.prisma.permission.findMany({ where: { key: { in: permissionKeys } } })).map((p) => [p.key, p]));
    for (const key of permissionKeys) {
      if (defs.get(key)?.isSensitive) throw new ForbiddenException(tr('system:onlyTheSystemAdministratorCanGrantSensitive'));
      const own = grants.get(key);
      if (!own || !(await this.within(own, scope))) throw new ForbiddenException(tr('system:youDoNotHaveThePermissionV0', { v0: defs.get(key)?.nameAr ?? key }));
    }
  }

  private audit(action: string, entity: string, entityId: string | null, userId: string, details: unknown) {
    return this.prisma.auditLog.create({ data: { action, entity, entityId, userId, details: JSON.stringify(details) } });
  }

  // منع تصعيد الامتيازات عبر صفحة المستخدمين: من يملك صلاحية «تعديل الحسابات» بالتفويض لا يلمس مديري النظام ولا يمنح دورهم.
  async assertCanTouchUser(actor: Actor, targetUserId?: string, newRole?: string) {
    const target = targetUserId ? await this.prisma.user.findUnique({ where: { id: targetUserId }, select: { role: { select: { code: true } } } }) : null;
    if (!isSuperAdmin(actor) && (newRole === 'SUPER_ADMIN' || target?.role.code === 'SUPER_ADMIN')) throw new ForbiddenException(tr('system:onlyTheSuperAdministratorManagesSuperAdministrator'));
    if (isAdmin(actor)) return;
    if (isAdminAccount(newRole)) throw new ForbiddenException(tr('system:onlyTheSystemAdministratorCanGrantThe'));
    if (isAdminAccount(target?.role.code)) throw new ForbiddenException(tr('system:theSystemAdministratorsAccountCannotBeEdited'));
  }

  /* ---------- السجل المركزي ---------- */

  async permissions(filters: { module?: string; action?: string; sensitive?: string; q?: string }) {
    const q = filters.q?.trim().toLowerCase();
    const rows = await this.prisma.permission.findMany({ where: { isActive: true, ...(filters.module ? { module: filters.module } : {}), ...(filters.action ? { action: filters.action as never } : {}), ...(filters.sensitive === 'true' ? { isSensitive: true } : filters.sensitive === 'false' ? { isSensitive: false } : {}) }, include: { _count: { select: { roles: true } } }, orderBy: [{ module: 'asc' }, { page: 'asc' }, { key: 'asc' }] });
    return rows.filter((p) => !q || `${p.key} ${p.nameAr} ${p.description}`.toLowerCase().includes(q)).map((p) => ({ id: p.id, key: p.key, nameAr: p.nameAr, description: p.description, module: p.module, moduleLabel: MODULE_LABELS[p.module] ?? p.module, page: p.page, action: p.action, sensitive: p.isSensitive, enforced: p.isEnforced, rolesCount: p._count.roles }));
  }

  /* ---------- الأدوار ---------- */

  private async roleUsersCount(role: { id: string; legacyRole: string | null }) {
    const now = this.now();
    const [assigned, base] = await Promise.all([
      this.prisma.roleAssignment.findMany({ where: { jobRoleId: role.id, isActive: true, startsAt: { lte: now }, OR: [{ endsAt: null }, { endsAt: { gt: now } }] }, select: { userId: true }, distinct: ['userId'] }),
      role.legacyRole ? this.prisma.user.count({ where: { role: { code: role.legacyRole as never }, status: 'ACTIVE' } }) : Promise.resolve(0),
    ]);
    return assigned.length + base;
  }

  async roles(filters: { q?: string; status?: string }) {
    const q = filters.q?.trim().toLowerCase();
    const rows = await this.prisma.jobRole.findMany({ where: { ...(filters.status === 'active' ? { isActive: true } : filters.status === 'inactive' ? { isActive: false } : {}) }, include: { _count: { select: { permissions: true } } }, orderBy: [{ isSystem: 'desc' }, { nameAr: 'asc' }] });
    const total = await this.prisma.permission.count({ where: { isActive: true } });
    const list = rows.filter((r) => !q || `${r.nameAr} ${r.code} ${r.description ?? ''}`.toLowerCase().includes(q));
    return Promise.all(list.map(async (r) => ({ id: r.id, code: r.code, nameAr: r.nameAr, description: r.description, isActive: r.isActive, isSystem: r.isSystem, permissionsCount: isAdminAccount(r.legacyRole) ? total : r._count.permissions, usersCount: await this.roleUsersCount(r) })));
  }

  async roleDetails(id: string) {
    const role = await this.prisma.jobRole.findUnique({ where: { id }, include: { permissions: { include: { permission: true } } } });
    if (!role) throw new NotFoundException(tr('system:theRoleDoesNotExist'));
    const now = this.now();
    const assignments = await this.prisma.roleAssignment.findMany({ where: { jobRoleId: id, isActive: true, startsAt: { lte: now }, OR: [{ endsAt: null }, { endsAt: { gt: now } }] }, include: { user: { select: { id: true, username: true, displayName: true } } }, orderBy: { createdAt: 'desc' }, take: 200 });
    const labeler = await this.scopeLabels(assignments);
    const baseUsers = role.legacyRole ? await this.prisma.user.findMany({ where: { role: { code: role.legacyRole }, status: 'ACTIVE' }, select: { id: true, username: true, displayName: true }, take: 100, orderBy: { username: 'asc' } }) : [];
    const all = isAdminAccount(role.legacyRole) ? await this.prisma.permission.findMany({ where: { isActive: true } }) : role.permissions.map((rp) => rp.permission).filter((p) => p.isActive);
    return {
      id: role.id, code: role.code, nameAr: role.nameAr, description: role.description, isActive: role.isActive, isSystem: role.isSystem, locked: isAdminAccount(role.legacyRole),
      permissionKeys: all.map((p) => p.key),
      users: [
        ...baseUsers.map((u) => ({ id: u.id, username: u.username, displayName: u.displayName, via: 'الدور الأساسي', scopeLabel: 'الجامعة', assignmentId: null as string | null })),
        ...assignments.map((a) => ({ id: a.user.id, username: a.user.username, displayName: a.user.displayName, via: 'إسناد', scopeLabel: labeler(a), assignmentId: a.id })),
      ],
    };
  }

  private cleanCode(code: unknown) {
    const value = typeof code === 'string' ? code.trim().toUpperCase().replace(/[^A-Z0-9_]/g, '_') : '';
    if (!/^[A-Z][A-Z0-9_]{2,39}$/.test(value)) throw new BadRequestException(tr('system:roleCodeUppercaseEnglishLettersDigitsAnd'));
    return value;
  }

  private async resolveKeys(keys: unknown) {
    const list = Array.isArray(keys) ? [...new Set(keys.filter((k): k is string => typeof k === 'string'))] : [];
    const found = await this.prisma.permission.findMany({ where: { key: { in: list }, isActive: true }, select: { id: true, key: true } });
    if (found.length !== list.length) throw new BadRequestException(tr('system:somePermissionsDoNotExistInThe'));
    return found;
  }

  // تعريف الأدوار وصلاحياتها من مسؤوليات مدير النظام الأعلى (إدارة الصلاحيات والأمان).
  private assertSuper(actor: Actor) {
    if (!isSuperAdmin(actor)) throw new ForbiddenException(tr('system:onlyTheSuperAdministratorCanEditRoles'));
  }

  async createRole(body: { code?: string; nameAr?: string; description?: string; permissionKeys?: string[] }, actor: Actor) {
    this.assertSuper(actor);
    const nameAr = body.nameAr?.trim();
    if (!nameAr || nameAr.length < 3) throw new BadRequestException(tr('system:theRoleNameIsRequiredAtLeast'));
    const code = this.cleanCode(body.code);
    if (await this.prisma.jobRole.findUnique({ where: { code } })) throw new BadRequestException(tr('system:thisRoleCodeIsAlreadyUsed'));
    const perms = await this.resolveKeys(body.permissionKeys ?? []);
    const role = await this.prisma.jobRole.create({ data: { code, nameAr, description: body.description?.trim() || null, permissions: { create: perms.map((p) => ({ permissionId: p.id })) } } });
    await this.audit('ACCESS_ROLE_CREATED', 'JobRole', role.id, actor.id, { code, nameAr, permissions: perms.map((p) => p.key) });
    return { id: role.id };
  }

  async updateRole(id: string, body: { nameAr?: string; description?: string; isActive?: boolean }, actor: Actor) {
    const role = await this.prisma.jobRole.findUnique({ where: { id } });
    if (!role) throw new NotFoundException(tr('system:theRoleDoesNotExist'));
    this.assertSuper(actor);
    if (isAdminAccount(role.legacyRole) && body.isActive === false) throw new BadRequestException(tr('system:theSystemAdministratorRoleCannotBeDeactivated'));
    const data: { nameAr?: string; description?: string | null; isActive?: boolean } = {};
    if (typeof body.nameAr === 'string') { if (body.nameAr.trim().length < 3) throw new BadRequestException(tr('system:theRoleNameIsRequiredAtLeast')); data.nameAr = body.nameAr.trim(); }
    if (typeof body.description === 'string') data.description = body.description.trim() || null;
    if (typeof body.isActive === 'boolean') data.isActive = body.isActive;
    await this.prisma.jobRole.update({ where: { id }, data });
    await this.audit(data.isActive === undefined ? 'ACCESS_ROLE_UPDATED' : data.isActive ? 'ACCESS_ROLE_ENABLED' : 'ACCESS_ROLE_DISABLED', 'JobRole', id, actor.id, { code: role.code, ...data });
    return { ok: true };
  }

  // معاينة أثر تعديل صلاحيات الدور قبل اعتماده: ما سيُضاف ويُسحب ومن سيتأثر.
  async previewRolePermissions(id: string, permissionKeys: unknown) {
    const role = await this.prisma.jobRole.findUnique({ where: { id }, include: { permissions: { include: { permission: true } } } });
    if (!role) throw new NotFoundException(tr('system:theRoleDoesNotExist'));
    if (isAdminAccount(role.legacyRole)) throw new BadRequestException(tr('system:theSystemAdministratorAlwaysHasFullPermissions'));
    const next = await this.resolveKeys(permissionKeys);
    const current = new Set(role.permissions.map((rp) => rp.permission.key));
    const nextKeys = new Set(next.map((p) => p.key));
    const names = new Map((await this.prisma.permission.findMany({ select: { key: true, nameAr: true, isSensitive: true } })).map((p) => [p.key, p]));
    const describe = (k: string) => ({ key: k, nameAr: names.get(k)?.nameAr ?? k, sensitive: Boolean(names.get(k)?.isSensitive) });
    const detail = await this.roleDetails(id);
    const unique = [...new Map(detail.users.map((u) => [u.id, u])).values()];
    return { added: [...nextKeys].filter((k) => !current.has(k)).map(describe), removed: [...current].filter((k) => !nextKeys.has(k)).map(describe), affectedCount: unique.length, affectedUsers: unique.slice(0, 50).map((u) => ({ id: u.id, username: u.username, displayName: u.displayName })) };
  }

  async setRolePermissions(id: string, permissionKeys: unknown, actor: Actor) {
    this.assertSuper(actor);
    const preview = await this.previewRolePermissions(id, permissionKeys);
    const next = await this.resolveKeys(permissionKeys);
    await this.prisma.$transaction([
      this.prisma.jobRolePermission.deleteMany({ where: { jobRoleId: id } }),
      this.prisma.jobRolePermission.createMany({ data: next.map((p) => ({ jobRoleId: id, permissionId: p.id })) }),
    ]);
    await this.audit('ACCESS_ROLE_PERMISSIONS_CHANGED', 'JobRole', id, actor.id, { added: preview.added.map((p) => p.key), removed: preview.removed.map((p) => p.key), affectedUsers: preview.affectedCount });
    return { added: preview.added.length, removed: preview.removed.length, affectedCount: preview.affectedCount };
  }

  /* ---------- الإسناد ---------- */

  async assign(body: { userId?: string; jobRoleId?: string; scopeType?: string; scopeId?: string; startsAt?: string; endsAt?: string }, actor: Actor) {
    if (!body.userId || !body.jobRoleId) throw new BadRequestException(tr('system:theUserAndTheRoleAreRequired'));
    const [user, role] = await Promise.all([
      this.prisma.user.findUnique({ where: { id: body.userId }, select: { id: true, role: { select: { code: true } } } }),
      this.prisma.jobRole.findUnique({ where: { id: body.jobRoleId }, include: { permissions: { include: { permission: true } } } }),
    ]);
    if (!user) throw new NotFoundException(tr('common:theUserDoesNotExist'));
    if (!role) throw new NotFoundException(tr('system:theRoleDoesNotExist'));
    if (!role.isActive) throw new BadRequestException(tr('system:theRoleIsDeactivated'));
    if (role.legacyRole && isAccountType(role.legacyRole)) throw new BadRequestException(tr('system:thisIsAnAccountTypeNotA'));
    // الأدوار الوظيفية النظامية (مسجّل، مشرف...) تفتح صفحات كاملة، فهي على مستوى الجامعة ولموظفي الجامعة لا للطلاب.
    if (role.legacyRole && user.role.code === 'STUDENT') throw new BadRequestException(tr('system:thisRoleCannotBeAssignedToA'));
    const scope = role.legacyRole ? this.normalizeScope('UNIVERSITY', undefined) : this.normalizeScope(body.scopeType, body.scopeId);
    await this.assertScopeExists(scope);
    const startsAt = body.startsAt ? new Date(body.startsAt) : this.now();
    const endsAt = body.endsAt ? new Date(body.endsAt) : null;
    if (Number.isNaN(startsAt.getTime()) || (endsAt && Number.isNaN(endsAt.getTime()))) throw new BadRequestException(tr('common:theDateIsNotValid'));
    if (endsAt && endsAt <= startsAt) throw new BadRequestException(tr('system:theEndDateMustBeAfterThe'));
    await this.assertDelegable(actor, 'access.assignments.manage', user.id, scope, role.permissions.map((rp) => rp.permission.key));
    const dup = await this.prisma.roleAssignment.findFirst({ where: { userId: user.id, jobRoleId: role.id, scopeType: scope.scopeType, scopeId: scope.scopeId, isActive: true } });
    if (dup) throw new BadRequestException(tr('system:thisRoleIsAlreadyAssignedToThe'));
    const created = await this.prisma.roleAssignment.create({ data: { userId: user.id, jobRoleId: role.id, scopeType: scope.scopeType, scopeId: scope.scopeId, startsAt, endsAt, grantedById: actor.id } });
    // موظف شؤون الطلاب يحتاج سجل الموظف الخاص بالخدمات المسندة إليه.
    if (role.legacyRole === 'AFFAIRS_STAFF') await this.prisma.affairsStaff.upsert({ where: { userId: user.id }, update: {}, create: { userId: user.id } });
    await this.audit('ACCESS_ROLE_ASSIGNED', 'User', user.id, actor.id, { role: role.code, ...scope, endsAt });
    return { id: created.id };
  }

  async unassign(id: string, actor: Actor) {
    const a = await this.prisma.roleAssignment.findUnique({ where: { id }, include: { jobRole: true } });
    if (!a || !a.isActive) throw new NotFoundException(tr('system:theAssignmentDoesNotExist'));
    await this.assertDelegable(actor, 'access.assignments.manage', a.userId, { scopeType: a.scopeType, scopeId: a.scopeId }, []);
    await this.prisma.roleAssignment.update({ where: { id }, data: { isActive: false, endsAt: this.now() } });
    await this.audit('ACCESS_ROLE_UNASSIGNED', 'User', a.userId, actor.id, { role: a.jobRole.code, scopeType: a.scopeType, scopeId: a.scopeId });
    return { ok: true };
  }

  /* ---------- المنح والسحب المباشر ---------- */

  async addOverride(body: { userId?: string; permissionKey?: string; effect?: string; scopeType?: string; scopeId?: string; reason?: string; expiresAt?: string }, actor: Actor) {
    const effect: OverrideEffect | null = body.effect === 'GRANT' || body.effect === 'DENY' ? body.effect : null;
    if (!body.userId || !body.permissionKey || !effect) throw new BadRequestException(tr('system:theUserThePermissionAndTheAction'));
    const [user, perm] = await Promise.all([
      this.prisma.user.findUnique({ where: { id: body.userId }, select: { id: true, role: { select: { code: true } } } }),
      this.prisma.permission.findUnique({ where: { key: body.permissionKey } }),
    ]);
    if (!user) throw new NotFoundException(tr('common:theUserDoesNotExist'));
    if (!perm || !perm.isActive) throw new NotFoundException(tr('system:thePermissionDoesNotExistInThe'));
    if (isAdminAccount(user.role.code) && !financeOnly([perm.key])) throw new BadRequestException(tr('system:theSystemAdministratorsPermissionsCannotBeEdited'));
    const reason = body.reason?.trim();
    if (!reason || reason.length < 3) throw new BadRequestException(tr('system:enterAReasonForThisActionAt'));
    const scope = effect === 'DENY' ? { scopeType: 'UNIVERSITY' as AccessScopeType, scopeId: null } : this.normalizeScope(body.scopeType, body.scopeId);
    await this.assertScopeExists(scope);
    const expiresAt = body.expiresAt ? new Date(body.expiresAt) : null;
    if (expiresAt && (Number.isNaN(expiresAt.getTime()) || expiresAt <= this.now())) throw new BadRequestException(tr('system:theEndDateMustBeInThe'));
    await this.assertDelegable(actor, 'access.overrides.manage', user.id, scope, effect === 'GRANT' ? [perm.key] : []);
    await this.prisma.userPermissionOverride.updateMany({ where: { userId: user.id, permissionId: perm.id, effect, isActive: true }, data: { isActive: false } });
    const created = await this.prisma.userPermissionOverride.create({ data: { userId: user.id, permissionId: perm.id, effect, scopeType: scope.scopeType, scopeId: scope.scopeId, reason, expiresAt, grantedById: actor.id } });
    await this.audit(effect === 'GRANT' ? 'ACCESS_PERMISSION_GRANTED' : 'ACCESS_PERMISSION_DENIED', 'User', user.id, actor.id, { permission: perm.key, ...scope, reason, expiresAt });
    return { id: created.id };
  }

  async removeOverride(id: string, actor: Actor) {
    const o = await this.prisma.userPermissionOverride.findUnique({ where: { id }, include: { permission: true } });
    if (!o || !o.isActive) throw new NotFoundException(tr('common:theActionDoesNotExist'));
    await this.assertDelegable(actor, 'access.overrides.manage', o.userId, { scopeType: o.scopeType, scopeId: o.scopeId }, []);
    await this.prisma.userPermissionOverride.update({ where: { id }, data: { isActive: false } });
    await this.audit('ACCESS_OVERRIDE_REMOVED', 'User', o.userId, actor.id, { permission: o.permission.key, effect: o.effect });
    return { ok: true };
  }

  /* ---------- التفويض ---------- */

  async delegations(status?: string) {
    const now = this.now();
    const where = status === 'ACTIVE' ? { status: 'ACTIVE' as const, startsAt: { lte: now }, endsAt: { gt: now } } : status === 'ENDED' ? { OR: [{ status: 'REVOKED' as const }, { endsAt: { lte: now } }] } : {};
    const rows = await this.prisma.delegation.findMany({ where, include: { fromUser: { select: { displayName: true, username: true } }, toUser: { select: { id: true, displayName: true, username: true } }, permission: { select: { nameAr: true } }, jobRole: { select: { nameAr: true } } }, orderBy: { createdAt: 'desc' }, take: 200 });
    const labeler = await this.scopeLabels(rows);
    return rows.map((g) => ({
      id: g.id, kind: g.kind, what: g.kind === 'PERMISSION' ? g.permission?.nameAr ?? '—' : g.jobRole?.nameAr ?? '—', fromName: g.fromUser.displayName ?? g.fromUser.username ?? '—', toName: g.toUser.displayName ?? g.toUser.username ?? '—', toUserId: g.toUser.id,
      scopeLabel: labeler(g), startsAt: g.startsAt, endsAt: g.endsAt, reason: g.reason, state: g.status === 'REVOKED' ? 'REVOKED' : g.endsAt <= now ? 'ENDED' : g.startsAt > now ? 'PENDING' : 'ACTIVE',
    }));
  }

  async delegate(body: { fromUserId?: string; toUserId?: string; kind?: string; permissionKey?: string; jobRoleId?: string; scopeType?: string; scopeId?: string; startsAt?: string; endsAt?: string; reason?: string }, actor: Actor) {
    const kind: DelegationKind | null = body.kind === 'PERMISSION' || body.kind === 'ROLE' ? body.kind : null;
    if (!kind || !body.toUserId) throw new BadRequestException(tr('system:theDelegationTypeAndTheDelegateAre'));
    const fromUserId = isAdmin(actor) && body.fromUserId ? body.fromUserId : actor.id;
    if (fromUserId === body.toUserId) throw new BadRequestException(tr('system:youCannotDelegateToTheSamePerson'));
    const startsAt = body.startsAt ? new Date(body.startsAt) : this.now();
    const endsAt = body.endsAt ? new Date(body.endsAt) : null;
    if (!endsAt || Number.isNaN(endsAt.getTime()) || Number.isNaN(startsAt.getTime())) throw new BadRequestException(tr('system:setTheDelegationPeriodStartAndEnd'));
    if (endsAt <= startsAt || endsAt <= this.now()) throw new BadRequestException(tr('system:theEndDateMustBeInThe2'));
    if ((endsAt.getTime() - startsAt.getTime()) / 86_400_000 > MAX_DELEGATION_DAYS) throw new BadRequestException(tr('system:aDelegationCanLastAtMostOne'));
    const reason = body.reason?.trim();
    if (!reason || reason.length < 3) throw new BadRequestException(tr('system:enterTheDelegationReason'));
    const [to, from] = await Promise.all([
      this.prisma.user.findUnique({ where: { id: body.toUserId }, select: { id: true, role: { select: { code: true } } } }),
      this.prisma.user.findUnique({ where: { id: fromUserId }, select: { id: true } }),
    ]);
    if (!to || !from) throw new NotFoundException(tr('common:theUserDoesNotExist'));
    const scope = this.normalizeScope(body.scopeType, body.scopeId);
    await this.assertScopeExists(scope);
    let permissionId: string | null = null; let jobRoleId: string | null = null; let keys: string[] = []; let what = '';
    if (kind === 'PERMISSION') {
      const perm = body.permissionKey ? await this.prisma.permission.findUnique({ where: { key: body.permissionKey } }) : null;
      if (!perm || !perm.isActive) throw new BadRequestException(tr('system:chooseAPermissionFromTheRegister'));
      permissionId = perm.id; keys = [perm.key]; what = perm.key;
    } else {
      const role = body.jobRoleId ? await this.prisma.jobRole.findUnique({ where: { id: body.jobRoleId }, include: { permissions: { include: { permission: true } } } }) : null;
      if (!role || !role.isActive) throw new BadRequestException(tr('system:chooseAnActiveRole'));
      if (role.legacyRole && isAccountType(role.legacyRole)) throw new BadRequestException(tr('system:anAccountTypeCannotBeDelegatedChoose'));
      jobRoleId = role.id; keys = role.permissions.map((rp) => rp.permission.key); what = role.code;
    }
    if (isAdminAccount(to.role.code) && !financeOnly(keys) && what !== 'FINANCE_STAFF') throw new BadRequestException(tr('system:theSystemAdministratorDoesNotNeedA'));
    if (!isAdmin(actor)) {
      if (fromUserId !== actor.id) throw new ForbiddenException(tr('system:youCannotDelegateOnBehalfOfSomeone'));
      await this.assertDelegable(actor, 'access.delegations.manage', to.id, scope, keys);
    } else if (fromUserId !== actor.id) {
      const held = await this.grants(fromUserId);
      if (keys.some((k) => !held.has(k))) throw new BadRequestException(tr('system:theDelegatorDoesNotHaveThisPermission'));
    }
    const created = await this.prisma.delegation.create({ data: { fromUserId, toUserId: to.id, kind, permissionId, jobRoleId, scopeType: scope.scopeType, scopeId: scope.scopeId, reason, startsAt, endsAt, createdById: actor.id } });
    await this.audit('ACCESS_DELEGATION_CREATED', 'User', to.id, actor.id, { from: fromUserId, kind, what, ...scope, startsAt, endsAt, reason });
    return { id: created.id };
  }

  async revokeDelegation(id: string, actor: Actor) {
    const g = await this.prisma.delegation.findUnique({ where: { id } });
    if (!g || g.status !== 'ACTIVE') throw new NotFoundException(tr('system:theDelegationDoesNotExist'));
    if (!isAdmin(actor) && g.fromUserId !== actor.id && g.createdById !== actor.id) throw new ForbiddenException(tr('system:youCannotCancelThisDelegation'));
    await this.prisma.delegation.update({ where: { id }, data: { status: 'REVOKED' } });
    await this.audit('ACCESS_DELEGATION_REVOKED', 'User', g.toUserId, actor.id, { delegationId: id });
    return { ok: true };
  }

  /* ---------- ملف المستخدم والتعارض والسجل ---------- */

  // هل الحساب مربوط باسم مدرّس؟ (لصفحات التدريس في الواجهة)
  async isTeacher(userId: string) { return (await this.prisma.teacher.count({ where: { userId } })) > 0; }

  async profile(userId: string) {
    const eff = await this.effective(userId);
    const now = this.now();
    const [assignments, overrides, given, received, audits] = await Promise.all([
      this.prisma.roleAssignment.findMany({ where: { userId, isActive: true }, include: { jobRole: { select: { id: true, nameAr: true, isActive: true } } }, orderBy: { createdAt: 'desc' } }),
      this.prisma.userPermissionOverride.findMany({ where: { userId, isActive: true }, include: { permission: { select: { key: true, nameAr: true } } }, orderBy: { createdAt: 'desc' } }),
      this.prisma.delegation.findMany({ where: { fromUserId: userId }, include: { toUser: { select: { displayName: true, username: true } }, permission: { select: { nameAr: true } }, jobRole: { select: { nameAr: true } } }, orderBy: { createdAt: 'desc' }, take: 20 }),
      this.prisma.delegation.findMany({ where: { toUserId: userId }, include: { fromUser: { select: { displayName: true, username: true } }, permission: { select: { nameAr: true } }, jobRole: { select: { nameAr: true } } }, orderBy: { createdAt: 'desc' }, take: 20 }),
      this.prisma.auditLog.findMany({ where: { entityId: userId, action: { startsWith: 'ACCESS_' } }, orderBy: { createdAt: 'desc' }, take: 10 }),
    ]);
    const labeler = await this.scopeLabels([...assignments, ...overrides, ...given, ...received]);
    const state = (g: { status: string; startsAt: Date; endsAt: Date }) => (g.status === 'REVOKED' ? 'REVOKED' : g.endsAt <= now ? 'ENDED' : g.startsAt > now ? 'PENDING' : 'ACTIVE');
    const effective = eff.items.filter((i) => i.denied || i.sources.length);
    const actorNames = await this.actorNames(audits.map((a) => a.userId));
    return {
      user: eff.user,
      assignments: assignments.map((a) => ({ id: a.id, roleId: a.jobRole.id, roleName: a.jobRole.nameAr, roleActive: a.jobRole.isActive, scopeType: a.scopeType, scopeLabel: labeler(a), startsAt: a.startsAt, endsAt: a.endsAt, active: a.startsAt <= now && (!a.endsAt || a.endsAt > now) })),
      overrides: overrides.map((o) => ({ id: o.id, effect: o.effect, permissionKey: o.permission.key, permissionName: o.permission.nameAr, scopeLabel: labeler(o), reason: o.reason, expiresAt: o.expiresAt })),
      delegationsReceived: received.map((g) => ({ id: g.id, what: g.kind === 'PERMISSION' ? g.permission?.nameAr : g.jobRole?.nameAr, other: g.fromUser.displayName ?? g.fromUser.username, scopeLabel: labeler(g), startsAt: g.startsAt, endsAt: g.endsAt, state: state(g) })),
      delegationsGiven: given.map((g) => ({ id: g.id, what: g.kind === 'PERMISSION' ? g.permission?.nameAr : g.jobRole?.nameAr, other: g.toUser.displayName ?? g.toUser.username, scopeLabel: labeler(g), startsAt: g.startsAt, endsAt: g.endsAt, state: state(g) })),
      effective, effectiveCount: effective.filter((i) => !i.denied).length, deniedCount: effective.filter((i) => i.denied).length,
      conflicts: this.conflictsOf(effective.filter((i) => !i.denied).map((i) => i.key)),
      audit: audits.map((a) => ({ id: a.id, action: a.action, createdAt: a.createdAt, actor: a.userId ? actorNames.get(a.userId) ?? '—' : '—', details: a.details })),
    };
  }

  private conflictsOf(keys: string[]) {
    const set = new Set(keys);
    return CONFLICT_RULES.filter((r) => r.keys.every((k) => set.has(k))).map((r) => ({ id: r.id, label: r.label, keys: r.keys }));
  }

  private async actorNames(ids: Array<string | null>) {
    const list = [...new Set(ids.filter((i): i is string => Boolean(i)))];
    const users = await this.prisma.user.findMany({ where: { id: { in: list } }, select: { id: true, displayName: true, username: true } });
    return new Map(users.map((u) => [u.id, u.displayName ?? u.username ?? '—']));
  }

  // التعارضات: أدوار تحوي صلاحيتين متعارضتين، ومستخدمون لهم إسنادات/منح/تفويضات تجمعهما (مدير النظام مستثنى لأنه يملك الكل).
  async conflicts() {
    const roles = await this.prisma.jobRole.findMany({ where: { isActive: true, OR: [{ legacyRole: null }, { legacyRole: { notIn: ['SYSTEM_ADMIN', 'SUPER_ADMIN'] } }] }, include: { permissions: { include: { permission: { select: { key: true } } } } } });
    const roleConflicts = [];
    for (const r of roles) {
      for (const c of this.conflictsOf(r.permissions.map((rp) => rp.permission.key))) roleConflicts.push({ ...c, roleId: r.id, roleName: r.nameAr, usersCount: await this.roleUsersCount(r) });
    }
    const now = this.now();
    const [a, o, d] = await Promise.all([
      this.prisma.roleAssignment.findMany({ where: { isActive: true }, select: { userId: true }, distinct: ['userId'] }),
      this.prisma.userPermissionOverride.findMany({ where: { isActive: true }, select: { userId: true }, distinct: ['userId'] }),
      this.prisma.delegation.findMany({ where: { status: 'ACTIVE', endsAt: { gt: now } }, select: { toUserId: true }, distinct: ['toUserId'] }),
    ]);
    const ids = [...new Set([...a.map((x) => x.userId), ...o.map((x) => x.userId), ...d.map((x) => x.toUserId)])];
    const userConflicts = [];
    for (const id of ids) {
      const eff = await this.effective(id);
      if (isAdminAccount(eff.user.legacyRole)) continue;
      for (const c of this.conflictsOf(eff.items.filter((i) => !i.denied && i.sources.length).map((i) => i.key))) userConflicts.push({ ...c, userId: id, userName: eff.user.displayName ?? eff.user.username ?? eff.user.email });
    }
    return { roleConflicts, userConflicts, total: roleConflicts.length + userConflicts.length };
  }

  // أسماء الأدوار الوظيفية المستهدفة بعمليات السجل (entity = JobRole).
  private async jobRoleNames(rows: Array<{ entity: string; entityId: string | null }>) {
    const ids = [...new Set(rows.filter((r) => r.entity === 'JobRole' && r.entityId).map((r) => r.entityId as string))];
    if (!ids.length) return new Map<string, string>();
    const roles = await this.prisma.jobRole.findMany({ where: { id: { in: ids } }, select: { id: true, nameAr: true } });
    return new Map(roles.map((r) => [r.id, r.nameAr]));
  }

  async auditLog(take = 100) {
    const rows = await this.prisma.auditLog.findMany({ where: { action: { startsWith: 'ACCESS_' } }, orderBy: { createdAt: 'desc' }, take: Math.min(Math.max(take, 1), 300) });
    const names = await this.actorNames([...rows.map((r) => r.userId), ...rows.map((r) => (r.entity === 'User' ? r.entityId : null))]);
    const roleNames = await this.jobRoleNames(rows);
    return rows.map((r) => ({ id: r.id, action: r.action, createdAt: r.createdAt, actor: r.userId ? names.get(r.userId) ?? '—' : '—', target: r.entity === 'User' && r.entityId ? names.get(r.entityId) ?? '—' : r.entity === 'JobRole' && r.entityId ? `دور: ${roleNames.get(r.entityId) ?? '—'}` : null, details: r.details }));
  }

  // كل عمليات إدارة الأدوار والصلاحيات (ACCESS_*) مع ترقيم وتصفية بالنوع والبحث (اسم المنفّذ/المستهدف أو نص التفاصيل) والتاريخ.
  async auditSearch(query: { page?: string; pageSize?: string; action?: string; q?: string; from?: string; to?: string }) {
    const page = Math.max(Number(query.page) || 1, 1);
    const pageSize = Math.min(Math.max(Number(query.pageSize) || 25, 1), 100);
    const and: Array<Record<string, unknown>> = [{ action: query.action && query.action.startsWith('ACCESS_') ? query.action : { startsWith: 'ACCESS_' } }];
    const q = (query.q ?? '').trim();
    if (q) {
      const users = await this.prisma.user.findMany({ where: { OR: [{ username: { contains: q, mode: 'insensitive' } }, { displayName: { contains: q, mode: 'insensitive' } }, { email: { contains: q, mode: 'insensitive' } }] }, select: { id: true }, take: 100 });
      const ids = users.map((u) => u.id);
      and.push({ OR: [{ details: { contains: q, mode: 'insensitive' } }, { userId: { in: ids } }, { entityId: { in: ids } }] });
    }
    const range: Record<string, Date> = {};
    const from = query.from ? new Date(query.from) : null;
    const to = query.to ? new Date(query.to) : null;
    if (from && !Number.isNaN(from.getTime())) range.gte = from;
    if (to && !Number.isNaN(to.getTime())) { to.setHours(23, 59, 59, 999); range.lte = to; }
    if (Object.keys(range).length) and.push({ createdAt: range });
    const where = { AND: and };
    const [total, rows] = await Promise.all([
      this.prisma.auditLog.count({ where }),
      this.prisma.auditLog.findMany({ where, orderBy: { createdAt: 'desc' }, skip: (page - 1) * pageSize, take: pageSize }),
    ]);
    const names = await this.actorNames([...rows.map((r) => r.userId), ...rows.map((r) => (r.entity === 'User' ? r.entityId : null))]);
    const roleNames = await this.jobRoleNames(rows);
    return {
      total, page, pageSize,
      rows: rows.map((r) => ({ id: r.id, action: r.action, createdAt: r.createdAt, actor: r.userId ? names.get(r.userId) ?? '—' : '—', target: r.entity === 'User' && r.entityId ? names.get(r.entityId) ?? '—' : r.entity === 'JobRole' && r.entityId ? `دور: ${roleNames.get(r.entityId) ?? '—'}` : null, details: r.details })),
    };
  }

  async overview() {
    const now = this.now();
    const [roles, permissions, users, delegations, conflicts] = await Promise.all([
      this.prisma.jobRole.count({ where: { isActive: true } }),
      this.prisma.permission.count({ where: { isActive: true } }),
      this.prisma.user.count({ where: { status: 'ACTIVE' } }),
      this.prisma.delegation.count({ where: { status: 'ACTIVE', startsAt: { lte: now }, endsAt: { gt: now } } }),
      this.conflicts(),
    ]);
    return { roles, permissions, users, delegations, conflicts: conflicts.total };
  }

  async scopes() {
    const [colleges, departments, programs] = await Promise.all([
      this.prisma.college.findMany({ select: { id: true, nameAr: true }, orderBy: { nameAr: 'asc' } }),
      this.prisma.department.findMany({ select: { id: true, nameAr: true }, orderBy: { nameAr: 'asc' } }),
      this.prisma.program.findMany({ select: { id: true, nameAr: true }, orderBy: { nameAr: 'asc' } }),
    ]);
    return { COLLEGE: colleges, DEPARTMENT: departments, PROGRAM: programs };
  }

  async searchUsers(q?: string) {
    const term = q?.trim();
    const users = await this.prisma.user.findMany({
      where: { status: 'ACTIVE', role: { code: { not: 'STUDENT' } }, ...(term ? { OR: [{ username: { contains: term, mode: 'insensitive' } }, { displayName: { contains: term, mode: 'insensitive' } }, { email: { contains: term, mode: 'insensitive' } }] } : {}) },
      select: { id: true, username: true, displayName: true, email: true, role: { select: { name: true } } }, orderBy: { username: 'asc' }, take: 30,
    });
    return users.map((u) => ({ id: u.id, username: u.username, displayName: u.displayName, email: u.email, roleName: u.role.name }));
  }
}
