import { tr, trTerm } from '../i18n/index.js';
import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import type { Prisma } from '../generated/prisma/client.js';
import type { Actor } from '../access-control/access-control.service.js';
import { day, need, numOrNull, text } from '../hr/hr-core.service.js';
import { localToday } from '../teaching/attendance-calc.js';
import { ANY, CATALOG, INVENTORY, LibraryCore, LOANS, type Body, type Tx } from './library-core.service.js';
import { addDays, at, copyNo, isDate, ITEM_KINDS } from './library-rules.js';

const STOCKED = ['AVAILABLE', 'HELD', 'LOANED', 'DAMAGED'];
const monthOf = (d: Date) => d.toISOString().slice(0, 7);

@Injectable()
export class LibraryOps {
  constructor(private readonly core: LibraryCore) {}
  private get db() { return this.core.prisma; }

  /* ---------- الرئيسية ---------- */
  async home(actor: Actor) {
    await this.core.expireHolds(); const today = localToday(); const t = at(today); const first = new Date(Date.UTC(t.getUTCFullYear(), t.getUTCMonth() - 5, 1)); const has = (k: string) => this.core.access.has(actor, [k]); const db = this.db;
    const [loansOk, stockOk, catalogOk] = await Promise.all([has(LOANS), has(INVENTORY), has(CATALOG)]);
    const [titles, digital, copies, active, late, soon, requests, ready, out, back, top, notices, events] = await Promise.all([
      db.libraryItem.count({ where: { isActive: true } }), db.libraryItem.count({ where: { isActive: true, isDigital: true } }), db.libraryCopy.groupBy({ by: ['status'], _count: { _all: true } }),
      db.libraryLoan.count({ where: { status: 'ACTIVE' } }), db.libraryLoan.count({ where: { status: 'ACTIVE', dueOn: { lt: t } } }), db.libraryLoan.count({ where: { status: 'ACTIVE', dueOn: { gte: t, lte: at(addDays(today, 2)) } } }),
      db.libraryRequest.count({ where: { status: 'PENDING' } }), db.libraryRequest.count({ where: { status: 'READY' } }),
      db.libraryLoan.findMany({ where: { loanedOn: { gte: first } }, select: { loanedOn: true } }), db.libraryLoan.findMany({ where: { status: 'RETURNED', closedOn: { gte: first } }, select: { closedOn: true } }), this.top({}, 5),
      db.libraryNotice.findMany({ where: { isActive: true, kind: 'NOTICE', onDate: { lte: t } }, orderBy: [{ onDate: 'desc' }, { createdAt: 'desc' }], take: 5 }), db.libraryNotice.findMany({ where: { isActive: true, kind: 'EVENT', onDate: { gte: t } }, orderBy: [{ onDate: 'asc' }, { atTime: 'asc' }], take: 4 }),
    ]);
    const c = (s: string) => copies.find((x) => x.status === s)?._count._all ?? 0; const months = Array.from({ length: 6 }, (_, i) => monthOf(new Date(Date.UTC(first.getUTCFullYear(), first.getUTCMonth() + i, 1))));
    return {
      titles, digital, copies: STOCKED.reduce((a, s) => a + c(s), 0), active, late, requests, ready, months: months.map((m) => ({ month: m, loans: out.filter((l) => monthOf(l.loanedOn) === m).length, returns: back.filter((l) => l.closedOn && monthOf(l.closedOn) === m).length })), top,
      alerts: { ...(loansOk ? { late, soon, requests, ready } : {}), ...(stockOk ? { missing: c('MISSING'), damaged: c('DAMAGED') } : {}), ...(catalogOk ? { unsorted: await db.libraryItem.count({ where: { isActive: true, categoryId: null } }) } : {}) }, notices: notices.map((n) => this.notice(n)), events: events.map((n) => this.notice(n)),
    };
  }
  private async top(range: { gte?: Date; lte?: Date }, take: number) {
    const rows = await this.db.libraryLoan.groupBy({ by: ['itemId'], where: { loanedOn: range }, _count: { _all: true }, orderBy: [{ _count: { itemId: 'desc' } }, { itemId: 'asc' }], take }); const ids = rows.map((r) => r.itemId);
    const [items, covers] = await Promise.all([this.db.libraryItem.findMany({ where: { id: { in: ids } }, select: { id: true, title: true, author: true } }), this.db.attachment.findMany({ where: { ownerType: 'LIBRARY_COVER', ownerId: { in: ids } }, select: { id: true, ownerId: true } })]);
    return rows.map((r) => { const i = items.find((x) => x.id === r.itemId); return { id: r.itemId, title: i?.title ?? '', author: i?.author ?? null, cover: covers.find((x) => x.ownerId === r.itemId)?.id ?? null, count: r._count._all }; });
  }

  /* ---------- الإعلانات والمواعيد ---------- */
  private notice(n: Prisma.LibraryNoticeGetPayload<object>) { return { id: n.id, kind: n.kind, title: n.title, body: n.body, onDate: day(n.onDate), atTime: n.atTime, place: n.place, audience: n.audience, isActive: n.isActive, by: n.byName }; }
  async notices() { return (await this.db.libraryNotice.findMany({ orderBy: [{ onDate: 'desc' }, { createdAt: 'desc' }], take: 200 })).map((n) => this.notice(n)); }
  async saveNotice(actor: Actor, b: Body, id?: string) {
    const kind = String(b.kind ?? 'NOTICE'); const audience = String(b.audience ?? 'ALL'); if (!['NOTICE', 'EVENT'].includes(kind) || !['ALL', 'STAFF'].includes(audience)) throw new BadRequestException(tr('library:theAnnouncementDetailsAreNotValid'));
    const on = text(b.onDate, 10) ?? localToday(); if (!isDate(on)) throw new BadRequestException(tr('common:theDateIsNotValid2')); const atTime = kind === 'EVENT' ? text(b.atTime, 5) : null; if (atTime && !/^([01]\d|2[0-3]):[0-5]\d$/.test(atTime)) throw new BadRequestException(tr('library:theTimeIsNotValid'));
    if (id && !(await this.db.libraryNotice.count({ where: { id } }))) throw new NotFoundException(tr('library:theAnnouncementDoesNotExist'));
    const data = { kind, audience, title: need(b.title, 'العنوان', 200), body: text(b.body, 2000), onDate: at(on), atTime, place: kind === 'EVENT' ? text(b.place, 150) : null, isActive: b.isActive === undefined ? true : Boolean(b.isActive) };
    return this.db.$transaction(async (tx) => { const r = id ? await tx.libraryNotice.update({ where: { id }, data }) : await tx.libraryNotice.create({ data: { ...data, byName: await this.core.nameOf(tx, actor) } }); await this.core.log(tx, actor, 'LIBRARY_NOTICE_SAVED', r.id, { title: r.title }, 'LibraryNotice'); return this.notice(r); });
  }
  async removeNotice(actor: Actor, id: string) { const n = await this.db.libraryNotice.findUnique({ where: { id } }); if (!n) throw new NotFoundException(tr('library:theAnnouncementDoesNotExist')); await this.db.$transaction(async (tx) => { await tx.libraryNotice.delete({ where: { id } }); await this.core.log(tx, actor, 'LIBRARY_NOTICE_DELETED', id, { title: n.title }, 'LibraryNotice'); }); return { ok: true }; }

  /* ---------- الجرد ---------- */
  private scope(s: { categoryId: string | null; shelf: string | null }): Prisma.LibraryCopyWhereInput { return { status: { not: 'WITHDRAWN' }, ...(s.categoryId ? { item: { category: { OR: [{ id: s.categoryId }, { parentId: s.categoryId }] } } } : {}), ...(s.shelf ? { OR: [{ shelf: s.shelf }, { shelf: null, item: { location: s.shelf } }] } : {}) }; }
  async stocktakes() { return (await this.db.libraryStocktake.findMany({ orderBy: { createdAt: 'desc' }, take: 100, include: { _count: { select: { lines: true } } } })).map((s) => ({ id: s.id, title: s.title, scope: s.scopeLabel, status: s.status, on: day(s.createdAt), closedOn: day(s.closedAt), by: s.byName, counted: s._count.lines, result: s.result })); }
  async startStocktake(actor: Actor, b: Body) {
    const categoryId = text(b.categoryId, 60); const shelf = text(b.shelf, 100); const cat = categoryId ? await this.db.libraryCategory.findUnique({ where: { id: categoryId } }) : null; if (categoryId && !cat) throw new BadRequestException(tr('common:theCategoryDoesNotExist'));
    const scopeLabel = [cat ? `تصنيف ${cat.nameAr}` : '', shelf ? (/^(ال)?رف/.test(shelf) ? shelf : `الرف ${shelf}`) : ''].filter(Boolean).join(' — ') || 'كل المكتبة'; if (!(await this.db.libraryCopy.count({ where: this.scope({ categoryId, shelf }) }))) throw new BadRequestException(tr('library:thereAreNoCopiesInThisRange'));
    return this.db.$transaction(async (tx) => { const s = await tx.libraryStocktake.create({ data: { title: text(b.title, 150) ?? `جرد ${localToday()}`, categoryId, shelf, scopeLabel, byName: await this.core.nameOf(tx, actor) } }); await this.core.log(tx, actor, 'LIBRARY_STOCKTAKE_STARTED', s.id, { title: s.title, النطاق: scopeLabel }, 'LibraryStocktake'); return { id: s.id }; });
  }
  private async compare(tx: Tx, id: string) {
    const s = await tx.libraryStocktake.findUnique({ where: { id }, include: { lines: { orderBy: { createdAt: 'desc' }, include: { copy: { include: { item: { select: { title: true, location: true } } } } } } } }); if (!s) throw new NotFoundException(tr('library:theInventoryDoesNotExist'));
    const expected = await tx.libraryCopy.findMany({ where: this.scope(s), include: { item: { select: { title: true, location: true } }, loans: { where: { status: 'ACTIVE' }, select: { borrowerName: true } } }, orderBy: { no: 'asc' } }); const seen = new Set(s.lines.map((l) => l.copyId)); const inside = new Set(expected.map((c) => c.id));
    const lines = s.lines.map((l) => { const home = l.copy.shelf ?? l.copy.item.location; return { copyId: l.copyId, no: copyNo(l.copy.no), title: l.copy.item.title, damaged: l.damaged, shelf: l.shelf, home, misplaced: Boolean(l.shelf && home !== l.shelf) || !inside.has(l.copyId), by: l.byName }; });
    const left = expected.filter((c) => !seen.has(c.id)); const onLoan = left.filter((c) => c.status === 'LOANED'); const missing = left.filter((c) => c.status !== 'LOANED');
    return { s, lines, onLoan, missing, summary: { expected: expected.length, seen: lines.length, onLoan: onLoan.length, missing: missing.length, damaged: lines.filter((l) => l.damaged).length, misplaced: lines.filter((l) => l.misplaced).length } };
  }
  async stocktake(id: string) {
    const r = await this.compare(this.db, id); const base = { id, title: r.s.title, scope: r.s.scopeLabel, shelf: r.s.shelf, status: r.s.status, on: day(r.s.createdAt), closedOn: day(r.s.closedAt), by: r.s.byName, lines: r.lines };
    if (r.s.status === 'CLOSED') { const saved = r.s.result as { summary: object; missing: unknown[] }; return { ...base, summary: saved.summary, missing: saved.missing }; }
    return { ...base, summary: r.summary, missing: r.missing.map((c) => ({ no: copyNo(c.no), title: c.item.title, shelf: c.shelf ?? c.item.location, status: c.status })) };
  }
  async count(actor: Actor, id: string, b: Body) {
    const code = need(b.copy, 'رقم النسخة', 60); const shelf = text(b.shelf, 100);
    return this.db.$transaction(async (tx) => {
      const s = await tx.libraryStocktake.findUnique({ where: { id } }); if (!s) throw new NotFoundException(tr('library:theInventoryDoesNotExist')); if (s.status !== 'OPEN') throw new ConflictException(tr('library:theInventoryIsClosed'));
      const c = await tx.libraryCopy.findFirst({ where: { OR: [{ barcode: code }, ...(/^\d{1,9}$/.test(code) ? [{ no: Number(code) }] : [])] }, include: { item: { select: { title: true } }, loans: { where: { status: 'ACTIVE' }, select: { borrowerName: true } } } }); if (!c) throw new NotFoundException(tr('library:thereIsNoCopyWithNumberCode', { code }));
      const data = { damaged: Boolean(b.damaged), shelf: shelf ?? s.shelf, byName: await this.core.nameOf(tx, actor) }; const again = (await tx.libraryStocktakeLine.count({ where: { stocktakeId: id, copyId: c.id } })) > 0;
      await tx.libraryStocktakeLine.upsert({ where: { stocktakeId_copyId: { stocktakeId: id, copyId: c.id } }, create: { stocktakeId: id, copyId: c.id, ...data }, update: data });
      return { no: copyNo(c.no), title: c.item.title, again, warn: c.status === 'LOANED' ? tr('library:copyRecordedAsLoaned', { name: c.loans[0]?.borrowerName ?? tr('library:aMember') }) : c.status === 'WITHDRAWN' ? tr('library:copyRecordedAsWithdrawn') : null };
    });
  }
  async uncount(id: string, copyId: string) { const r = await this.db.libraryStocktakeLine.deleteMany({ where: { stocktakeId: id, copyId, stocktake: { status: 'OPEN' } } }); if (!r.count) throw new ConflictException(tr('library:deletionIsNotPossible')); return { ok: true }; }
  // الإغلاق: ما لم يُعثر عليه يُسجَّل مفقوداً (إن طُلب)، والتالف تالفاً، والمفقود الذي ظهر متاحاً.
  async closeStocktake(actor: Actor, id: string, b: Body) {
    return this.db.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT "id" FROM "LibraryStocktake" WHERE "id" = ${id} FOR UPDATE`; const r = await this.compare(tx, id); if (r.s.status !== 'OPEN') throw new ConflictException(tr('library:theInventoryIsClosed')); if (!r.lines.length) throw new BadRequestException(tr('library:noCopyHasBeenCountedYet'));
      const by = await this.core.nameOf(tx, actor); const today = at(localToday()); const note = r.s.title;
      const lost = b.markMissing ? r.missing.filter((c) => ['AVAILABLE', 'DAMAGED'].includes(c.status)) : [];
      if (lost.length) { await tx.libraryCopy.updateMany({ where: { id: { in: lost.map((c) => c.id) }, status: { in: ['AVAILABLE', 'DAMAGED'] } }, data: { status: 'MISSING' } }); await tx.libraryCopyMove.createMany({ data: lost.map((c) => ({ copyId: c.id, kind: 'MISSING', note, byName: by })) }); }
      const ids = r.lines.map((l) => l.copyId); await tx.libraryCopy.updateMany({ where: { id: { in: ids } }, data: { seenOn: today } }); await tx.libraryCopyMove.createMany({ data: ids.map((copyId) => ({ copyId, kind: 'COUNTED', note, byName: by })) });
      for (const l of r.s.lines) {
        if (l.damaged && ['AVAILABLE', 'MISSING'].includes(l.copy.status)) { await tx.libraryCopy.update({ where: { id: l.copyId }, data: { status: 'DAMAGED' } }); await this.core.move(tx, l.copyId, 'DAMAGED', by, note); }
        else if (!l.damaged && l.copy.status === 'MISSING') { await this.core.lock(tx, l.copy.itemId); await this.core.move(tx, l.copyId, 'FOUND', by, note); await this.core.offer(tx, l.copyId, l.copy.itemId, by); }
      }
      const result = { summary: { ...r.summary, marked: lost.length }, missing: r.missing.map((c) => ({ no: copyNo(c.no), title: c.item.title, shelf: c.shelf ?? c.item.location, status: lost.includes(c) ? 'MISSING' : c.status })) };
      await tx.libraryStocktake.update({ where: { id }, data: { status: 'CLOSED', closedAt: new Date(), result } }); await this.core.log(tx, actor, 'LIBRARY_STOCKTAKE_CLOSED', id, { title: r.s.title, 'المتوقع': r.summary.expected, 'المجرود': r.summary.seen, 'غير الموجود': r.summary.missing }, 'LibraryStocktake'); return result.summary;
    }, { timeout: 60_000 });
  }

  /* ---------- التقارير ---------- */
  async report(q: { from?: string; to?: string }) {
    const today = localToday(); const to = q.to && isDate(q.to) ? q.to : today; const from = q.from && isDate(q.from) ? q.from : addDays(to, -180); if (from > to) throw new BadRequestException(tr('common:thePeriodStartsAfterItEnds')); const range = { gte: at(from), lte: at(to) }; const db = this.db;
    const [items, copies, out, closed, open, late, reqs, top, used] = await Promise.all([
      db.libraryItem.findMany({ where: { isActive: true }, select: { id: true, title: true, author: true, kind: true, isDigital: true, createdAt: true, category: { select: { nameAr: true, parent: { select: { nameAr: true } } } } } }), db.libraryCopy.groupBy({ by: ['status'], _count: { _all: true } }),
      db.libraryLoan.findMany({ where: { loanedOn: range }, select: { itemId: true, borrowerType: true, loanedOn: true, borrowerName: true, borrowerNo: true, studentId: true, userId: true } }), db.libraryLoan.findMany({ where: { closedOn: range }, select: { status: true, closedOn: true, dueOn: true } }), db.libraryLoan.count({ where: { status: 'ACTIVE' } }), db.libraryLoan.count({ where: { status: 'ACTIVE', dueOn: { lt: at(today) } } }),
      db.libraryRequest.groupBy({ by: ['kind', 'status'], where: { createdAt: { gte: range.gte, lt: at(addDays(to, 1)) } }, _count: { _all: true } }), this.top(range, 20), db.libraryLoan.groupBy({ by: ['itemId'], _count: { _all: true }, _max: { loanedOn: true } }),
    ]);
    const tally = <T,>(rows: T[], key: (r: T) => string) => { const m = new Map<string, number>(); for (const r of rows) m.set(key(r), (m.get(key(r)) ?? 0) + 1); return [...m].map(([label, value]) => ({ label, value })).sort((a, b) => b.value - a.value); };
    const ever = new Map(used.map((u) => [u.itemId, u])); const inPeriod = new Map<string, number>(); for (const l of out) inPeriod.set(l.itemId, (inPeriod.get(l.itemId) ?? 0) + 1); const readers = new Map<string, { name: string; no: string | null; count: number }>(); for (const l of out) { const k = l.studentId ?? l.userId ?? l.borrowerName; const r = readers.get(k) ?? { name: l.borrowerName, no: l.borrowerNo, count: 0 }; r.count += 1; readers.set(k, r); }
    const months: string[] = []; for (const d = new Date(`${from.slice(0, 7)}-01T00:00:00Z`); d <= at(to) && months.length < 60; d.setUTCMonth(d.getUTCMonth() + 1)) months.push(monthOf(d)); const returned = closed.filter((c) => c.status === 'RETURNED');
    return {
      from, to, totals: { titles: items.length, digital: items.filter((i) => i.isDigital).length, copies: copies.filter((c) => STOCKED.includes(c.status)).reduce((a, c) => a + c._count._all, 0), missing: copies.find((c) => c.status === 'MISSING')?._count._all ?? 0, damaged: copies.find((c) => c.status === 'DAMAGED')?._count._all ?? 0, added: items.filter((i) => i.createdAt >= range.gte && i.createdAt < at(addDays(to, 1))).length, loans: out.length, returns: returned.length, returnedLate: returned.filter((c) => c.closedOn! > c.dueOn).length, lost: closed.filter((c) => c.status === 'LOST').length, open, late },
      byKind: tally(items, (i) => ITEM_KINDS[i.kind] ?? 'أخرى'), byCategory: tally(items, (i) => i.category?.parent?.nameAr ?? i.category?.nameAr ?? 'بلا تصنيف'), byBorrower: tally(out, (l) => l.borrowerType),
      months: months.map((m) => ({ month: m, loans: out.filter((l) => monthOf(l.loanedOn) === m).length, returns: returned.filter((l) => monthOf(l.closedOn!) === m).length })), top, readers: [...readers.values()].sort((a, b) => b.count - a.count).slice(0, 20),
      // الأقل استخداماً: مواد ورقية موجودة قبل نهاية الفترة، الأقل إعارة خلالها أولاً.
      least: items.filter((i) => !i.isDigital && i.createdAt < at(addDays(to, 1))).map((i) => ({ title: i.title, author: i.author, count: inPeriod.get(i.id) ?? 0, last: day(ever.get(i.id)?._max.loanedOn) })).sort((a, b) => a.count - b.count || (a.last ?? '').localeCompare(b.last ?? '') || a.title.localeCompare(b.title, 'ar')).slice(0, 50),
      requests: reqs.map((r) => ({ kind: r.kind, status: r.status, count: r._count._all })),
    };
  }

  /* ---------- الإعدادات ---------- */
  async policy() { const { id: _id, finePerDay, ...p } = await this.core.policy(); void _id; return { ...p, finePerDay: Number(finePerDay) }; }
  async savePolicy(actor: Actor, b: Body) {
    const int = (k: string, l: string, min: number, max: number) => { const n = numOrNull(b[k], l, min, max); if (n === null || !Number.isInteger(n)) throw new BadRequestException(tr('library:lAWholeNumberIsRequired', { l: trTerm(l) })); return n; };
    const data = { studentDays: int('studentDays', 'مدة إعارة الطالب', 1, 365), facultyDays: int('facultyDays', 'مدة إعارة عضو الهيئة التدريسية', 1, 365), staffDays: int('staffDays', 'مدة إعارة الموظف', 1, 365), maxLoans: int('maxLoans', 'أقصى عدد كتب للطالب', 1, 50), facultyMax: int('facultyMax', 'أقصى عدد كتب لعضو الهيئة التدريسية', 1, 50), staffMax: int('staffMax', 'أقصى عدد كتب للموظف', 1, 50), maxRenewals: int('maxRenewals', 'مرات التمديد', 0, 20), selfRenew: Boolean(b.selfRenew), holdDays: int('holdDays', 'مدة حفظ الحجز', 1, 60), finesOn: Boolean(b.finesOn), finePerDay: b.finesOn ? numOrNull(b.finePerDay, 'غرامة يوم التأخير', 0, 1e7) ?? 0 : Number((await this.core.policy()).finePerDay), blockFines: Boolean(b.blockFines) };
    await this.db.$transaction(async (tx) => { await tx.libraryPolicy.upsert({ where: { id: 1 }, create: { id: 1, ...data }, update: data }); await this.core.log(tx, actor, 'LIBRARY_POLICY_UPDATED', 'policy', { name: 'سياسة الإعارة' }, 'LibraryPolicy'); }); return this.policy();
  }
  // موظفو المكتبة وصلاحياتهم الفعلية (للاطلاع؛ المنح من «الأدوار والصلاحيات»).
  async staff() {
    const now = new Date(); const inKeys = { key: { in: ANY } };
    const users = await this.db.user.findMany({ where: { status: 'ACTIVE', OR: [{ roleAssignments: { some: { isActive: true, OR: [{ endsAt: null }, { endsAt: { gt: now } }], jobRole: { isActive: true, permissions: { some: { permission: inKeys } } } } } }, { permissionOverrides: { some: { isActive: true, effect: 'GRANT', permission: inKeys } } }] }, select: { id: true, displayName: true, username: true, roleAssignments: { where: { isActive: true, jobRole: { permissions: { some: { permission: inKeys } } } }, select: { jobRole: { select: { nameAr: true } } } } }, orderBy: { displayName: 'asc' }, take: 60 });
    const out = []; for (const u of users) { const p = await this.core.access.effective(u.id); const keys = p.items.filter((e) => !e.denied && ANY.includes(e.key)).map((e) => e.key); if (keys.length) out.push({ id: u.id, name: u.displayName ?? u.username ?? '—', roles: [...new Set(u.roleAssignments.map((r) => r.jobRole.nameAr))], keys }); }
    return out;
  }
}
