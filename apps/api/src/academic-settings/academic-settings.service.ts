import { tr, trLater } from '../i18n/index.js';
import { BadRequestException, ConflictException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import type { AcademicSettingScope, AcademicTerm, CollegeType } from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { activeUsersWithRoles, LINKS, notifyAfter, notifyUsers } from '../notifications/notify.js';
import { ACADEMIC_GROUPS, ACADEMIC_SETTING_DEFS, AcademicSettingValueType, crossCheck, defOf, validateAcademicValue } from './academic-settings.defs.js';
import { withRoles, resolveRoles } from '../access-control/account-types.js';

export interface SettingContext { collegeId?: string | null; collegeType?: CollegeType | null; programId?: string | null; date?: Date; term?: AcademicTerm | null }
export const COLLEGE_TYPES: readonly CollegeType[] = ['THEORETICAL', 'APPLIED'];
export const COLLEGE_TYPE_LABEL: Record<string, string> = { THEORETICAL: 'الكليات النظرية', APPLIED: 'الكليات التطبيقية' };
export const TERMS: readonly AcademicTerm[] = ['ALL', 'FIRST', 'SECOND', 'SUMMER'];
export const APPROVER_ROLES = ['SYSTEM_ADMIN', 'ACADEMIC_AFFAIRS'] as const;
// من يقترح ويحيل: مدير النظام ودور الشؤون العلمية والأكاديمية (المسجّل اطلاع فقط).
export const PROPOSER_ROLES = ['SYSTEM_ADMIN', 'ACADEMIC_AFFAIRS'] as const;
export const DEFAULT_APPROVER = 'SYSTEM_ADMIN';
export interface Actor { id: string; role: string }
export interface SetInput { key: string; scope: AcademicSettingScope; scopeId?: string; term?: AcademicTerm; value: unknown; effectiveFrom: string; reason: string }

// الأخص أولاً: برنامج ثم كلية بعينها ثم تصنيف الكلية (نظرية/تطبيقية) ثم الجامعة.
const RANK: Record<AcademicSettingScope, number> = { PROGRAM: 4, COLLEGE: 3, COLLEGE_TYPE: 2, UNIVERSITY: 1 };

function day(value: string | Date): Date {
  const text = typeof value === 'string' ? value : value.toISOString().slice(0, 10);
  return new Date(`${text}T00:00:00.000Z`);
}
const todayUtc = () => day(new Date());
const iso = (d: Date) => d.toISOString().slice(0, 10);

@Injectable()
export class AcademicSettingsService {
  constructor(private readonly prisma: PrismaService) {}

  // يحلّ القيمة السارية: الأخص نطاقاً (برنامج ثم كلية ثم الجامعة) ثم الأحدث سريانًا. null إن لم تُحدَّد بعد.
  async resolve<T extends AcademicSettingValueType>(key: string, ctx: SettingContext = {}): Promise<T | null> {
    const at = day(ctx.date ?? new Date());
    const rows = await this.prisma.academicSettingValue.findMany({ where: { key, effectiveFrom: { lte: at } } });
    const best = this.pick(rows, await this.withType(ctx, rows), defOf(key)?.termAware ? ctx.term : null);
    return best ? (best.value as T) : null;
  }

  // عدة إعدادات لعدة نطاقات بقراءة واحدة للقيم.
  async resolveMany<T extends AcademicSettingValueType>(keys: string[], contexts: SettingContext[]): Promise<Array<Record<string, T | null>>> {
    const rows = await this.prisma.academicSettingValue.findMany({ where: { key: { in: keys }, effectiveFrom: { lte: todayUtc() } } });
    return Promise.all(contexts.map(async (context) => {
      const ctx = await this.withType(context, rows);
      return Object.fromEntries(keys.map((key) => [key, (this.pick(rows.filter((row) => row.key === key), ctx, null)?.value ?? null) as T | null]));
    }));
  }

  // تصنيف الكلية يُقرأ من قاعدة البيانات عند الحاجة فقط (إن وُجدت قيم بنطاق التصنيف)، ولا استعلام إضافي غير ذلك.
  private async withType(ctx: SettingContext, rows: Array<{ scope: AcademicSettingScope }>): Promise<SettingContext> {
    if (ctx.collegeType !== undefined || !ctx.collegeId || !rows.some((r) => r.scope === 'COLLEGE_TYPE')) return ctx;
    const college = await this.prisma.college.findUnique({ where: { id: ctx.collegeId }, select: { type: true } });
    return { ...ctx, collegeType: college?.type ?? null };
  }

  // الأخص نطاقاً أولاً، ثم قيمة الفصل المحدد تغلب «كل الفصول» في النطاق نفسه، ثم الأحدث سريانًا.
  private pick<R extends { scope: AcademicSettingScope; scopeId: string; term: AcademicTerm; effectiveFrom: Date; createdAt: Date }>(rows: R[], ctx: SettingContext, term: AcademicTerm | null | undefined): R | null {
    const matching = rows.filter((r) => (r.term === 'ALL' || r.term === term) && (r.scope === 'UNIVERSITY' || (r.scope === 'COLLEGE_TYPE' && !!ctx.collegeType && r.scopeId === ctx.collegeType) || (r.scope === 'COLLEGE' && r.scopeId === ctx.collegeId) || (r.scope === 'PROGRAM' && r.scopeId === ctx.programId)));
    const specific = (r: R) => (r.term === 'ALL' ? 0 : 1);
    matching.sort((a, b) => RANK[b.scope] - RANK[a.scope] || specific(b) - specific(a) || b.effectiveFrom.getTime() - a.effectiveFrom.getTime() || b.createdAt.getTime() - a.createdAt.getTime());
    return matching[0] ?? null;
  }

  // الكتالوج مع القيمة السارية لكل إعداد في النطاق المطلوب، وأقرب نسخة قادمة إن وجدت.
  async view(ctx: SettingContext = {}) {
    const at = day(ctx.date ?? new Date());
    const rows = await this.prisma.academicSettingValue.findMany({ orderBy: { effectiveFrom: 'asc' } });
    ctx = await this.withType(ctx, rows);
    const pending = await this.prisma.academicSettingProposal.groupBy({ by: ['key'], where: { status: 'PENDING' }, _count: { _all: true } });
    const pendingByKey = new Map(pending.map((p) => [p.key, p._count._all]));
    const items = ACADEMIC_SETTING_DEFS.map((def) => {
      const own = rows.filter((r) => r.key === def.key);
      const term = def.termAware ? ctx.term : null;
      const current = this.pick(own.filter((r) => r.effectiveFrom <= at), ctx, term);
      const upcoming = this.pick(own.filter((r) => r.effectiveFrom > at), ctx, term);
      const shape = (r: typeof current) => (r ? { value: r.value as AcademicSettingValueType, scope: r.scope, scopeId: r.scopeId || null, term: r.term, effectiveFrom: iso(r.effectiveFrom), reason: r.reason } : null);
      return { key: def.key, current: shape(current), upcoming: shape(upcoming), pending: pendingByKey.get(def.key) ?? 0 };
    });
    return { groups: ACADEMIC_GROUPS, definitions: ACADEMIC_SETTING_DEFS, items };
  }

  async history(key: string, limit = 100) {
    if (!defOf(key)) throw new BadRequestException(tr('academic:unknownSetting'));
    const rows = await this.prisma.academicSettingValue.findMany({ where: { key }, orderBy: [{ effectiveFrom: 'desc' }, { createdAt: 'desc' }], take: Math.min(Math.max(limit, 1), 300) });
    const userIds = [...new Set(rows.map((r) => r.createdByUserId).filter((v): v is string => !!v))];
    const users = userIds.length ? await this.prisma.user.findMany({ where: { id: { in: userIds } }, select: { id: true, displayName: true, username: true, email: true } }) : [];
    const names = new Map(users.map((u) => [u.id, u.displayName || u.username || u.email]));
    const [colleges, programs] = await Promise.all([
      this.prisma.college.findMany({ select: { id: true, nameAr: true } }),
      this.prisma.program.findMany({ select: { id: true, nameAr: true } }),
    ]);
    const scopeNames = new Map<string, string>([...colleges, ...programs].map((x) => [x.id, x.nameAr] as [string, string]).concat(Object.entries(COLLEGE_TYPE_LABEL)));
    const now = todayUtc();
    return rows.map((r) => ({
      id: r.id, value: r.value as AcademicSettingValueType, scope: r.scope, scopeId: r.scopeId || null, scopeName: r.scopeId ? scopeNames.get(r.scopeId) ?? null : null, term: r.term,
      effectiveFrom: iso(r.effectiveFrom), reason: r.reason, createdAt: r.createdAt, createdBy: r.createdByUserId ? names.get(r.createdByUserId) ?? null : null,
      state: r.effectiveFrom > now ? 'UPCOMING' : 'ACTIVE_OR_PAST',
    }));
  }

  private async validateInput(input: SetInput) {
    const def = defOf(input.key);
    if (!def) throw new BadRequestException(tr('academic:unknownSetting'));
    const problem = validateAcademicValue(def, input.value);
    if (problem) throw new BadRequestException(problem);
    const reason = (input.reason ?? '').trim();
    if (reason.length < 3) throw new BadRequestException(tr('academic:enterTheReasonForTheChangeOr'));
    if (!/^\d{4}-\d{2}-\d{2}$/.test(input.effectiveFrom ?? '') || Number.isNaN(day(input.effectiveFrom).getTime())) throw new BadRequestException(tr('academic:theEffectiveDateIsNotValid'));
    const effectiveFrom = day(input.effectiveFrom);
    if (effectiveFrom < todayUtc()) throw new BadRequestException(tr('academic:changesDoNotApplyRetroactivelyChooseToday'));

    const term: AcademicTerm = input.term ?? 'ALL';
    if (!TERMS.includes(term)) throw new BadRequestException(tr('academic:theTermIsNotValid'));
    if (term !== 'ALL' && !def.termAware) throw new BadRequestException(tr('academic:thisSettingDoesNotVaryBetweenTerms'));
    if (def.terms && !def.terms.includes(term)) throw new BadRequestException(tr('academic:thisTermIsNotAllowedForThis'));

    let scopeId = '';
    let programCollegeId: string | null = null;
    if (input.scope === 'COLLEGE_TYPE') {
      scopeId = input.scopeId ?? '';
      if (!(COLLEGE_TYPES as readonly string[]).includes(scopeId)) throw new BadRequestException(tr('academic:chooseTheCollegeClassificationTheoreticalOrApplied'));
    } else if (input.scope === 'COLLEGE') {
      scopeId = input.scopeId ?? '';
      if (!scopeId || !(await this.prisma.college.findUnique({ where: { id: scopeId }, select: { id: true } }))) throw new BadRequestException(tr('academic:chooseAValidCollege'));
    } else if (input.scope === 'PROGRAM') {
      scopeId = input.scopeId ?? '';
      const program = scopeId ? await this.prisma.program.findUnique({ where: { id: scopeId }, select: { collegeId: true, department: { select: { collegeId: true } } } }) : null;
      if (!program) throw new BadRequestException(tr('academic:chooseAValidProgram'));
      programCollegeId = program.collegeId ?? program.department?.collegeId ?? null;
    }

    // التعارض المنطقي مع الإعدادات المرتبطة المعتمدة السارية في تاريخ السريان نفسه ضمن النطاق نفسه.
    const ctx: SettingContext = { date: effectiveFrom, term, collegeId: input.scope === 'COLLEGE' ? scopeId : programCollegeId, collegeType: input.scope === 'COLLEGE_TYPE' ? (scopeId as CollegeType) : undefined, programId: input.scope === 'PROGRAM' ? scopeId : null };
    const values: Record<string, AcademicSettingValueType | null> = {};
    for (const other of ACADEMIC_SETTING_DEFS) values[other.key] = other.key === input.key ? (input.value as AcademicSettingValueType) : await this.resolve(other.key, ctx);
    const conflict = crossCheck(values);
    if (conflict) throw new BadRequestException(conflict);
    return { reason, effectiveFrom, scopeId, term, before: await this.resolve(input.key, ctx) };
  }

  // جهة اعتماد الفئة: من القاعدة المضبوطة، وإلا مدير النظام.
  async approverRoleFor(key: string): Promise<string> {
    const def = defOf(key);
    if (!def) throw new BadRequestException(tr('academic:unknownSetting'));
    const rule = await this.prisma.academicApprovalRule.findUnique({ where: { groupId: def.group } });
    return rule?.approverRole ?? DEFAULT_APPROVER;
  }

  // اقتراح تعديل: لا يؤثر على النظام قبل الاعتماد، والنسخ النافذة لا تُمس.
  async propose(input: SetInput, userId: string) {
    const { reason, effectiveFrom, scopeId, term, before } = await this.validateInput(input);
    const taken = await this.prisma.academicSettingValue.findFirst({ where: { key: input.key, scope: input.scope, scopeId, term, effectiveFrom }, select: { id: true } });
    if (taken) throw new ConflictException(tr('academic:thereIsAnApprovedVersionOfThis'));
    try {
      const row = await this.prisma.$transaction(async (tx) => {
        const created = await tx.academicSettingProposal.create({ data: { key: input.key, scope: input.scope, scopeId, term, value: input.value as never, effectiveFrom, reason, proposedByUserId: userId } });
        await tx.auditLog.create({ data: { action: 'ACADEMIC_SETTING_PROPOSED', entity: 'AcademicSettingProposal', entityId: created.id, userId, details: JSON.stringify({ key: input.key, scope: input.scope, scopeId: scopeId || null, term, from: before, to: input.value, effectiveFrom: input.effectiveFrom, reason }) } });
        return created;
      });
      // الجهة المخوّلة بالاعتماد يصلها الاقتراح لحظة تقديمه.
      await notifyAfter(this.prisma, await this.approverRoleFor(input.key).then((role) => activeUsersWithRoles(this.prisma, [role], userId)).catch(() => []), {
        kind: 'DECISION_PROPOSED', title: trLater('academic:aProposalIsWaitingForYourApproval'), body: `${defOf(input.key)?.label ?? input.key} — ${reason}`, link: LINKS.academicDecisions,
      });
      return { id: row.id, status: row.status };
    } catch (error) {
      if ((error as { code?: string }).code === 'P2002') throw new ConflictException(tr('academic:thereIsAPendingProposalForThis'));
      throw error;
    }
  }

  async proposals(actor: Actor, status?: string) {
    const where: { status?: 'PENDING' | 'APPROVED' | 'REJECTED' } = status === 'PENDING' || status === 'APPROVED' || status === 'REJECTED' ? { status } : {};
    const rows = await this.prisma.academicSettingProposal.findMany({ where, orderBy: { createdAt: 'desc' }, take: 200 });
    const rules = await this.rules();
    const userIds = [...new Set(rows.flatMap((r) => [r.proposedByUserId, r.decidedByUserId, r.referredByUserId, r.referredToUserId]).filter((v): v is string => !!v))];
    const users = userIds.length ? await this.prisma.user.findMany({ where: { id: { in: userIds } }, select: { id: true, displayName: true, username: true, email: true } }) : [];
    const names = new Map(users.map((u) => [u.id, u.displayName || u.username || u.email]));
    const [colleges, programs] = await Promise.all([this.prisma.college.findMany({ select: { id: true, nameAr: true } }), this.prisma.program.findMany({ select: { id: true, nameAr: true } })]);
    const scopeNames = new Map<string, string>([...colleges, ...programs].map((x) => [x.id, x.nameAr] as [string, string]).concat(Object.entries(COLLEGE_TYPE_LABEL)));
    return rows.map((r) => {
      const group = defOf(r.key)?.group;
      const approverRole = (group && rules[group]) || DEFAULT_APPROVER;
      return {
        id: r.id, key: r.key, value: r.value as AcademicSettingValueType, scope: r.scope, scopeId: r.scopeId || null, scopeName: r.scopeId ? scopeNames.get(r.scopeId) ?? null : null, term: r.term,
        effectiveFrom: iso(r.effectiveFrom), reason: r.reason, status: r.status, createdAt: r.createdAt,
        proposedBy: names.get(r.proposedByUserId) ?? null, decidedBy: r.decidedByUserId ? names.get(r.decidedByUserId) ?? null : null, decidedAt: r.decidedAt, decisionNote: r.decisionNote,
        approverRole,
        referral: r.referredAt ? { toRole: r.referredToRole, toUserId: r.referredToUserId, toUser: r.referredToUserId ? names.get(r.referredToUserId) ?? null : null, by: r.referredByUserId ? names.get(r.referredByUserId) ?? null : null, at: r.referredAt, note: r.referralNote } : null,
        canDecide: r.status === 'PENDING' && this.mayDecide(actor, approverRole, r) && (r.proposedByUserId !== actor.id || actor.role === 'SYSTEM_ADMIN'),
        canRefer: r.status === 'PENDING' && (PROPOSER_ROLES as readonly string[]).includes(actor.role) && !this.mayDecide(actor, approverRole, r),
      };
    });
  }

  // يملك الاعتماد: جهة اعتماد الفئة، أو الجهة (دوراً أو مستخدماً) التي أُحيل إليها الاقتراح، بشرط أن يكون دوره من أدوار الاعتماد.
  private mayDecide(actor: Actor, approverRole: string, proposal: { referredToRole?: string | null; referredToUserId?: string | null }): boolean {
    if (!(APPROVER_ROLES as readonly string[]).includes(actor.role)) return false;
    if (actor.role === approverRole) return true;
    if (proposal.referredToUserId) return proposal.referredToUserId === actor.id;
    return proposal.referredToRole === actor.role;
  }

  // المستخدمون الذين يصحّ الإحالة إليهم (أدوار الاعتماد).
  async referralTargets(actor: Actor) {
    const users = await this.prisma.user.findMany({ where: { status: 'ACTIVE', ...withRoles([...APPROVER_ROLES]) }, select: { id: true, displayName: true, username: true, email: true, role: { select: { code: true } } }, orderBy: { createdAt: 'asc' }, take: 200 });
    const out = [];
    for (const u of users.filter((x) => x.id !== actor.id)) out.push({ id: u.id, name: u.displayName || u.username || u.email, role: (await resolveRoles(this.prisma, u.id, u.role.code)).role });
    return out;
  }

  // إحالة اقتراح لا تملك الجهة اعتماده إلى الجهة المختصة (دور أو مستخدم) مع سبب. لا تغيّر الاقتراح نفسه.
  async refer(id: string, actor: Actor, target: { toRole?: string; toUserId?: string; note?: string }) {
    if (!(PROPOSER_ROLES as readonly string[]).includes(actor.role)) throw new ForbiddenException(tr('academic:youDoNotHavePermissionToRefer'));
    const proposal = await this.prisma.academicSettingProposal.findUnique({ where: { id } });
    if (!proposal) throw new NotFoundException(tr('academic:theProposalDoesNotExist'));
    if (proposal.status !== 'PENDING') throw new ConflictException(tr('academic:thisProposalHasAlreadyBeenDecided'));
    const approverRole = await this.approverRoleFor(proposal.key);
    if (this.mayDecide(actor, approverRole, proposal)) throw new BadRequestException(tr('academic:youCanApproveThisProposalYourselfSo'));
    const note = (target.note ?? '').trim();
    if (note.length < 3) throw new BadRequestException(tr('academic:enterTheReferralReason'));
    let toRole = target.toRole || approverRole;
    let toUserId: string | null = null;
    if (target.toUserId) {
      const user = await this.prisma.user.findFirst({ where: { id: target.toUserId, status: 'ACTIVE', ...withRoles([...APPROVER_ROLES]) }, select: { id: true, role: { select: { code: true } } } });
      if (!user) throw new BadRequestException(tr('academic:theUserItIsReferredToCannot'));
      if (user.id === actor.id) throw new BadRequestException(tr('academic:youCannotReferToYourself'));
      toUserId = user.id; toRole = (await resolveRoles(this.prisma, user.id, user.role.code)).role;
    }
    if (!(APPROVER_ROLES as readonly string[]).includes(toRole)) throw new BadRequestException(tr('academic:referralToThisPartyIsNotAllowed'));
    if (toRole === actor.role && !toUserId) throw new BadRequestException(tr('academic:chooseAPartyOtherThanYourCurrent'));
    await this.prisma.$transaction([
      this.prisma.academicSettingProposal.update({ where: { id }, data: { referredToRole: toRole, referredToUserId: toUserId, referredByUserId: actor.id, referredAt: new Date(), referralNote: note } }),
      this.prisma.auditLog.create({ data: { action: 'ACADEMIC_SETTING_REFERRED', entity: 'AcademicSettingProposal', entityId: id, userId: actor.id, details: JSON.stringify({ key: proposal.key, toRole, toUserId, note }) } }),
    ]);
    await notifyAfter(this.prisma, toUserId ? [toUserId] : await activeUsersWithRoles(this.prisma, [toRole], actor.id).catch(() => []), {
      kind: 'DECISION_REFERRED', title: trLater('academic:aProposalHasBeenReferredToYou'), body: `${defOf(proposal.key)?.label ?? proposal.key} — ${note}`, link: LINKS.academicDecisions,
    });
    return { status: 'REFERRED' as const, toRole, toUserId };
  }

  async decide(id: string, actor: Actor, approve: boolean, note?: string) {
    const proposal = await this.prisma.academicSettingProposal.findUnique({ where: { id } });
    if (!proposal) throw new NotFoundException(tr('academic:theProposalDoesNotExist'));
    if (proposal.status !== 'PENDING') throw new ConflictException(tr('academic:thisProposalHasAlreadyBeenDecided'));
    const approverRole = await this.approverRoleFor(proposal.key);
    if (!this.mayDecide(actor, approverRole, proposal)) throw new ForbiddenException(tr('academic:accordingToTheApprovalSettingsAnotherParty'));
    const selfApproved = proposal.proposedByUserId === actor.id;
    if (selfApproved && actor.role !== 'SYSTEM_ADMIN') throw new ForbiddenException(tr('academic:youMayNotApproveAProposalYou'));
    const decisionNote = (note ?? '').trim();
    if (!approve) {
      if (decisionNote.length < 3) throw new BadRequestException(tr('academic:enterTheRejectionReason'));
      const result = await this.prisma.academicSettingProposal.updateMany({ where: { id, status: 'PENDING' }, data: { status: 'REJECTED', decidedByUserId: actor.id, decidedAt: new Date(), decisionNote } });
      if (result.count !== 1) throw new ConflictException(tr('academic:thisProposalHasAlreadyBeenDecided'));
      await this.prisma.auditLog.create({ data: { action: 'ACADEMIC_SETTING_REJECTED', entity: 'AcademicSettingProposal', entityId: id, userId: actor.id, details: JSON.stringify({ key: proposal.key, note: decisionNote }) } });
      if (!selfApproved) await notifyAfter(this.prisma, [proposal.proposedByUserId], { kind: 'DECISION_REJECTED', title: trLater('academic:yourProposalWasRejected'), body: `${defOf(proposal.key)?.label ?? proposal.key} — ${decisionNote}`, link: LINKS.academicDecisions });
      return { status: 'REJECTED' as const };
    }

    // نعيد التحقق عند الاعتماد: قد يكون تاريخ السريان مضى أو تغيّرت إعدادات مرتبطة منذ الاقتراح.
    const checked = await this.validateInput({ key: proposal.key, scope: proposal.scope, scopeId: proposal.scopeId, term: proposal.term, value: proposal.value, effectiveFrom: iso(proposal.effectiveFrom), reason: proposal.reason });
    try {
      const value = await this.prisma.$transaction(async (tx) => {
        const claimed = await tx.academicSettingProposal.updateMany({ where: { id, status: 'PENDING' }, data: { status: 'APPROVED', decidedByUserId: actor.id, decidedAt: new Date(), decisionNote: decisionNote || null } });
        if (claimed.count !== 1) throw new ConflictException(tr('academic:thisProposalHasAlreadyBeenDecided'));
        const created = await tx.academicSettingValue.create({ data: { key: proposal.key, scope: proposal.scope, scopeId: proposal.scopeId, term: proposal.term, value: proposal.value as never, effectiveFrom: checked.effectiveFrom, reason: proposal.reason, createdByUserId: proposal.proposedByUserId } });
        await tx.academicSettingProposal.update({ where: { id }, data: { valueId: created.id } });
        if (!selfApproved) await notifyUsers(tx, [proposal.proposedByUserId], { kind: 'DECISION_APPROVED', title: trLater('academic:yourProposalWasApproved'), body: defOf(proposal.key)?.label ?? proposal.key, link: LINKS.academicDecisions });
        await tx.auditLog.create({ data: { action: 'ACADEMIC_SETTING_APPROVED', entity: 'AcademicSettingValue', entityId: created.id, userId: actor.id, details: JSON.stringify({ proposalId: id, key: proposal.key, scope: proposal.scope, scopeId: proposal.scopeId || null, term: proposal.term, from: checked.before, to: proposal.value, effectiveFrom: iso(proposal.effectiveFrom), reason: proposal.reason, proposedBy: proposal.proposedByUserId, selfApproved }) } });
        return created;
      });
      return { status: 'APPROVED' as const, valueId: value.id };
    } catch (error) {
      if ((error as { code?: string }).code === 'P2002') throw new ConflictException(tr('academic:thereIsAnApprovedVersionOfThis2'));
      throw error;
    }
  }

  // جهة الاعتماد لكل فئة (الافتراضي مدير النظام).
  async rules(): Promise<Record<string, string>> {
    const rows = await this.prisma.academicApprovalRule.findMany();
    const map = new Map(rows.map((r) => [r.groupId, r.approverRole]));
    return Object.fromEntries(ACADEMIC_GROUPS.map((g) => [g.id, map.get(g.id) ?? DEFAULT_APPROVER]));
  }

  async setRule(groupId: string, approverRole: string, userId: string) {
    if (!ACADEMIC_GROUPS.some((g) => g.id === groupId)) throw new BadRequestException(tr('academic:unknownCategory'));
    if (!(APPROVER_ROLES as readonly string[]).includes(approverRole)) throw new BadRequestException(tr('academic:thisApprovalPartyIsNotAllowed'));
    const before = (await this.rules())[groupId];
    await this.prisma.$transaction([
      this.prisma.academicApprovalRule.upsert({ where: { groupId }, create: { groupId, approverRole, updatedByUserId: userId }, update: { approverRole, updatedByUserId: userId } }),
      this.prisma.auditLog.create({ data: { action: 'ACADEMIC_APPROVAL_RULE_SET', entity: 'AcademicApprovalRule', entityId: groupId, userId, details: JSON.stringify({ groupId, from: before, to: approverRole }) } }),
    ]);
    return { groupId, approverRole };
  }
}
