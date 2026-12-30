import { tr, trLater } from '../i18n/index.js';
import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { Prisma } from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { AccessControlService, type Actor } from '../access-control/access-control.service.js';
import { day } from '../hr/hr-core.service.js';
import { notifyUsers } from '../notifications/notify.js';
import { localToday } from '../teaching/attendance-calc.js';
import { addDays, at, whyNot, type MemberType } from './library-rules.js';

export type Body = Record<string, unknown>; export type Tx = Prisma.TransactionClient;
export const TAKE = 50;
export const CATALOG = 'library.catalog.manage'; export const LOANS = 'library.loans.manage'; export const INVENTORY = 'library.inventory.manage'; export const REPORTS = 'library.reports.view'; export const SETTINGS = 'library.settings.manage';
export const ANY = [CATALOG, LOANS, INVENTORY, REPORTS, SETTINGS];
export const fullName = (s: { fullName: string | null; firstName: string; middleName: string | null; familyName: string }) => s.fullName?.trim() || [s.firstName, s.middleName, s.familyName].filter(Boolean).join(' ');
export interface Person { ref: string; studentId: string | null; userId: string | null; borrowerName: string; borrowerNo: string | null; borrowerType: MemberType; studentStatus: string | null; accountActive: boolean }
export const pageOf = (q: { page?: string }) => { const page = Math.max(1, Math.trunc(Number(q.page)) || 1); return { page, skip: (page - 1) * TAKE, take: TAKE }; };
export const pagesOf = (total: number) => Math.max(1, Math.ceil(total / TAKE));

@Injectable()
export class LibraryCore {
  constructor(readonly prisma: PrismaService, readonly access: AccessControlService) {}

  async log(tx: Tx, actor: Actor, action: string, id: string, details: object, entity = 'LibraryItem') { await tx.auditLog.create({ data: { action, entity, entityId: id, userId: actor.id, details: JSON.stringify(details) } }); }
  policy(tx: Tx = this.prisma) { return tx.libraryPolicy.upsert({ where: { id: 1 }, create: { id: 1 }, update: {} }); }
  async nameOf(tx: Tx, a: Actor) { const u = await tx.user.findUnique({ where: { id: a.id }, select: { displayName: true, username: true } }); return u?.displayName ?? u?.username ?? null; }
  // قفل المادة يرتّب كل ما يغيّر حالة نسخها.
  async lock(tx: Tx, id: string) { await tx.$queryRaw`SELECT "id" FROM "LibraryItem" WHERE "id" = ${id} FOR UPDATE`; const i = await tx.libraryItem.findUnique({ where: { id } }); if (!i) throw new NotFoundException(tr('library:theItemDoesNotExist')); return i; }
  async move(tx: Tx, copyId: string, kind: string, byName: string | null, note: string | null = null) { await tx.libraryCopyMove.create({ data: { copyId, kind, note, byName } }); }

  async person(tx: Tx, ref: string): Promise<Person> {
    const [k, id] = [ref.slice(0, 2), ref.slice(2)];
    const ofStudent = (s: { id: string; userId: string | null; universityId: string; status: string; fullName: string | null; firstName: string; middleName: string | null; familyName: string }): Person => ({ ref: `s:${s.id}`, studentId: s.id, userId: s.userId, borrowerName: fullName(s), borrowerNo: s.universityId, borrowerType: 'STUDENT', studentStatus: s.status, accountActive: true });
    if (k === 's:') { const s = await tx.student.findUnique({ where: { id } }); if (!s) throw new NotFoundException(tr('common:theStudentDoesNotExist')); return ofStudent(s); }
    if (k !== 'u:') throw new BadRequestException(tr('library:chooseTheBorrower'));
    const u = await tx.user.findUnique({ where: { id }, include: { student: true, role: true, teacherProfile: { select: { id: true } } } }); if (!u) throw new NotFoundException(tr('library:theBorrowerDoesNotExist'));
    if (u.student) return ofStudent(u.student);
    return { ref: `u:${u.id}`, studentId: null, userId: u.id, borrowerName: u.displayName ?? u.username ?? 'موظف', borrowerNo: null, borrowerType: u.teacherProfile || u.role.code === 'FACULTY_STAFF' ? 'FACULTY' : 'STAFF', studentStatus: null, accountActive: u.status === 'ACTIVE' };
  }
  // سجلات الشخص: الطالب بملفه، وغيره بحسابه.
  own(p: Pick<Person, 'studentId' | 'userId'>) { return p.studentId ? { studentId: p.studentId } : { studentId: null, userId: p.userId ?? '-' }; }

  async standing(tx: Tx, p: Person) {
    const today = at(localToday()); const mine = this.own(p);
    const [policy, open, late, fines, block] = await Promise.all([
      this.policy(tx), tx.libraryLoan.count({ where: { ...mine, status: 'ACTIVE' } }), tx.libraryLoan.count({ where: { ...mine, status: 'ACTIVE', dueOn: { lt: today } } }), tx.libraryFine.aggregate({ where: { ...mine, status: 'UNPAID' }, _sum: { amount: true } }),
      tx.libraryBlock.findFirst({ where: { ...mine, liftedAt: null, OR: [{ until: null }, { until: { gte: today } }] }, orderBy: { createdAt: 'desc' } }),
    ]);
    const unpaid = Number(fines._sum.amount ?? 0);
    return { policy, open, late, unpaid, block: block ? { id: block.id, reason: block.reason, until: day(block.until), by: block.byName, on: day(block.createdAt) } : null, reasons: whyNot({ type: p.borrowerType, studentStatus: p.studentStatus, accountActive: p.accountActive, open, late, unpaid, block: block ? { reason: block.reason, until: day(block.until) } : null }, policy) };
  }

  /* ---------- الحجز ---------- */
  // نسخة صارت متاحة: تُحجز لأقدم منتظر وتُبلَّغ، وإلا تبقى متاحة. تُستدعى والمادة مقفلة.
  async offer(tx: Tx, copyId: string, itemId: string, by: string | null) {
    const next = await tx.libraryRequest.findFirst({ where: { itemId, kind: 'BORROW', status: 'PENDING' }, orderBy: { createdAt: 'asc' }, include: { item: { select: { title: true, isActive: true, lendable: true } } } });
    if (!next || !next.item.isActive || !next.item.lendable) { await tx.libraryCopy.update({ where: { id: copyId }, data: { status: 'AVAILABLE' } }); return null; }
    await this.hold(tx, next, copyId, by); return next.borrowerName;
  }
  async hold(tx: Tx, r: { id: string; userId: string; borrowerName: string; item: { title: string } }, copyId: string, by: string | null) {
    const until = addDays(localToday(), (await this.policy(tx)).holdDays);
    await tx.libraryCopy.update({ where: { id: copyId }, data: { status: 'HELD' } });
    await tx.libraryRequest.update({ where: { id: r.id }, data: { status: 'READY', copyId, holdUntil: at(until), decidedAt: new Date(), decidedBy: by } });
    await this.move(tx, copyId, 'HELD', by, `${r.borrowerName} حتى ${until}`);
    await notifyUsers(tx, [r.userId], { kind: 'LIBRARY', title: trLater('library:yourReservationIsReadyForPickup'), body: trLater('library:titleIsHeldForYouInThe', { title: r.item.title, until }), link: '/my-library' });
  }
  // حجوزات لم تُستلم في موعدها: تنتهي وتنتقل النسخة لمن بعدها.
  async expireHolds() {
    const old = await this.prisma.libraryRequest.findMany({ where: { status: 'READY', holdUntil: { lt: at(localToday()) } }, select: { id: true, itemId: true }, take: 100 });
    for (const o of old) await this.prisma.$transaction(async (tx) => {
      const item = await this.lock(tx, o.itemId); const r = await tx.libraryRequest.findUnique({ where: { id: o.id } }); if (r?.status !== 'READY') return;
      await tx.libraryRequest.update({ where: { id: r.id }, data: { status: 'EXPIRED' } });
      await notifyUsers(tx, [r.userId], { kind: 'LIBRARY', title: trLater('library:yourReservationHasExpired'), body: trLater('library:titleWasNotPickedUpInTime', { title: item.title }), link: '/my-library' });
      if (r.copyId) { await this.move(tx, r.copyId, 'HOLD_ENDED', null, r.borrowerName); await this.offer(tx, r.copyId, r.itemId, null); }
    });
  }
}
