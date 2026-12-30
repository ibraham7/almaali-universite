import { tr, trLater } from '../i18n/index.js';
import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import type { Prisma } from '../generated/prisma/client.js';
import type { Actor } from '../access-control/access-control.service.js';
import { day, need, numOrNull, text } from '../hr/hr-core.service.js';
import { notifyUsers } from '../notifications/notify.js';
import { localToday } from '../teaching/attendance-calc.js';
import { fullName, LibraryCore, pageOf, pagesOf, TAKE, type Body, type Person, type Tx } from './library-core.service.js';
import { addDays, at, copyNo, daysLate, isDate, loanDays, loanMax, type MemberType } from './library-rules.js';

const LOAN = { item: { select: { title: true, callNumber: true } }, copy: { select: { no: true } } } as const;
const REQ = { item: { select: { title: true, callNumber: true, location: true, copies: { where: { status: 'AVAILABLE' }, select: { id: true } } } }, loan: { select: { dueOn: true, renewals: true, status: true } }, copy: { select: { no: true } } } as const;
const LINK = '/my-library';
const TYPES: MemberType[] = ['STUDENT', 'FACULTY', 'STAFF'];

@Injectable()
export class LibraryLoans {
  constructor(private readonly core: LibraryCore) {}
  private get db() { return this.core.prisma; }

  /* ---------- الإعارة ---------- */
  async borrowers(q?: string) {
    const s = q?.trim() ?? ''; if (s.length < 2) return [];
    const has = { contains: s, mode: 'insensitive' as const }; const parts = s.split(/\s+/).map((p) => ({ OR: [{ fullName: { contains: p } }, { firstName: { contains: p } }, { familyName: { contains: p } }] }));
    const [st, us] = await Promise.all([
      this.db.student.findMany({ where: { OR: [{ universityId: { contains: s } }, { AND: parts }] }, select: { id: true, universityId: true, fullName: true, firstName: true, middleName: true, familyName: true }, take: 15 }),
      this.db.user.findMany({ where: { status: 'ACTIVE', student: null, OR: [{ displayName: has }, { username: has }] }, select: { id: true, displayName: true, username: true, teacherProfile: { select: { id: true } } }, take: 10 }),
    ]);
    return [...st.map((x) => ({ id: `s:${x.id}`, name: fullName(x), hint: tr('library:studentUniversityid', { universityId: x.universityId }) })), ...us.map((x) => ({ id: `u:${x.id}`, name: x.displayName ?? x.username ?? '', hint: x.teacherProfile ? tr('library:facultyMember') : tr('library:employee') }))];
  }
  private async due(v: unknown, fallback: string) { const due = text(v, 10) ?? fallback; if (!isDate(due) || due < localToday()) throw new BadRequestException(tr('library:theReturnDateIsNotValid')); return due; }
  private async findCopy(tx: Tx, code: string) {
    const c = await tx.libraryCopy.findFirst({ where: { OR: [{ barcode: code }, ...(/^\d{1,9}$/.test(code) ? [{ no: Number(code) }] : [])] } }); if (!c) throw new NotFoundException(tr('library:thereIsNoCopyWithNumberCode', { code })); return c;
  }

  private async lend(tx: Tx, actor: Actor, o: { itemId?: string | null; copy?: string | null; ref: string; dueOn?: unknown; note?: string | null }) {
    const wanted = o.copy ? await this.findCopy(tx, o.copy) : null; const itemId = wanted?.itemId ?? o.itemId; if (!itemId) throw new BadRequestException(tr('library:chooseTheBookOrEnterTheCopy'));
    if (wanted && o.itemId && wanted.itemId !== o.itemId) throw new BadRequestException(tr('library:thisCopyNumberBelongsToAnotherBook'));
    const item = await this.core.lock(tx, itemId); if (item.isDigital) throw new BadRequestException(tr('library:digitalItemsOpenDirectlyAndAreNot')); if (!item.isActive) throw new BadRequestException(tr('library:theItemIsSuspended')); if (!item.lendable) throw new BadRequestException(tr('library:thisItemIsForReadingInsideThe'));
    const p = await this.core.person(tx, o.ref);
    // نقفل المستعير كي لا يتجاوز الحد بإعارتين متزامنتين.
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${p.studentId ?? p.userId ?? ''}))`;
    if (await tx.libraryLoan.count({ where: { ...this.core.own(p), itemId, status: 'ACTIVE' } })) throw new ConflictException(tr('library:theBorrowerAlreadyHasACopyOf'));
    const st = await this.core.standing(tx, p); if (st.reasons.length) throw new ConflictException(tr('library:aLoanIsNotPossibleV0', { v0: st.reasons.join(tr('common:listSeparator')) }));
    const mine = p.userId || p.studentId ? await tx.libraryRequest.findFirst({ where: { itemId, kind: 'BORROW', status: { in: ['PENDING', 'READY'] }, ...(p.studentId ? { studentId: p.studentId } : { userId: p.userId! }) }, orderBy: { status: 'desc' } }) : null;
    const copy = wanted ? (await tx.libraryCopy.findUnique({ where: { id: wanted.id } }))! : mine?.copyId ? (await tx.libraryCopy.findUnique({ where: { id: mine.copyId } }))! : await tx.libraryCopy.findFirst({ where: { itemId, status: 'AVAILABLE' }, orderBy: { no: 'asc' } });
    if (!copy) throw new ConflictException((await tx.libraryCopy.count({ where: { itemId, status: 'HELD' } })) ? tr('library:noCopyIsAvailableTheRemainingOnes') : tr('library:allCopiesAreCurrentlyOnLoan'));
    if (copy.status !== 'AVAILABLE' && !(copy.status === 'HELD' && mine?.copyId === copy.id)) throw new ConflictException({ LOANED: tr('library:thisCopyIsOnLoan'), HELD: tr('library:thisCopyIsReservedForAnotherReader'), DAMAGED: tr('library:thisCopyIsDamaged'), MISSING: tr('library:thisCopyIsRecordedAsMissingUpdate'), WITHDRAWN: tr('library:thisCopyHasBeenWithdrawnFromUse') }[copy.status] ?? tr('library:theCopyIsNotAvailable'));
    const today = localToday(); const due = await this.due(o.dueOn, addDays(today, loanDays(st.policy, p.borrowerType))); const by = await this.core.nameOf(tx, actor);
    const loan = await tx.libraryLoan.create({ data: { itemId, copyId: copy.id, studentId: p.studentId, userId: p.userId, borrowerName: p.borrowerName, borrowerNo: p.borrowerNo, borrowerType: p.borrowerType, loanedOn: at(today), dueOn: at(due), note: o.note ?? null, issuedByName: by } });
    await tx.libraryCopy.update({ where: { id: copy.id }, data: { status: 'LOANED' } }); await this.core.move(tx, copy.id, 'LOANED', by, `${p.borrowerName} حتى ${due}`);
    if (mine) {
      await tx.libraryRequest.update({ where: { id: mine.id }, data: { status: 'DONE', decidedAt: new Date(), decidedBy: by, copyId: copy.id } });
      // أخذ نسخة غير المحجوزة له: تتحرر المحجوزة لمن بعده.
      if (mine.copyId && mine.copyId !== copy.id) await this.core.offer(tx, mine.copyId, itemId, by);
    }
    await notifyUsers(tx, [p.userId], { kind: 'LIBRARY', title: trLater('library:bookLoan'), body: trLater('library:titleHasBeenLoanedToYouUntil', { title: item.title, due }), link: LINK });
    await this.core.log(tx, actor, 'LIBRARY_LOANED', itemId, { title: item.title, المستعير: p.borrowerName, 'موعد الإعادة': due }); return { id: loan.id, copy: copyNo(copy.no), dueOn: due };
  }
  async loan(actor: Actor, b: Body) { await this.core.expireHolds(); return this.db.$transaction((tx) => this.lend(tx, actor, { itemId: text(b.itemId, 60), copy: text(b.copy, 60), ref: need(b.borrower, 'المستعير'), dueOn: b.dueOn, note: text(b.note, 500) })); }

  private shape(l: Prisma.LibraryLoanGetPayload<{ include: typeof LOAN }>) {
    const today = localToday(); const dueOn = day(l.dueOn)!; const late = l.status === 'ACTIVE' && dueOn < today;
    return { id: l.id, itemId: l.itemId, title: l.item.title, callNumber: l.item.callNumber, copy: l.copy ? copyNo(l.copy.no) : null, ref: l.studentId ? `s:${l.studentId}` : `u:${l.userId}`, borrower: l.borrowerName, borrowerNo: l.borrowerNo, borrowerType: l.borrowerType, loanedOn: day(l.loanedOn), dueOn, closedOn: day(l.closedOn), status: l.status, late, lateDays: daysLate(dueOn, l.status === 'ACTIVE' ? today : day(l.closedOn) ?? dueOn), renewals: l.renewals, note: l.note, remindedOn: day(l.remindedAt), issuedBy: l.issuedByName };
  }
  async loans(q: Partial<Record<'state' | 'search' | 'type' | 'from' | 'to' | 'page', string>>) {
    const s = q.search?.trim(); const { page, skip } = pageOf(q); const no = s && /^\d{1,9}$/.test(s) ? Number(s) : undefined; const d = (v?: string) => (v && isDate(v) ? at(v) : undefined);
    const where: Prisma.LibraryLoanWhereInput = {
      ...(q.state === 'LATE' ? { status: 'ACTIVE', dueOn: { lt: at(localToday()) } } : q.state ? { status: q.state } : {}), ...(q.type ? { borrowerType: q.type } : {}), ...(d(q.from) || d(q.to) ? { loanedOn: { gte: d(q.from), lte: d(q.to) } } : {}),
      ...(s ? { OR: [{ borrowerName: { contains: s } }, { borrowerNo: { contains: s } }, { item: { title: { contains: s, mode: 'insensitive' } } }, { copy: { barcode: s } }, ...(no !== undefined ? [{ copy: { no } }] : [])] } : {}),
    };
    const [total, rows] = await Promise.all([this.db.libraryLoan.count({ where }), this.db.libraryLoan.findMany({ where, include: LOAN, orderBy: q.state === 'ACTIVE' || q.state === 'LATE' ? [{ dueOn: 'asc' }, { id: 'asc' }] : [{ status: 'asc' }, { loanedOn: 'desc' }, { id: 'asc' }], skip, take: TAKE })]);
    return { page, pages: pagesOf(total), total, rows: rows.map((r) => this.shape(r)) };
  }

  private async extend(tx: Tx, id: string, by: string | null, o: { own?: Actor; dueOn?: unknown; approved?: boolean }) {
    await tx.$queryRaw`SELECT "id" FROM "LibraryLoan" WHERE "id" = ${id} FOR UPDATE`;
    const l = await tx.libraryLoan.findUnique({ where: { id }, include: LOAN }); if (!l || (o.own && l.userId !== o.own.id)) throw new NotFoundException(tr('library:theLoanDoesNotExist'));
    if (l.status !== 'ACTIVE') throw new ConflictException(tr('library:theLoanIsClosed'));
    const pol = await this.core.policy(tx); const today = localToday(); const dueOn = day(l.dueOn)!;
    if (!o.approved && l.renewals >= pol.maxRenewals) throw new ConflictException(o.own ? tr('library:youHaveUsedAllTheRenewalsSend') : tr('library:allTheRenewalsAllowedByThePolicy'));
    if (o.own) {
      if (!pol.selfRenew) throw new ConflictException(tr('library:extensionNeedsARequestThatTheLibrary')); if (dueOn < today) throw new ConflictException(tr('library:theBookIsOverdueContactTheLibrary'));
      if (await tx.libraryRequest.count({ where: { itemId: l.itemId, kind: 'BORROW', status: 'PENDING', userId: { not: o.own.id } } })) throw new ConflictException(tr('library:anotherReaderHasRequestedTheBookSo'));
    }
    const due = await this.due(o.dueOn, addDays(dueOn > today ? dueOn : today, loanDays(pol, l.borrowerType as MemberType))); if (due <= dueOn) throw new BadRequestException(tr('common:theNewDateMustBeAfterThe'));
    const r = await tx.libraryLoan.update({ where: { id }, data: { renewals: { increment: 1 }, remindedAt: null, dueOn: at(due) }, include: LOAN }); if (l.copyId) await this.core.move(tx, l.copyId, 'RENEWED', by, `${l.borrowerName} حتى ${due}`);
    await tx.libraryRequest.updateMany({ where: { loanId: id, kind: 'RENEW', status: 'PENDING' }, data: { status: 'DONE', decidedAt: new Date(), decidedBy: by } }); return this.shape(r);
  }
  renew(actor: Actor, id: string, b: Body = {}) { return this.db.$transaction(async (tx) => this.extend(tx, id, await this.core.nameOf(tx, actor), { dueOn: b.dueOn })); }
  renewMine(actor: Actor, id: string) { return this.db.$transaction(async (tx) => this.extend(tx, id, 'القارئ من حسابه', { own: actor })); }

  // إرجاع سليم أو تالف، أو تسجيل فقدان. الغرامة إن كانت مفعّلة بالسياسة.
  close(actor: Actor, id: string, b: Body) {
    const how = b.lost ? 'LOST' : b.damaged ? 'DAMAGED' : 'GOOD'; const note = text(b.note, 500);
    return this.db.$transaction(async (tx) => {
      const l0 = await tx.libraryLoan.findUnique({ where: { id }, include: LOAN }); if (!l0) throw new NotFoundException(tr('library:theLoanDoesNotExist'));
      const item = await this.core.lock(tx, l0.itemId); const today = localToday(); const by = await this.core.nameOf(tx, actor);
      const done = await tx.libraryLoan.updateMany({ where: { id, status: 'ACTIVE' }, data: { status: how === 'LOST' ? 'LOST' : 'RETURNED', closedOn: at(today), ...(note ? { note } : {}) } }); if (!done.count) throw new ConflictException(tr('library:theLoanIsClosed'));
      await tx.libraryRequest.updateMany({ where: { loanId: id, kind: 'RENEW', status: 'PENDING' }, data: { status: 'CANCELLED', decidedAt: new Date() } });
      let offered: string | null = null;
      if (l0.copyId) {
        await this.core.move(tx, l0.copyId, how === 'LOST' ? 'MISSING' : how === 'DAMAGED' ? 'DAMAGED' : 'RETURNED', by, note ? `${l0.borrowerName} — ${note}` : l0.borrowerName);
        if (how === 'GOOD') offered = await this.core.offer(tx, l0.copyId, l0.itemId, by); else await tx.libraryCopy.update({ where: { id: l0.copyId }, data: { status: how === 'LOST' ? 'MISSING' : 'DAMAGED' } });
      }
      const pol = await this.core.policy(tx); const late = daysLate(day(l0.dueOn)!, today); let fined = 0;
      if (pol.finesOn) {
        const who = { loanId: id, studentId: l0.studentId, userId: l0.userId, borrowerName: l0.borrowerName, borrowerNo: l0.borrowerNo }; const perDay = Number(pol.finePerDay); const extra = how === 'GOOD' ? null : numOrNull(b.fine, 'قيمة الغرامة', 0, 1e9);
        if (late && perDay) { await tx.libraryFine.create({ data: { ...who, reason: 'LATE', days: late, amount: late * perDay } }); fined += late * perDay; }
        if (extra) { await tx.libraryFine.create({ data: { ...who, reason: how, amount: extra } }); fined += extra; }
        if (fined) await notifyUsers(tx, [l0.userId], { kind: 'LIBRARY', title: trLater('library:libraryFine'), body: trLater('library:aFineOfFinedHasBeenRecorded', { fined, title: item.title }), link: LINK });
      }
      await this.core.log(tx, actor, how === 'LOST' ? 'LIBRARY_LOST' : 'LIBRARY_RETURNED', l0.itemId, { title: item.title, المستعير: l0.borrowerName, ...(how === 'DAMAGED' ? { الحالة: 'تالف' } : {}) }); return { late, fined, offered };
    });
  }
  // إرجاع سريع برقم النسخة.
  async returnByCopy(actor: Actor, b: Body) {
    const code = need(b.copy, 'رقم النسخة', 60); const c = await this.findCopy(this.db, code); const l = await this.db.libraryLoan.findFirst({ where: { copyId: c.id, status: 'ACTIVE' }, include: LOAN }); if (!l) throw new ConflictException(tr('library:thisCopyIsNotOnLoan'));
    return { title: l.item.title, borrower: l.borrowerName, ...(await this.close(actor, l.id, {})) };
  }
  // تذكير المتأخرين ومن بقي لهم يومان، مرة واحدة باليوم لكل إعارة.
  async remind() {
    const today = localToday(); const rows = await this.db.libraryLoan.findMany({ where: { status: 'ACTIVE', userId: { not: null }, dueOn: { lte: at(addDays(today, 2)) }, OR: [{ remindedAt: null }, { remindedAt: { lt: at(today) } }] }, include: LOAN });
    for (const l of rows) await this.db.$transaction(async (tx) => { await notifyUsers(tx, [l.userId], { kind: 'LIBRARY', title: l.dueOn < at(today) ? trLater('library:aBookIsOverdue') : trLater('library:aBookIsDueSoon'), body: trLater('library:titleIsDueOnDueon', { title: l.item.title, dueOn: day(l.dueOn) }), link: LINK }); await tx.libraryLoan.update({ where: { id: l.id }, data: { remindedAt: new Date() } }); });
    return { sent: rows.length };
  }

  /* ---------- الحجوزات والطلبات ---------- */
  async requests(q: Partial<Record<'kind' | 'status' | 'search' | 'page', string>>) {
    await this.core.expireHolds(); const { page, skip } = pageOf(q); const s = q.search?.trim(); const kind = q.kind || undefined;
    const where: Prisma.LibraryRequestWhereInput = { ...(kind ? { kind } : {}), ...(q.status === 'OPEN' ? { status: { in: ['PENDING', 'READY'] } } : q.status ? { status: q.status } : {}), ...(s ? { OR: [{ borrowerName: { contains: s } }, { borrowerNo: { contains: s } }, { item: { title: { contains: s, mode: 'insensitive' } } }] } : {}) };
    const [total, rows, open] = await Promise.all([this.db.libraryRequest.count({ where }), this.db.libraryRequest.findMany({ where, include: REQ, orderBy: [{ createdAt: q.status === 'OPEN' || q.status === 'PENDING' ? 'asc' : 'desc' }, { id: 'asc' }], skip, take: TAKE }), this.db.libraryRequest.groupBy({ by: ['kind'], where: { status: { in: ['PENDING', 'READY'] } }, _count: { _all: true } })]);
    return { page, pages: pagesOf(total), total, open: Object.fromEntries(open.map((o) => [o.kind, o._count._all])), rows: rows.map((r) => ({ id: r.id, kind: r.kind, status: r.status, title: r.item.title, callNumber: r.item.callNumber, location: r.item.location, borrower: r.borrowerName, borrowerNo: r.borrowerNo, on: day(r.createdAt), note: r.note, reply: r.reply, available: r.item.copies.length, copy: r.status === 'READY' && r.copy ? copyNo(r.copy.no) : null, holdUntil: day(r.holdUntil), accessUntil: day(r.accessUntil), dueOn: r.kind === 'RENEW' ? day(r.loan?.dueOn) : null, renewals: r.kind === 'RENEW' ? r.loan?.renewals ?? null : null, decidedOn: day(r.decidedAt), decidedBy: r.decidedBy })) };
  }
  // accept: تسليم الكتاب، أو قبول التمديد، أو فتح المادة الرقمية. hold: حفظ نسخة للاستلام. غير ذلك رفض بسبب.
  async decide(actor: Actor, id: string, b: Body) {
    await this.core.expireHolds();
    return this.db.$transaction(async (tx) => {
      const r0 = await tx.libraryRequest.findUnique({ where: { id }, select: { itemId: true } }); if (!r0) throw new NotFoundException(tr('common:theRequestDoesNotExist')); await this.core.lock(tx, r0.itemId);
      const r = (await tx.libraryRequest.findUnique({ where: { id }, include: { item: true } }))!; if (!['PENDING', 'READY'].includes(r.status)) throw new ConflictException(tr('common:thisRequestHasAlreadyBeenProcessed'));
      const by = await this.core.nameOf(tx, actor); const done = { status: 'DONE', decidedAt: new Date(), decidedBy: by };
      if (b.accept) {
        if (r.kind === 'RENEW') { if (!r.loanId) throw new ConflictException(tr('library:theLoanDoesNotExist')); const l = await this.extend(tx, r.loanId, by, { dueOn: b.dueOn, approved: true }); await notifyUsers(tx, [r.userId], { kind: 'LIBRARY', title: trLater('library:yourExtensionRequestWasAccepted'), body: trLater('library:titleIsNowDueOnDueon', { title: r.item.title, dueOn: l.dueOn }), link: LINK }); await this.core.log(tx, actor, 'LIBRARY_REQUEST_ACCEPTED', r.itemId, { title: r.item.title, 'صاحب الطلب': r.borrowerName }); return l; }
        if (r.kind === 'DIGITAL') { const until = text(b.accessUntil, 10); if (until && (!isDate(until) || until < localToday())) throw new BadRequestException(tr('library:theAccessEndDateIsNotValid')); await tx.libraryRequest.update({ where: { id }, data: { ...done, accessUntil: until ? at(until) : null } }); await notifyUsers(tx, [r.userId], { kind: 'LIBRARY', title: trLater('library:aDigitalItemIsNowAvailableTo'), body: trLater('library:titleIsAvailableInYourAccountV1', { title: r.item.title, v1: until ? trLater('library:untilUntil', { until }) : '' }), link: LINK }); await this.core.log(tx, actor, 'LIBRARY_REQUEST_ACCEPTED', r.itemId, { title: r.item.title, 'صاحب الطلب': r.borrowerName }); return { ok: true }; }
        return this.lend(tx, actor, { itemId: r.itemId, ref: r.studentId ? `s:${r.studentId}` : `u:${r.userId}`, dueOn: b.dueOn });
      }
      if (b.hold) {
        if (r.kind !== 'BORROW' || r.status !== 'PENDING') throw new BadRequestException(tr('library:noBookIsHeldForThisRequest')); const c = await tx.libraryCopy.findFirst({ where: { itemId: r.itemId, status: 'AVAILABLE' }, orderBy: { no: 'asc' } }); if (!c) throw new ConflictException(tr('library:noCopyIsAvailableNowTheFirst'));
        await this.core.hold(tx, r, c.id, by); return { ok: true, copy: copyNo(c.no) };
      }
      const reply = need(b.reply, 'سبب الرفض', 300); await tx.libraryRequest.update({ where: { id }, data: { status: 'REJECTED', reply, decidedAt: new Date(), decidedBy: by } });
      if (r.status === 'READY' && r.copyId) { await this.core.move(tx, r.copyId, 'HOLD_ENDED', by, r.borrowerName); await this.core.offer(tx, r.copyId, r.itemId, by); }
      await notifyUsers(tx, [r.userId], { kind: 'LIBRARY', title: r.kind === 'RENEW' ? trLater('library:yourExtensionRequestWasRejected') : r.kind === 'DIGITAL' ? trLater('library:yourDigitalItemRequestWasRejected') : trLater('library:yourLoanRequestWasRejected'), body: `«${r.item.title}»: ${reply}`, link: LINK });
      await this.core.log(tx, actor, 'LIBRARY_REQUEST_REJECTED', r.itemId, { title: r.item.title, 'صاحب الطلب': r.borrowerName, السبب: reply }); return { ok: true };
    });
  }

  /* ---------- المستفيدون ---------- */
  async members(q: Partial<Record<'type' | 'search' | 'only' | 'page', string>>) {
    const type = TYPES.includes(q.type as MemberType) ? (q.type as MemberType) : 'STUDENT'; const { page, skip } = pageOf(q); const s = q.search?.trim(); const today = at(localToday()); const parts = (s ?? '').split(/\s+/).filter(Boolean);
    // تصفية من له إعارات حالية أو متأخرة.
    const loanWhere: Prisma.LibraryLoanWhereInput | null = q.only === 'LATE' ? { status: 'ACTIVE', dueOn: { lt: today } } : q.only === 'ACTIVE' ? { status: 'ACTIVE' } : null;
    const blocked = q.only === 'BLOCKED' ? await this.db.libraryBlock.findMany({ where: { liftedAt: null, OR: [{ until: null }, { until: { gte: today } }] }, select: { studentId: true, userId: true } }) : null;
    const some = blocked ?? (loanWhere ? await this.db.libraryLoan.findMany({ where: { ...loanWhere, borrowerType: type }, select: { studentId: true, userId: true } }) : null); const pick = (l: Array<string | null>) => ({ id: { in: [...new Set(l.filter((x): x is string => Boolean(x)))] } });
    let total: number; let people: Array<{ ref: string; name: string; no: string | null; place: string | null; studentId: string | null; userId: string | null }>;
    if (type === 'STUDENT') {
      const where: Prisma.StudentWhereInput = { ...(some ? pick(some.map((x) => x.studentId)) : {}), ...(s ? { OR: [{ universityId: { contains: s } }, { AND: parts.map((p) => ({ OR: [{ fullName: { contains: p } }, { firstName: { contains: p } }, { familyName: { contains: p } }] })) }] } : {}) };
      const [n, rows] = await Promise.all([this.db.student.count({ where }), this.db.student.findMany({ where, orderBy: { universityId: 'asc' }, skip, take: TAKE, select: { id: true, userId: true, universityId: true, fullName: true, firstName: true, middleName: true, familyName: true, collegeId: true } })]);
      const col = new Map((await this.db.college.findMany({ where: { id: { in: rows.map((r) => r.collegeId).filter((x): x is string => Boolean(x)) } }, select: { id: true, nameAr: true } })).map((c) => [c.id, c.nameAr]));
      total = n; people = rows.map((r) => ({ ref: `s:${r.id}`, name: fullName(r), no: r.universityId, place: r.collegeId ? col.get(r.collegeId) ?? null : null, studentId: r.id, userId: r.userId }));
    } else {
      const faculty: Prisma.UserWhereInput = { OR: [{ teacherProfile: { isNot: null } }, { role: { code: 'FACULTY_STAFF' } }] }; const like = { contains: s, mode: 'insensitive' as const };
      const where: Prisma.UserWhereInput = { AND: [{ status: 'ACTIVE', student: null, role: { code: { not: 'STUDENT' } } }, type === 'FACULTY' ? faculty : { NOT: faculty }, ...(some ? [pick(some.filter((x) => !x.studentId).map((x) => x.userId))] : []), ...(s ? [{ OR: [{ displayName: like }, { username: like }] }] : [])] };
      const [n, rows] = await Promise.all([this.db.user.count({ where }), this.db.user.findMany({ where, orderBy: [{ displayName: 'asc' }, { id: 'asc' }], skip, take: TAKE, select: { id: true, displayName: true, username: true } })]);
      const files = new Map((await this.db.hrEmployee.findMany({ where: { userId: { in: rows.map((r) => r.id) } }, select: { userId: true, number: true, college: { select: { nameAr: true } }, department: { select: { nameAr: true } } } })).map((e) => [e.userId, e]));
      total = n; people = rows.map((r) => ({ ref: `u:${r.id}`, name: r.displayName ?? r.username ?? '—', no: files.get(r.id)?.number ?? null, place: files.get(r.id)?.department?.nameAr ?? files.get(r.id)?.college?.nameAr ?? null, studentId: null, userId: r.id }));
    }
    const standing = await this.standings(people.map((p) => p.ref)); return { page, pages: pagesOf(total), total, rows: people.map((p) => ({ ref: p.ref, name: p.name, no: p.no, place: p.place, ...standing.get(p.ref)! })) };
  }
  // أوضاع صفحة كاملة من المستفيدين باتصالين متوازيين كحد أقصى.
  private async standings(refs: string[]) {
    const out = new Map<string, { open: number; late: number; blocked: boolean; reasons: string[]; max: number }>(); const queue = [...refs];
    const work = async () => { for (let ref = queue.shift(); ref; ref = queue.shift()) { const p = await this.core.person(this.db, ref); const st = await this.core.standing(this.db, p); out.set(ref, { open: st.open, late: st.late, blocked: Boolean(st.block), reasons: st.reasons, max: loanMax(st.policy, p.borrowerType) }); } };
    await Promise.all([work(), work()]); return out;
  }
  async member(ref: string) {
    const p = await this.core.person(this.db, ref); const own = this.core.own(p);
    const [st, loans, requests, fines, blocks, total, extra] = await Promise.all([this.core.standing(this.db, p), this.db.libraryLoan.findMany({ where: own, include: LOAN, orderBy: [{ status: 'asc' }, { loanedOn: 'desc' }], take: 100 }), this.db.libraryRequest.findMany({ where: p.studentId ? { studentId: p.studentId } : { userId: p.userId ?? '-' }, include: { item: { select: { title: true } } }, orderBy: { createdAt: 'desc' }, take: 30 }), this.db.libraryFine.findMany({ where: own, include: { loan: { select: { item: { select: { title: true } } } } }, orderBy: { createdAt: 'desc' }, take: 50 }), this.db.libraryBlock.findMany({ where: own, orderBy: { createdAt: 'desc' }, take: 20 }), this.db.libraryLoan.count({ where: own }), this.details(p)]);
    return { ref: p.ref, name: p.borrowerName, no: p.borrowerNo ?? extra.no, type: p.borrowerType, studentStatus: p.studentStatus, phone: extra.phone, college: extra.college, department: extra.department, open: st.open, late: st.late, unpaid: st.unpaid, max: loanMax(st.policy, p.borrowerType), finesOn: st.policy.finesOn, reasons: st.reasons, block: st.block, total, loans: loans.map((l) => this.shape(l)), requests: requests.map((r) => ({ id: r.id, kind: r.kind, title: r.item.title, status: r.status, on: day(r.createdAt) })), fines: fines.map((f) => ({ id: f.id, title: f.loan.item.title, reason: f.reason, days: f.days, amount: Number(f.amount), status: f.status, on: day(f.createdAt), settledOn: day(f.settledAt), by: f.settledName, note: f.note })), blocks: blocks.map((b) => ({ id: b.id, reason: b.reason, until: day(b.until), by: b.byName, on: day(b.createdAt), liftedOn: day(b.liftedAt) })) };
  }
  private async details(p: Person): Promise<{ no: string | null; phone: string | null; college: string | null; department: string | null }> {
    if (p.studentId) { const s = await this.db.student.findUnique({ where: { id: p.studentId }, select: { phone: true, collegeId: true, departmentId: true } }); const [c, d] = await Promise.all([s?.collegeId ? this.db.college.findUnique({ where: { id: s.collegeId }, select: { nameAr: true } }) : null, s?.departmentId ? this.db.department.findUnique({ where: { id: s.departmentId }, select: { nameAr: true } }) : null]); return { no: p.borrowerNo, phone: s?.phone ?? null, college: c?.nameAr ?? null, department: d?.nameAr ?? null }; }
    const e = await this.db.hrEmployee.findFirst({ where: { userId: p.userId ?? '-' }, select: { number: true, college: { select: { nameAr: true } }, department: { select: { nameAr: true } } } }); return { no: e?.number ?? null, phone: null, college: e?.college?.nameAr ?? null, department: e?.department?.nameAr ?? null };
  }
  async block(actor: Actor, ref: string, b: Body) {
    const reason = need(b.reason, 'السبب', 300); const until = text(b.until, 10); if (until && (!isDate(until) || until < localToday())) throw new BadRequestException(tr('library:theEndDateIsNotValid'));
    return this.db.$transaction(async (tx) => {
      const p = await this.core.person(tx, ref); if ((await this.core.standing(tx, p)).block) throw new ConflictException(tr('library:alreadySuspended'));
      const r = await tx.libraryBlock.create({ data: { studentId: p.studentId, userId: p.userId, reason, until: until ? at(until) : null, byName: await this.core.nameOf(tx, actor) } });
      await notifyUsers(tx, [p.userId], { kind: 'LIBRARY', title: trLater('library:yourLibraryBorrowingHasBeenSuspended'), body: reason, link: LINK }); await this.core.log(tx, actor, 'LIBRARY_MEMBER_BLOCKED', r.id, { name: p.borrowerName, السبب: reason }, 'LibraryBlock'); return { ok: true };
    });
  }
  async unblock(actor: Actor, ref: string) {
    return this.db.$transaction(async (tx) => { const p = await this.core.person(tx, ref); const r = await tx.libraryBlock.updateMany({ where: { ...this.core.own(p), liftedAt: null }, data: { liftedAt: new Date() } }); if (!r.count) throw new ConflictException(tr('library:notSuspended')); await notifyUsers(tx, [p.userId], { kind: 'LIBRARY', title: trLater('library:yourBorrowingSuspensionHasBeenLifted'), body: trLater('library:youCanBorrowFromTheLibrary'), link: LINK }); await this.core.log(tx, actor, 'LIBRARY_MEMBER_UNBLOCKED', p.studentId ?? p.userId ?? ref, { name: p.borrowerName }, 'LibraryBlock'); return { ok: true }; });
  }
  async settle(actor: Actor, id: string, b: Body) {
    const status = String(b.status); if (!['PAID', 'WAIVED'].includes(status)) throw new BadRequestException(tr('common:theStatusIsNotValid')); const note = status === 'WAIVED' ? need(b.note, 'سبب الإعفاء', 300) : text(b.note, 300);
    return this.db.$transaction(async (tx) => { const r = await tx.libraryFine.updateMany({ where: { id, status: 'UNPAID' }, data: { status, note, settledAt: new Date(), settledName: await this.core.nameOf(tx, actor) } }); if (!r.count) throw new ConflictException(tr('library:theFineDoesNotExistOrHas')); const f = (await tx.libraryFine.findUnique({ where: { id } }))!; await this.core.log(tx, actor, status === 'PAID' ? 'LIBRARY_FINE_PAID' : 'LIBRARY_FINE_WAIVED', id, { name: f.borrowerName }, 'LibraryFine'); return { ok: true }; });
  }

  /* ---------- حساب القارئ ---------- */
  async mine(actor: Actor) {
    await this.core.expireHolds(); const p = await this.core.person(this.db, `u:${actor.id}`); const own = this.core.own(p); const today = at(localToday());
    const [st, loans, requests, notices] = await Promise.all([this.core.standing(this.db, p), this.db.libraryLoan.findMany({ where: own, include: LOAN, orderBy: [{ status: 'asc' }, { loanedOn: 'desc' }], take: 50 }), this.db.libraryRequest.findMany({ where: { userId: actor.id }, include: { item: { select: { title: true } } }, orderBy: { createdAt: 'desc' }, take: 30 }), this.db.libraryNotice.findMany({ where: { isActive: true, audience: 'ALL', OR: [{ kind: 'EVENT', onDate: { gte: today } }, { kind: 'NOTICE', onDate: { gte: at(addDays(localToday(), -30)), lte: today } }] }, orderBy: { onDate: 'desc' }, take: 5 })]);
    const pol = st.policy; const mayExtend = new Set(requests.filter((r) => r.kind === 'RENEW' && r.status === 'PENDING').map((r) => r.loanId));
    return { policy: { days: loanDays(pol, p.borrowerType), max: loanMax(pol, p.borrowerType), maxRenewals: pol.maxRenewals, selfRenew: pol.selfRenew, holdDays: pol.holdDays }, reasons: st.reasons, loans: loans.map((l) => { const { ref: _r, issuedBy: _i, ...x } = this.shape(l); void _r; void _i; return { ...x, asked: mayExtend.has(l.id) }; }), requests: requests.map((r) => ({ id: r.id, kind: r.kind, itemId: r.itemId, title: r.item.title, status: r.status, reply: r.reply, holdUntil: day(r.holdUntil), accessUntil: day(r.accessUntil), on: day(r.createdAt) })), notices: notices.map((n) => ({ id: n.id, kind: n.kind, title: n.title, body: n.body, on: day(n.onDate), time: n.atTime, place: n.place })) };
  }
  request(actor: Actor, itemId: string, b: Body = {}) { return this.db.$transaction((tx) => this.ask(tx, `u:${actor.id}`, itemId, b)); }
  // حجز يسجّله أمين المكتبة لمستفيد: يُحفظ له الكتاب فوراً إن توفرت نسخة، وإلا ينتظر دوره.
  reserve(actor: Actor, b: Body) {
    return this.db.$transaction(async (tx) => {
      const r = await this.ask(tx, need(b.borrower, 'المستفيد'), need(b.itemId, 'الكتاب'), { note: b.note }); const by = await this.core.nameOf(tx, actor); if (r.kind !== 'BORROW') return { ready: false };
      const c = await tx.libraryCopy.findFirst({ where: { itemId: r.itemId, status: 'AVAILABLE' }, orderBy: { no: 'asc' } }); if (c) await this.core.hold(tx, r, c.id, by); return { ready: Boolean(c), copy: c ? copyNo(c.no) : null };
    });
  }
  private async ask(tx: Tx, ref: string, itemId: string, b: Body) {
    const p = await this.core.person(tx, ref); if (!p.userId) throw new BadRequestException(tr('library:thisMemberHasNoSignInAccount')); const userId = p.userId;
    const item = await this.core.lock(tx, itemId); if (!item.isActive) throw new BadRequestException(tr('library:theItemIsSuspended')); const kind = item.isDigital ? 'DIGITAL' : 'BORROW';
    if (kind === 'DIGITAL' && item.access !== 'REQUEST') throw new BadRequestException(tr('library:theItemIsOpenToYouDirectly')); if (kind === 'BORROW' && !item.lendable) throw new BadRequestException(tr('library:thisItemIsForReadingInsideThe'));
    if (await tx.libraryRequest.count({ where: { itemId, userId, status: { in: ['PENDING', 'READY'] } } })) throw new ConflictException(tr('library:thereIsARequestForThisItem'));
    if (await tx.libraryLoan.count({ where: { itemId, userId, status: 'ACTIVE' } })) throw new ConflictException(tr('library:theBookIsCurrentlyOnLoanTo'));
    if ((await tx.libraryRequest.count({ where: { userId, status: { in: ['PENDING', 'READY'] } } })) >= 5) throw new ConflictException(tr('library:thereAre5RequestsInProcessWhich'));
    const st = await this.core.standing(tx, p); if (st.block) throw new ConflictException(st.reasons[0]);
    const r = await tx.libraryRequest.create({ data: { kind, itemId, userId, studentId: p.studentId, borrowerName: p.borrowerName, borrowerNo: p.borrowerNo, note: text(b.note, 300) }, include: { item: { select: { title: true } } } }); return r;
  }
  // طلب تمديد يبتّ به أمين المكتبة (بعد استنفاد التمديد من الحساب أو عند إيقافه).
  askExtend(actor: Actor, loanId: string, b: Body) {
    return this.db.$transaction(async (tx) => {
      const l = await tx.libraryLoan.findUnique({ where: { id: loanId } }); if (!l || l.userId !== actor.id || l.status !== 'ACTIVE') throw new NotFoundException(tr('library:theLoanDoesNotExist')); await this.core.lock(tx, l.itemId);
      if (await tx.libraryRequest.count({ where: { loanId, kind: 'RENEW', status: 'PENDING' } })) throw new ConflictException(tr('library:theExtensionRequestIsInProcess'));
      const r = await tx.libraryRequest.create({ data: { kind: 'RENEW', itemId: l.itemId, loanId, userId: actor.id, studentId: l.studentId, borrowerName: l.borrowerName, borrowerNo: l.borrowerNo, note: text(b.note, 300) } }); return { id: r.id };
    });
  }
  cancelRequest(actor: Actor, id: string) {
    return this.db.$transaction(async (tx) => {
      const r0 = await tx.libraryRequest.findUnique({ where: { id }, select: { itemId: true, userId: true } }); if (!r0 || r0.userId !== actor.id) throw new NotFoundException(tr('common:theRequestDoesNotExist')); await this.core.lock(tx, r0.itemId);
      const r = (await tx.libraryRequest.findUnique({ where: { id } }))!; if (!['PENDING', 'READY'].includes(r.status)) throw new ConflictException(tr('common:thisRequestCannotBeCancelled'));
      await tx.libraryRequest.update({ where: { id }, data: { status: 'CANCELLED', decidedAt: new Date() } }); if (r.status === 'READY' && r.copyId) { await this.core.move(tx, r.copyId, 'HOLD_ENDED', null, r.borrowerName); await this.core.offer(tx, r.copyId, r.itemId, null); } return { ok: true };
    });
  }
}
