import { BadRequestException, ConflictException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import type { Prisma } from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { AccessControlService, type Actor } from '../access-control/access-control.service.js';
import { day, need, numOrNull, text } from '../hr/hr-core.service.js';
import { notifyUsers } from '../notifications/notify.js';
import { localToday } from '../teaching/attendance-calc.js';

type Body = Record<string, unknown>; type Tx = Prisma.TransactionClient;
export const ITEM_KINDS = ['BOOK', 'REFERENCE', 'PERIODICAL', 'THESIS', 'OTHER'];
const TAKE = 50;
const at = (d: string) => new Date(`${d}T00:00:00Z`);
export const addDays = (d: string, n: number) => { const x = at(d); x.setUTCDate(x.getUTCDate() + n); return x.toISOString().slice(0, 10); };
const fullName = (s: { fullName: string | null; firstName: string; middleName: string | null; familyName: string }) => s.fullName?.trim() || [s.firstName, s.middleName, s.familyName].filter(Boolean).join(' ');
const LOAN = { item: { select: { title: true, callNumber: true } } } as const;

@Injectable()
export class LibraryService {
  constructor(private readonly prisma: PrismaService, private readonly access: AccessControlService) {}

  private async log(tx: Tx, actor: Actor, action: string, id: string, details: object) { await tx.auditLog.create({ data: { action, entity: 'LibraryItem', entityId: id, userId: actor.id, details: JSON.stringify(details) } }); }
  policy() { return this.prisma.libraryPolicy.upsert({ where: { id: 1 }, create: { id: 1 }, update: {} }); }
  async savePolicy(b: Body) {
    const int = (k: string, l: string, min: number, max: number) => { const n = numOrNull(b[k], l, min, max); if (n === null || !Number.isInteger(n)) throw new BadRequestException(`${l}: رقم صحيح مطلوب.`); return n; };
    const data = { studentDays: int('studentDays', 'مدة إعارة الطالب', 1, 365), staffDays: int('staffDays', 'مدة إعارة الموظف', 1, 365), maxLoans: int('maxLoans', 'أقصى عدد كتب', 1, 50), maxRenewals: int('maxRenewals', 'مرات التمديد', 0, 20) };
    return this.prisma.libraryPolicy.upsert({ where: { id: 1 }, create: { id: 1, ...data }, update: data });
  }

  // الفهرس: للجميع المفعَّل منه، ولأمين المكتبة كله.
  async items(actor: Actor, q: { search?: string; category?: string; digital?: string; page?: string }, manage = false) {
    const s = q.search?.trim(); const page = Math.max(1, Number(q.page) || 1);
    const where: Prisma.LibraryItemWhereInput = {
      ...(manage ? {} : { isActive: true }), ...(q.category ? { category: q.category } : {}), ...(q.digital ? { isDigital: q.digital === '1' } : {}),
      ...(s ? { OR: (['title', 'author', 'isbn', 'callNumber', 'category', 'publisher'] as const).map((k) => ({ [k]: { contains: s, mode: 'insensitive' as const } })) } : {}),
    };
    const [total, rows, cats] = await Promise.all([
      this.prisma.libraryItem.count({ where }),
      this.prisma.libraryItem.findMany({ where, orderBy: { title: 'asc' }, skip: (page - 1) * TAKE, take: TAKE, include: { _count: { select: { loans: { where: { status: 'ACTIVE' } } } } } }),
      this.prisma.libraryItem.findMany({ where: { category: { not: null } }, distinct: ['category'], select: { category: true }, orderBy: { category: 'asc' } }),
    ]);
    const files = await this.prisma.attachment.findMany({ where: { ownerType: 'LIBRARY_ITEM', ownerId: { in: rows.map((r) => r.id) } }, select: { id: true, ownerId: true, fileName: true, sizeBytes: true, uploadedByName: true, createdAt: true } });
    return { page, pages: Math.max(1, Math.ceil(total / TAKE)), total, categories: cats.map((c) => c.category!), rows: rows.map(({ _count, ...r }) => ({ ...r, onLoan: _count.loans, available: Math.max(0, r.copies - _count.loans), files: files.filter((f) => f.ownerId === r.id) })) };
  }

  async saveItem(actor: Actor, b: Body, id?: string) {
    const url = text(b.url, 500); if (url && !/^https?:\/\/[^\s]+$/i.test(url)) throw new BadRequestException('الرابط يجب أن يبدأ بـ http أو https.');
    const kind = String(b.kind ?? 'BOOK'); if (!ITEM_KINDS.includes(kind)) throw new BadRequestException('نوع المادة غير صالح.');
    const isDigital = Boolean(b.isDigital); const copies = isDigital ? 0 : numOrNull(b.copies, 'عدد النسخ', 0, 10000) ?? 1; if (!Number.isInteger(copies)) throw new BadRequestException('عدد النسخ رقم صحيح.');
    const year = numOrNull(b.year, 'سنة النشر', 1000, 2200);
    const data = { kind, title: need(b.title, 'العنوان', 300), author: text(b.author), publisher: text(b.publisher), year: year === null ? null : Math.trunc(year), isbn: text(b.isbn, 40), category: text(b.category, 100), callNumber: text(b.callNumber, 60), location: text(b.location, 100), url, summary: text(b.summary, 2000), copies, isDigital, isActive: b.isActive === undefined ? true : Boolean(b.isActive) };
    return this.prisma.$transaction(async (tx) => {
      if (id) {
        await this.lock(tx, id); const out = await tx.libraryLoan.count({ where: { itemId: id, status: 'ACTIVE' } });
        if (copies < out) throw new BadRequestException(`${out} نسخة معارة الآن، فلا يقلّ العدد عنها.`);
      }
      const r = id ? await tx.libraryItem.update({ where: { id }, data }) : await tx.libraryItem.create({ data });
      await this.log(tx, actor, id ? 'LIBRARY_ITEM_UPDATED' : 'LIBRARY_ITEM_CREATED', r.id, { title: r.title, copies: r.copies }); return r;
    });
  }

  private async lock(tx: Tx, id: string) { await tx.$queryRaw`SELECT "id" FROM "LibraryItem" WHERE "id" = ${id} FOR UPDATE`; const i = await tx.libraryItem.findUnique({ where: { id } }); if (!i) throw new NotFoundException('المادة غير موجودة.'); return i; }

  async borrowers(q?: string) {
    const s = q?.trim() ?? ''; if (s.length < 2) return [];
    const has = { contains: s, mode: 'insensitive' as const }; const parts = s.split(/\s+/).map((p) => ({ OR: [{ fullName: { contains: p } }, { firstName: { contains: p } }, { familyName: { contains: p } }] }));
    const [st, us] = await Promise.all([
      this.prisma.student.findMany({ where: { OR: [{ universityId: { contains: s } }, { AND: parts }] }, select: { id: true, universityId: true, fullName: true, firstName: true, middleName: true, familyName: true }, take: 15 }),
      this.prisma.user.findMany({ where: { status: 'ACTIVE', student: null, OR: [{ displayName: has }, { username: has }] }, select: { id: true, displayName: true, username: true }, take: 10 }),
    ]);
    return [...st.map((x) => ({ id: `s:${x.id}`, name: fullName(x), hint: `طالب — ${x.universityId}` })), ...us.map((x) => ({ id: `u:${x.id}`, name: x.displayName ?? x.username ?? '', hint: 'موظف' }))];
  }

  private async person(tx: Tx, ref: string) {
    const [k, id] = [ref.slice(0, 2), ref.slice(2)];
    if (k === 's:') { const s = await tx.student.findUnique({ where: { id } }); if (!s) throw new NotFoundException('الطالب غير موجود.'); return { studentId: s.id, userId: s.userId, borrowerName: fullName(s), borrowerNo: s.universityId, staff: false }; }
    if (k !== 'u:') throw new BadRequestException('اختر المستعير.');
    const u = await tx.user.findUnique({ where: { id }, include: { student: true } }); if (!u) throw new NotFoundException('المستعير غير موجود.');
    if (u.student) return { studentId: u.student.id, userId: u.id, borrowerName: fullName(u.student), borrowerNo: u.student.universityId, staff: false };
    return { studentId: null, userId: u.id, borrowerName: u.displayName ?? u.username ?? 'موظف', borrowerNo: null, staff: true };
  }
  private async byName(tx: Tx, a: Actor) { const u = await tx.user.findUnique({ where: { id: a.id }, select: { displayName: true, username: true } }); return u?.displayName ?? u?.username ?? null; }

  private async lend(tx: Tx, actor: Actor, itemId: string, ref: string, dueOn: string | null, note: string | null) {
    const item = await this.lock(tx, itemId); if (item.isDigital) throw new BadRequestException('المادة الرقمية تُفتح مباشرة ولا تُعار.'); if (!item.isActive) throw new BadRequestException('المادة موقوفة.');
    if ((await tx.libraryLoan.count({ where: { itemId, status: 'ACTIVE' } })) >= item.copies) throw new ConflictException('كل النسخ معارة حالياً.');
    const { staff, ...p } = await this.person(tx, ref); const mine = p.studentId ? { studentId: p.studentId } : { userId: p.userId };
    // نقفل المستعير كي لا يتجاوز الحد بإعارتين متزامنتين.
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${p.studentId ?? p.userId ?? ''}))`;
    const open = await tx.libraryLoan.findMany({ where: { ...mine, status: 'ACTIVE' } }); const pol = await tx.libraryPolicy.upsert({ where: { id: 1 }, create: { id: 1 }, update: {} }); const today = localToday();
    if (open.some((l) => l.itemId === itemId)) throw new ConflictException('المستعير يحمل نسخة من هذا الكتاب.');
    if (open.some((l) => l.dueOn < at(today))) throw new ConflictException('لدى المستعير كتاب متأخر. يُعيده أولاً.');
    if (open.length >= pol.maxLoans) throw new ConflictException(`بلغ المستعير الحد الأقصى (${pol.maxLoans}).`);
    const due = dueOn ?? addDays(today, staff ? pol.staffDays : pol.studentDays); if (!/^\d{4}-\d{2}-\d{2}$/.test(due) || Number.isNaN(at(due).getTime()) || due < today) throw new BadRequestException('تاريخ الإعادة غير صالح.');
    const loan = await tx.libraryLoan.create({ data: { itemId, ...p, loanedOn: at(today), dueOn: at(due), note, issuedByName: await this.byName(tx, actor) } });
    await tx.libraryRequest.updateMany({ where: { itemId, status: 'PENDING', ...(p.studentId ? { studentId: p.studentId } : { userId: p.userId! }) }, data: { status: 'DONE', decidedAt: new Date() } });
    await notifyUsers(tx, [p.userId], { kind: 'LIBRARY', title: 'إعارة كتاب', body: `أُعير لك «${item.title}» حتى ${due}.`, link: '/my-library' });
    await this.log(tx, actor, 'LIBRARY_LOANED', itemId, { title: item.title, borrower: p.borrowerName, due }); return loan;
  }
  loan(actor: Actor, b: Body) { return this.prisma.$transaction((tx) => this.lend(tx, actor, need(b.itemId, 'الكتاب'), need(b.borrower, 'المستعير'), text(b.dueOn, 10), text(b.note, 500))); }

  private shape(l: Prisma.LibraryLoanGetPayload<{ include: typeof LOAN }>) { return { id: l.id, itemId: l.itemId, title: l.item.title, callNumber: l.item.callNumber, borrower: l.borrowerName, borrowerNo: l.borrowerNo, loanedOn: day(l.loanedOn), dueOn: day(l.dueOn), closedOn: day(l.closedOn), status: l.status, late: l.status === 'ACTIVE' && l.dueOn < at(localToday()), renewals: l.renewals, note: l.note, remindedOn: day(l.remindedAt) }; }
  async loans(q: { state?: string; search?: string; page?: string }) {
    const s = q.search?.trim(); const page = Math.max(1, Number(q.page) || 1);
    const where: Prisma.LibraryLoanWhereInput = { ...(q.state === 'LATE' ? { status: 'ACTIVE', dueOn: { lt: at(localToday()) } } : q.state ? { status: q.state } : {}), ...(s ? { OR: [{ borrowerName: { contains: s } }, { borrowerNo: { contains: s } }, { item: { title: { contains: s, mode: 'insensitive' } } }] } : {}) };
    const [total, rows] = await Promise.all([this.prisma.libraryLoan.count({ where }), this.prisma.libraryLoan.findMany({ where, include: LOAN, orderBy: [{ status: 'asc' }, { dueOn: 'asc' }], skip: (page - 1) * TAKE, take: TAKE })]);
    return { page, pages: Math.max(1, Math.ceil(total / TAKE)), total, rows: rows.map((r) => this.shape(r)) };
  }

  private async renewIn(tx: Tx, id: string, own?: Actor) {
    await tx.$queryRaw`SELECT "id" FROM "LibraryLoan" WHERE "id" = ${id} FOR UPDATE`;
    const l = await tx.libraryLoan.findUnique({ where: { id }, include: LOAN }); if (!l || (own && l.userId !== own.id)) throw new NotFoundException('الإعارة غير موجودة.');
    if (l.status !== 'ACTIVE') throw new ConflictException('الإعارة مغلقة.');
    const pol = await tx.libraryPolicy.upsert({ where: { id: 1 }, create: { id: 1 }, update: {} }); const today = localToday();
    if (l.renewals >= pol.maxRenewals) throw new ConflictException('استُنفدت مرات التمديد.');
    if (own && l.dueOn < at(today)) throw new ConflictException('الكتاب متأخر. راجع المكتبة.');
    if (own && (await tx.libraryRequest.count({ where: { itemId: l.itemId, status: 'PENDING', userId: { not: own.id } } }))) throw new ConflictException('الكتاب مطلوب من قارئ آخر، فلا يُمدَّد من حسابك.');
    const from = day(l.dueOn)! > today ? day(l.dueOn)! : today;
    return this.shape(await tx.libraryLoan.update({ where: { id }, data: { renewals: { increment: 1 }, remindedAt: null, dueOn: at(addDays(from, l.studentId ? pol.studentDays : pol.staffDays)) }, include: LOAN }));
  }
  renew(id: string, own?: Actor) { return this.prisma.$transaction((tx) => this.renewIn(tx, id, own)); }

  // إرجاع أو فقدان (الفقدان ينقص عدد النسخ).
  close(actor: Actor, id: string, b: Body) {
    const lost = Boolean(b.lost);
    return this.prisma.$transaction(async (tx) => {
      const r = await tx.libraryLoan.updateMany({ where: { id, status: 'ACTIVE' }, data: { status: lost ? 'LOST' : 'RETURNED', closedOn: at(localToday()), ...(text(b.note, 500) ? { note: text(b.note, 500) } : {}) } });
      const l = await tx.libraryLoan.findUnique({ where: { id }, include: LOAN }); if (!l) throw new NotFoundException('الإعارة غير موجودة.'); if (!r.count) throw new ConflictException('الإعارة مغلقة.');
      if (lost) await tx.libraryItem.update({ where: { id: l.itemId }, data: { copies: { decrement: 1 } } });
      else { const next = await tx.libraryRequest.findMany({ where: { itemId: l.itemId, status: 'PENDING' }, orderBy: { createdAt: 'asc' }, take: 1 }); await notifyUsers(tx, next.map((n) => n.userId), { kind: 'LIBRARY', title: 'كتابك المطلوب متاح', body: `رجعت نسخة من «${l.item.title}». راجع المكتبة لاستلامها.`, link: '/my-library' }); }
      await this.log(tx, actor, lost ? 'LIBRARY_LOST' : 'LIBRARY_RETURNED', l.itemId, { title: l.item.title, borrower: l.borrowerName }); return this.shape(l);
    });
  }

  // تذكير المتأخرين ومن بقي لهم يومان، مرة واحدة باليوم لكل إعارة.
  async remind() {
    const today = localToday(); const rows = await this.prisma.libraryLoan.findMany({ where: { status: 'ACTIVE', userId: { not: null }, dueOn: { lte: at(addDays(today, 2)) }, OR: [{ remindedAt: null }, { remindedAt: { lt: at(today) } }] }, include: LOAN });
    for (const l of rows) await this.prisma.$transaction(async (tx) => { await notifyUsers(tx, [l.userId], { kind: 'LIBRARY', title: l.dueOn < at(today) ? 'كتاب متأخر عن موعد الإعادة' : 'اقترب موعد إعادة كتاب', body: `«${l.item.title}» موعد إعادته ${day(l.dueOn)}.`, link: '/my-library' }); await tx.libraryLoan.update({ where: { id: l.id }, data: { remindedAt: new Date() } }); });
    return { sent: rows.length };
  }

  requests() { return this.prisma.libraryRequest.findMany({ where: { status: 'PENDING' }, include: { item: { select: { title: true, copies: true, callNumber: true, location: true, _count: { select: { loans: { where: { status: 'ACTIVE' } } } } } } }, orderBy: { createdAt: 'asc' }, take: 200 }).then((rows) => rows.map((r) => ({ id: r.id, title: r.item.title, callNumber: r.item.callNumber, location: r.item.location, borrower: r.borrowerName, borrowerNo: r.borrowerNo, on: day(r.createdAt), available: Math.max(0, r.item.copies - r.item._count.loans) }))); }
  decide(actor: Actor, id: string, b: Body) {
    return this.prisma.$transaction(async (tx) => {
      const r = await tx.libraryRequest.findUnique({ where: { id }, include: { item: true } }); if (!r) throw new NotFoundException('الطلب غير موجود.'); if (r.status !== 'PENDING') throw new ConflictException('عولج هذا الطلب سابقاً.');
      if (b.accept) return this.lend(tx, actor, r.itemId, r.studentId ? `s:${r.studentId}` : `u:${r.userId}`, null, null);
      const reply = need(b.reply, 'سبب الرفض', 300);
      await tx.libraryRequest.update({ where: { id }, data: { status: 'REJECTED', reply, decidedAt: new Date() } });
      await notifyUsers(tx, [r.userId], { kind: 'LIBRARY', title: 'رُفض طلب الاستعارة', body: `«${r.item.title}»: ${reply}`, link: '/my-library' }); return { ok: true };
    });
  }

  /* ---------- حساب القارئ ---------- */
  async mine(actor: Actor) {
    const [loans, requests, policy] = await Promise.all([
      this.prisma.libraryLoan.findMany({ where: { OR: [{ userId: actor.id }, { studentId: (await this.prisma.student.findFirst({ where: { userId: actor.id }, select: { id: true } }))?.id ?? '-' }] }, include: LOAN, orderBy: [{ status: 'asc' }, { loanedOn: 'desc' }], take: 50 }),
      this.prisma.libraryRequest.findMany({ where: { userId: actor.id }, include: LOAN, orderBy: { createdAt: 'desc' }, take: 20 }), this.policy()]);
    return { policy, loans: loans.map((l) => this.shape(l)), requests: requests.map((r) => ({ id: r.id, itemId: r.itemId, title: r.item.title, status: r.status, reply: r.reply, on: day(r.createdAt) })) };
  }
  request(actor: Actor, itemId: string) {
    return this.prisma.$transaction(async (tx) => {
      const item = await this.lock(tx, itemId); if (item.isDigital || !item.isActive) throw new BadRequestException('هذه المادة لا تُعار.');
      if (await tx.libraryRequest.count({ where: { itemId, userId: actor.id, status: 'PENDING' } })) throw new ConflictException('طلبك لهذا الكتاب قيد المعالجة.');
      if (await tx.libraryLoan.count({ where: { itemId, userId: actor.id, status: 'ACTIVE' } })) throw new ConflictException('الكتاب معار لك حالياً.');
      const { staff: _s, userId: _u, ...p } = await this.person(tx, `u:${actor.id}`); void _s; void _u;
      if ((await tx.libraryRequest.count({ where: { userId: actor.id, status: 'PENDING' } })) >= 5) throw new ConflictException('لديك 5 طلبات قيد المعالجة.');
      return tx.libraryRequest.create({ data: { itemId, userId: actor.id, ...p } });
    });
  }
  async cancelRequest(actor: Actor, id: string) { const r = await this.prisma.libraryRequest.updateMany({ where: { id, userId: actor.id, status: 'PENDING' }, data: { status: 'CANCELLED', decidedAt: new Date() } }); if (!r.count) throw new ConflictException('لا يمكن إلغاء هذا الطلب.'); return { ok: true }; }

  // ملف مادة رقمية: لكل مستخدم مسجَّل إن كانت المادة مفعّلة، ولأمين المكتبة دائماً.
  async canRead(actor: Actor, itemId: string) { const i = await this.prisma.libraryItem.findUnique({ where: { id: itemId }, select: { isActive: true } }); if (!i) throw new NotFoundException('المادة غير موجودة.'); if (!i.isActive && !(await this.access.has(actor, ['library.catalog.manage']))) throw new ForbiddenException('المادة موقوفة.'); }

  async stats() {
    const today = at(localToday());
    const [titles, copies, digital, active, late, requests, top] = await Promise.all([this.prisma.libraryItem.count({ where: { isActive: true } }), this.prisma.libraryItem.aggregate({ _sum: { copies: true }, where: { isActive: true } }), this.prisma.libraryItem.count({ where: { isActive: true, isDigital: true } }), this.prisma.libraryLoan.count({ where: { status: 'ACTIVE' } }), this.prisma.libraryLoan.count({ where: { status: 'ACTIVE', dueOn: { lt: today } } }), this.prisma.libraryRequest.count({ where: { status: 'PENDING' } }), this.prisma.libraryLoan.groupBy({ by: ['itemId'], _count: { _all: true }, orderBy: { _count: { itemId: 'desc' } }, take: 10 })]);
    const names = new Map((await this.prisma.libraryItem.findMany({ where: { id: { in: top.map((t) => t.itemId) } }, select: { id: true, title: true } })).map((i) => [i.id, i.title]));
    return { titles, copies: copies._sum.copies ?? 0, digital, active, late, requests, top: top.map((t) => ({ title: names.get(t.itemId) ?? '', count: t._count._all })) };
  }
}
