import { tr, trLater } from '../i18n/index.js';
import { BadRequestException, ConflictException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import type { Letter, Prisma } from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { AccessControlService, type Actor } from '../access-control/access-control.service.js';
import { dateNeed, dateOrNull, day, need, text } from '../hr/hr-core.service.js';
import { notifyUsers } from '../notifications/notify.js';
import { localToday } from '../teaching/attendance-calc.js';

type Body = Record<string, unknown>; type Tx = Prisma.TransactionClient;
export const DIRECTIONS = ['IN', 'OUT', 'INTERNAL']; const PRIORITIES = ['NORMAL', 'URGENT', 'IMMEDIATE'];
export const VIEW = 'correspondence.letters.view'; export const CREATE = 'correspondence.letters.create'; export const SECRET = 'correspondence.confidential.view';
const TAKE = 50;
const PRE: Record<string, string> = { IN: 'و', OUT: 'ص', INTERNAL: 'د' };
export const numberOf = (l: Pick<Letter, 'direction' | 'year' | 'seq'>) => `${PRE[l.direction]}/${l.seq}/${l.year}`;
const FULL = { referrals: { orderBy: { createdAt: 'asc' } }, replyTo: { select: { id: true, direction: true, year: true, seq: true, subject: true, confidential: true } }, replies: { select: { id: true, direction: true, year: true, seq: true, subject: true, confidential: true } } } as const;

@Injectable()
export class LettersService {
  constructor(private readonly prisma: PrismaService, private readonly access: AccessControlService) {}

  async rights(a: Actor) { const [view, create, secret] = await Promise.all([this.access.has(a, [VIEW, CREATE]), this.access.has(a, [CREATE]), this.access.has(a, [SECRET])]); return { view, create, secret }; }
  private async log(tx: Tx, a: Actor, action: string, id: string, details: object) { await tx.auditLog.create({ data: { action, entity: 'Letter', entityId: id, userId: a.id, details: JSON.stringify(details) } }); }
  private async nameOf(tx: Tx, id: string) { const u = await tx.user.findUnique({ where: { id }, select: { displayName: true, username: true } }); return u?.displayName ?? u?.username ?? 'موظف'; }

  // من يفتح الكتاب: صاحب صلاحية العرض (والسرّي بصلاحيته)، أو من أُحيل إليه هذا الكتاب تحديداً.
  async open(a: Actor, id: string, write = false) {
    const l = await this.prisma.letter.findUnique({ where: { id }, include: FULL }); if (!l) throw new NotFoundException(tr('stores:theLetterDoesNotExist'));
    const r = await this.rights(a); const staff = (write ? r.create : r.view) && (!l.confidential || r.secret);
    if (!staff && (write || !l.referrals.some((x) => x.toUserId === a.id))) throw new ForbiddenException(tr('stores:youDoNotHavePermissionForThis'));
    return { l, staff, rights: r };
  }

  private row(l: Letter & { referrals: Array<{ status: string; dueOn: Date | null; toName: string }> }) {
    const today = new Date(`${localToday()}T00:00:00Z`); const wait = l.referrals.filter((r) => r.status === 'PENDING');
    return { id: l.id, number: numberOf(l), direction: l.direction, date: day(l.date), party: l.party, subject: l.subject, category: l.category, priority: l.priority, confidential: l.confidential, status: l.status, dueOn: day(l.dueOn), externalNo: l.externalNo, archiveRef: l.archiveRef, waiting: wait.map((r) => r.toName), late: l.status === 'OPEN' && Boolean((l.dueOn && l.dueOn < today) || wait.some((r) => r.dueOn && r.dueOn < today)) };
  }
  async list(a: Actor, q: { direction?: string; status?: string; search?: string; from?: string; to?: string; page?: string }) {
    const { secret } = await this.rights(a); const s = q.search?.trim(); const page = Math.max(1, Number(q.page) || 1); const has = (k: string) => ({ [k]: { contains: s, mode: 'insensitive' as const } });
    const seq = s && /^\d{1,7}$/.test(s) ? [{ seq: Number(s) }] : [];
    const date = { ...(q.from ? { gte: dateNeed(q.from, 'من') } : {}), ...(q.to ? { lte: dateNeed(q.to, 'إلى') } : {}) };
    const where: Prisma.LetterWhereInput = { ...(secret ? {} : { confidential: false }), ...(q.direction ? { direction: q.direction } : {}), ...(q.status ? { status: q.status } : {}), ...(Object.keys(date).length ? { date } : {}), ...(s ? { OR: [...['subject', 'party', 'externalNo', 'summary', 'category', 'archiveRef'].map(has), ...seq] } : {}) };
    const [total, rows] = await Promise.all([this.prisma.letter.count({ where }), this.prisma.letter.findMany({ where, include: { referrals: { select: { status: true, dueOn: true, toName: true } } }, orderBy: [{ date: 'desc' }, { createdAt: 'desc' }], skip: (page - 1) * TAKE, take: TAKE })]);
    return { page, pages: Math.max(1, Math.ceil(total / TAKE)), total, rows: rows.map((r) => this.row(r)) };
  }
  async mine(a: Actor) {
    const rows = await this.prisma.letterReferral.findMany({ where: { toUserId: a.id }, include: { letter: { include: { referrals: { select: { status: true, dueOn: true, toName: true } } } } }, orderBy: [{ status: 'desc' }, { createdAt: 'desc' }], take: 200 });
    return { rights: await this.rights(a), rows: rows.map((r) => ({ id: r.id, letterId: r.letterId, number: numberOf(r.letter), subject: r.letter.subject, party: r.letter.party, instruction: r.instruction, from: r.fromName, on: day(r.createdAt), dueOn: day(r.dueOn), status: r.status, late: r.status === 'PENDING' && Boolean(r.dueOn && day(r.dueOn)! < localToday()) })) };
  }
  async get(a: Actor, id: string) {
    const { l, staff, rights } = await this.open(a, id); const files = await this.prisma.attachment.findMany({ where: { ownerType: 'LETTER', ownerId: id }, select: { id: true, fileName: true, sizeBytes: true }, orderBy: { createdAt: 'asc' } });
    const link = (x: { id: string; direction: string; year: number; seq: number; subject: string; confidential: boolean }) => ({ id: x.id, number: numberOf(x), subject: x.confidential && !rights.secret ? 'كتاب سرّي' : x.subject });
    return {
      ...this.row(l), summary: l.summary, externalDate: day(l.externalDate), by: l.createdByName, closedOn: day(l.closedAt), canEdit: staff && rights.create && l.status === 'OPEN', canReopen: staff && rights.create && l.status !== 'OPEN', canSecret: rights.secret, files,
      replyTo: l.replyTo ? link(l.replyTo) : null, replies: l.replies.map(link),
      // المُحال إليه يرى إحالته فقط، والديوان يرى الكل.
      referrals: l.referrals.filter((r) => staff || r.toUserId === a.id).map((r) => ({ id: r.id, to: r.toName, from: r.fromName, instruction: r.instruction, dueOn: day(r.dueOn), status: r.status, response: r.response, on: day(r.createdAt), respondedOn: day(r.respondedAt), mine: r.toUserId === a.id })),
    };
  }

  private async data(a: Actor, b: Body) {
    const priority = String(b.priority ?? 'NORMAL'); if (!PRIORITIES.includes(priority)) throw new BadRequestException(tr('stores:theImportanceIsNotValid'));
    const confidential = Boolean(b.confidential); if (confidential && !(await this.rights(a)).secret) throw new ForbiddenException(tr('stores:markingALetterAsConfidentialNeedsThe'));
    return { externalNo: text(b.externalNo, 60), externalDate: dateOrNull(b.externalDate, 'تاريخ كتاب الجهة'), party: need(b.party, 'الجهة'), subject: need(b.subject, 'الموضوع', 300), summary: text(b.summary, 4000), category: text(b.category, 100), priority, confidential, dueOn: dateOrNull(b.dueOn, 'موعد الإنجاز') };
  }
  async create(a: Actor, b: Body) {
    const direction = String(b.direction ?? ''); if (!DIRECTIONS.includes(direction)) throw new BadRequestException(tr('stores:setTheLetterType')); const data = await this.data(a, b);
    const date = dateNeed(b.date || localToday(), 'التاريخ'); if (day(date)! > localToday()) throw new BadRequestException(tr('stores:theRegistrationDateCannotBeInThe')); const year = date.getUTCFullYear(); const replyToId = text(b.replyToId, 60); if (replyToId) await this.open(a, replyToId);
    return this.prisma.$transaction(async (tx) => {
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`letter-${direction}-${year}`}))`;
      const max = await tx.letter.aggregate({ where: { direction, year }, _max: { seq: true } });
      const l = await tx.letter.create({ data: { ...data, direction, date, year, seq: (max._max.seq ?? 0) + 1, replyToId, createdById: a.id, createdByName: await this.nameOf(tx, a.id) } });
      await this.log(tx, a, 'LETTER_CREATED', l.id, { number: numberOf(l) }); return { id: l.id, number: numberOf(l) };
    });
  }
  async update(a: Actor, id: string, b: Body) {
    const { l } = await this.open(a, id, true); if (l.status !== 'OPEN') throw new ConflictException(tr('stores:theLetterIsArchivedReopenItTo')); const data = await this.data(a, b);
    await this.prisma.$transaction(async (tx) => { await tx.letter.update({ where: { id }, data }); await this.log(tx, a, 'LETTER_UPDATED', id, { number: numberOf(l) }); }); return { ok: true };
  }
  async setStatus(a: Actor, id: string, b: Body) {
    const { l } = await this.open(a, id, true); const close = Boolean(b.archive); if (close === (l.status !== 'OPEN')) throw new ConflictException(close ? tr('stores:theLetterIsArchived') : tr('stores:theLetterIsOpen'));
    const wait = l.referrals.filter((r) => r.status === 'PENDING'); if (close && wait.length && !b.force) throw new ConflictException(tr('stores:waitingForAReplyFromV0', { v0: wait.map((r) => r.toName).join(tr('common:listSeparator')) }));
    await this.prisma.$transaction(async (tx) => { await tx.letter.update({ where: { id }, data: { status: close ? 'ARCHIVED' : 'OPEN', closedAt: close ? new Date() : null, ...(close ? { archiveRef: text(b.archiveRef, 100) } : {}) } }); await this.log(tx, a, close ? 'LETTER_ARCHIVED' : 'LETTER_REOPENED', id, { number: numberOf(l) }); }); return { ok: true };
  }

  async people(q?: string) { const s = q?.trim() ?? ''; const has = { contains: s, mode: 'insensitive' as const }; return (await this.prisma.user.findMany({ where: { status: 'ACTIVE', student: null, ...(s ? { OR: [{ displayName: has }, { username: has }] } : {}) }, select: { id: true, displayName: true, username: true }, orderBy: { displayName: 'asc' }, take: 20 })).map((u) => ({ id: u.id, name: u.displayName ?? u.username ?? '' })); }
  async refer(a: Actor, id: string, b: Body) {
    const { l } = await this.open(a, id, true); if (l.status !== 'OPEN') throw new ConflictException(tr('stores:theLetterIsArchived'));
    const toUserId = need(b.toUserId, 'المُحال إليه'); const to = await this.prisma.user.findFirst({ where: { id: toUserId, status: 'ACTIVE', student: null }, select: { id: true } }); if (!to) throw new BadRequestException(tr('stores:theEmployeeDoesNotExistOrTheir'));
    if (l.referrals.some((r) => r.toUserId === toUserId && r.status === 'PENDING')) throw new ConflictException(tr('stores:theLetterHasBeenReferredToThis'));
    const instruction = need(b.instruction, 'المطلوب', 1000); const dueOn = dateOrNull(b.dueOn, 'الموعد');
    await this.prisma.$transaction(async (tx) => {
      await tx.letterReferral.create({ data: { letterId: id, toUserId, toName: await this.nameOf(tx, toUserId), fromName: await this.nameOf(tx, a.id), instruction, dueOn } });
      await notifyUsers(tx, [toUserId], { kind: 'LETTER', title: trLater('stores:letterNumberLHasBeenReferredTo', { l: numberOf(l) }), body: l.confidential ? trLater('stores:confidentialLetter') : l.subject, link: `/correspondence?letter=${id}` }); await this.log(tx, a, 'LETTER_REFERRED', id, { number: numberOf(l), to: toUserId });
    }); return { ok: true };
  }
  async respond(a: Actor, referralId: string, b: Body) {
    const response = need(b.response, 'الردّ', 2000);
    return this.prisma.$transaction(async (tx) => {
      const n = await tx.letterReferral.updateMany({ where: { id: referralId, toUserId: a.id, status: 'PENDING' }, data: { status: 'DONE', response, respondedAt: new Date() } }); if (!n.count) throw new ConflictException(tr('stores:thisReferralIsNotWaitingForYour'));
      const r = await tx.letterReferral.findUnique({ where: { id: referralId }, include: { letter: true } });
      await notifyUsers(tx, [r!.letter.createdById], { kind: 'LETTER', title: trLater('stores:replyToTheReferralOfLetterLetter', { letter: numberOf(r!.letter) }), body: r!.toName, link: `/correspondence?letter=${r!.letterId}` }); await this.log(tx, a, 'LETTER_REFERRAL_ANSWERED', r!.letterId, { number: numberOf(r!.letter) }); return { ok: true };
    });
  }
}
