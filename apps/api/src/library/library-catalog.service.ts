import { tr } from '../i18n/index.js';
import { BadRequestException, ConflictException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import type { Prisma } from '../generated/prisma/client.js';
import type { Actor } from '../access-control/access-control.service.js';
import { day, need, numOrNull, text } from '../hr/hr-core.service.js';
import { localToday } from '../teaching/attendance-calc.js';
import { ANY, LibraryCore, pageOf, pagesOf, TAKE, type Body, type Tx } from './library-core.service.js';
import { at, copyNo, ITEM_KINDS, joinTerms, replaceTerm, splitTerms, TERM_KINDS, termsOf, type TermKind } from './library-rules.js';

export type ItemQuery = Partial<Record<'search' | 'title' | 'author' | 'publisher' | 'keyword' | 'isbn' | 'shelf' | 'kind' | 'category' | 'digital' | 'yearFrom' | 'yearTo' | 'available' | 'status' | 'sort' | 'page', string>>;
const like = (v: string) => ({ contains: v.trim(), mode: 'insensitive' as const });
const COUNTED = { category: { select: { id: true, nameAr: true, parentId: true, parent: { select: { nameAr: true } } } }, copies: { select: { status: true } } } as const;
type Counted = Prisma.LibraryItemGetPayload<{ include: typeof COUNTED }>;
const OWNED = ['AVAILABLE', 'LOANED', 'HELD', 'DAMAGED'];

@Injectable()
export class LibraryCatalog {
  constructor(private readonly core: LibraryCore) {}
  private get db() { return this.core.prisma; }

  /* ---------- الفهرس ---------- */
  private async where(q: ItemQuery, manage: boolean): Promise<Prisma.LibraryItemWhereInput> {
    const and: Prisma.LibraryItemWhereInput[] = []; const s = q.search?.trim(); const n = (v?: string) => (v && Number.isInteger(Number(v)) ? Number(v) : undefined);
    if (!manage) and.push({ isActive: true }); else if (q.status) and.push({ isActive: q.status === 'ACTIVE' });
    if (s) and.push({ OR: [...(['title', 'author', 'keywords', 'isbn', 'callNumber', 'publisher'] as const).map((k) => ({ [k]: like(s) })), { category: { nameAr: like(s) } }] });
    for (const [k, f] of [['title', 'title'], ['author', 'author'], ['publisher', 'publisher'], ['keyword', 'keywords'], ['isbn', 'isbn']] as const) if (q[k]?.trim()) and.push({ [f]: like(q[k]!) });
    if (q.shelf?.trim()) and.push({ OR: [{ location: q.shelf.trim() }, { copies: { some: { shelf: q.shelf.trim() } } }] });
    if (q.kind) and.push({ kind: q.kind }); if (q.category) and.push({ category: { OR: [{ id: q.category }, { parentId: q.category }] } });
    if (q.digital) and.push({ isDigital: q.digital === '1' }); if (q.available === '1') and.push({ OR: [{ isDigital: true }, { copies: { some: { status: 'AVAILABLE' } } }] });
    const from = n(q.yearFrom); const to = n(q.yearTo); if (from !== undefined || to !== undefined) and.push({ year: { gte: from, lte: to } });
    return { AND: and };
  }
  private row({ copies, category, ...i }: Counted) {
    const c = (s: string) => copies.filter((x) => x.status === s).length;
    return { ...i, category: category ? (category.parent ? `${category.parent.nameAr} — ${category.nameAr}` : category.nameAr) : null, copies: copies.filter((x) => OWNED.includes(x.status)).length, available: c('AVAILABLE'), onLoan: c('LOANED'), held: c('HELD'), damaged: c('DAMAGED'), missing: c('MISSING') };
  }
  // المواد الرقمية التي وافقت المكتبة على وصول المستخدم إليها.
  private async granted(actor: Actor, ids: string[]) { return new Set((await this.db.libraryRequest.findMany({ where: { kind: 'DIGITAL', status: 'DONE', userId: actor.id, itemId: { in: ids }, OR: [{ accessUntil: null }, { accessUntil: { gte: at(localToday()) } }] }, select: { itemId: true } })).map((r) => r.itemId)); }
  private async media(ids: string[]) { return this.db.attachment.findMany({ where: { ownerType: { in: ['LIBRARY_ITEM', 'LIBRARY_COVER'] }, ownerId: { in: ids } }, select: { id: true, ownerId: true, ownerType: true, fileName: true, sizeBytes: true, uploadedByName: true, createdAt: true }, orderBy: { createdAt: 'desc' } }); }

  async items(actor: Actor, q: ItemQuery, manage = false) {
    const { page, skip } = pageOf(q); const where = await this.where(q, manage);
    const orderBy: Prisma.LibraryItemOrderByWithRelationInput[] = q.sort === 'new' ? [{ createdAt: 'desc' }, { id: 'asc' }] : q.sort === 'year' ? [{ year: { sort: 'desc', nulls: 'last' } }, { title: 'asc' }, { id: 'asc' }] : [{ title: 'asc' }, { id: 'asc' }];
    const [total, rows] = await Promise.all([this.db.libraryItem.count({ where }), this.db.libraryItem.findMany({ where, orderBy, skip, take: TAKE, include: COUNTED })]);
    const ids = rows.map((r) => r.id); const [files, granted] = await Promise.all([this.media(ids), manage ? null : this.granted(actor, ids)]);
    return { page, pages: pagesOf(total), total, rows: rows.map((r) => this.view(r, files, granted)) };
  }
  private view(r: Counted, files: Awaited<ReturnType<LibraryCatalog['media']>>, granted: Set<string> | null) {
    const locked = Boolean(granted && r.isDigital && r.access === 'REQUEST' && !granted.has(r.id));
    return { ...this.row(r), url: locked ? null : r.url, locked, cover: files.find((f) => f.ownerId === r.id && f.ownerType === 'LIBRARY_COVER')?.id ?? null, files: locked ? [] : files.filter((f) => f.ownerId === r.id && f.ownerType === 'LIBRARY_ITEM') };
  }
  // تفاصيل المادة مع نسخها؛ حركة النسخ وأسماء المستعيرين لموظفي المكتبة فقط.
  async item(actor: Actor, id: string, manage = false) {
    const r = await this.db.libraryItem.findUnique({ where: { id }, include: COUNTED }); if (!r || (!manage && !r.isActive)) throw new NotFoundException(tr('library:theItemDoesNotExist'));
    const [files, granted, copies, waiting, loans] = await Promise.all([this.media([id]), manage ? null : this.granted(actor, [id]), this.db.libraryCopy.findMany({ where: { itemId: id, ...(manage ? {} : { status: { in: OWNED } }) }, orderBy: { no: 'asc' }, include: { loans: { where: { status: 'ACTIVE' }, select: { borrowerName: true, dueOn: true } }, requests: { where: { status: 'READY' }, select: { borrowerName: true, holdUntil: true } } } }), this.db.libraryRequest.count({ where: { itemId: id, kind: 'BORROW', status: 'PENDING' } }), this.db.libraryLoan.count({ where: { itemId: id } })]);
    return { ...this.view(r, files, granted), waiting, ...(manage ? { loans } : {}), copyList: copies.map((c) => ({ ...this.copyRow(c, r.location), due: day(c.loans[0]?.dueOn), ...(manage ? { holder: c.loans[0]?.borrowerName ?? c.requests[0]?.borrowerName ?? null } : { note: null, seenOn: null, barcode: null }) })) };
  }
  private copyRow(c: { id: string; no: number; barcode: string | null; status: string; shelf: string | null; note: string | null; seenOn: Date | null }, location: string | null) { return { id: c.id, no: copyNo(c.no), barcode: c.barcode, status: c.status, shelf: c.shelf ?? location, ownShelf: c.shelf, note: c.note, seenOn: day(c.seenOn) }; }

  private async category(v: unknown) { const id = text(v, 60); if (!id) return null; if (!(await this.db.libraryCategory.count({ where: { id } }))) throw new BadRequestException(tr('common:theCategoryDoesNotExist')); return id; }
  async saveItem(actor: Actor, b: Body, id?: string) {
    const url = text(b.url, 500); if (url && !/^https?:\/\/[^\s]+$/i.test(url)) throw new BadRequestException(tr('library:theLinkMustStartWithHttpOr'));
    const kind = String(b.kind ?? 'BOOK'); if (!ITEM_KINDS[kind]) throw new BadRequestException(tr('library:theItemTypeIsNotValid'));
    const access = String(b.access ?? 'OPEN'); if (!['OPEN', 'REQUEST'].includes(access)) throw new BadRequestException(tr('library:theAccessMethodIsNotValid'));
    const isDigital = Boolean(b.isDigital); const year = numOrNull(b.year, 'سنة النشر', 1, 2200); const terms = (v: unknown, max: number) => joinTerms(splitTerms(text(v, max)));
    const data = { kind, title: need(b.title, 'العنوان', 300), author: terms(b.author, 500), keywords: terms(b.keywords, 500), publisher: text(b.publisher), year: year === null ? null : Math.trunc(year), isbn: text(b.isbn, 40), categoryId: await this.category(b.categoryId), callNumber: text(b.callNumber, 60), location: isDigital ? null : text(b.location, 100), url: isDigital ? url : null, summary: text(b.summary, 2000), isDigital, access: isDigital ? access : 'OPEN', lendable: b.lendable === undefined ? true : Boolean(b.lendable), isActive: b.isActive === undefined ? true : Boolean(b.isActive) };
    return this.db.$transaction(async (tx) => {
      if (id) {
        const old = await this.core.lock(tx, id);
        if (isDigital && !old.isDigital && (await tx.libraryCopy.count({ where: { itemId: id } }))) throw new ConflictException(tr('library:theItemHasPhysicalCopiesSoIt'));
        const r = await tx.libraryItem.update({ where: { id }, data }); await this.core.log(tx, actor, 'LIBRARY_ITEM_UPDATED', id, { title: r.title }); return { id: r.id };
      }
      const copies = isDigital ? 0 : numOrNull(b.copies, 'عدد النسخ', 0, 500) ?? 1; if (!Number.isInteger(copies)) throw new BadRequestException(tr('library:theNumberOfCopiesMustBeA'));
      const r = await tx.libraryItem.create({ data }); await this.addTo(tx, r.id, copies, null, await this.core.nameOf(tx, actor)); await this.core.log(tx, actor, 'LIBRARY_ITEM_CREATED', r.id, { title: r.title, النسخ: copies }); return { id: r.id };
    });
  }
  // حذف مادة أُضيفت خطأً ولم تُستعمل؛ غيرها يُخفى من الفهرس.
  async removeItem(actor: Actor, id: string) {
    return this.db.$transaction(async (tx) => {
      const i = await this.core.lock(tx, id); const used = (await tx.libraryLoan.count({ where: { itemId: id } })) + (await tx.libraryRequest.count({ where: { itemId: id } })) + (await tx.libraryStocktakeLine.count({ where: { copy: { itemId: id } } }));
      if (used) throw new ConflictException(tr('library:theItemHasLoansRequestsOrEarlier'));
      await tx.libraryCopyMove.deleteMany({ where: { copy: { itemId: id } } }); await tx.libraryCopy.deleteMany({ where: { itemId: id } }); await tx.attachment.deleteMany({ where: { ownerType: { in: ['LIBRARY_ITEM', 'LIBRARY_COVER'] }, ownerId: id } }); await tx.libraryItem.delete({ where: { id } });
      await this.core.log(tx, actor, 'LIBRARY_ITEM_DELETED', id, { title: i.title }); return { ok: true };
    });
  }
  async keepOneCover(itemId: string, keep: string) { await this.db.attachment.deleteMany({ where: { ownerType: 'LIBRARY_COVER', ownerId: itemId, id: { not: keep } } }); }
  // ملف مادة رقمية: لمن يحق له الوصول، ولموظفي المكتبة دائماً. الغلاف لكل مستخدم مسجَّل.
  async canRead(actor: Actor, itemId: string, cover: boolean) {
    const i = await this.db.libraryItem.findUnique({ where: { id: itemId }, select: { isActive: true, access: true, isDigital: true } }); if (!i) throw new NotFoundException(tr('library:theItemDoesNotExist'));
    if (i.isActive && (cover || !i.isDigital || i.access === 'OPEN')) return; if (await this.core.access.has(actor, ANY)) return;
    if (!i.isActive) throw new ForbiddenException(tr('library:theItemIsSuspended')); if (!(await this.granted(actor, [itemId])).size) throw new ForbiddenException(tr('library:requestAccessToThisItemFromThe'));
  }

  /* ---------- النسخ ---------- */
  private async addTo(tx: Tx, itemId: string, n: number, shelf: string | null, by: string | null) {
    const out: string[] = [];
    for (let i = 0; i < n; i += 1) { const c = await tx.libraryCopy.create({ data: { itemId, shelf } }); await this.core.move(tx, c.id, 'ADDED', by); out.push(c.id); }
    return out;
  }
  async addCopies(actor: Actor, itemId: string, b: Body) {
    const n = numOrNull(b.count, 'عدد النسخ', 1, 200) ?? 1; if (!Number.isInteger(n)) throw new BadRequestException(tr('library:theNumberOfCopiesMustBeA'));
    return this.db.$transaction(async (tx) => {
      const i = await this.core.lock(tx, itemId); if (i.isDigital) throw new BadRequestException(tr('library:digitalItemsHaveNoPhysicalCopies'));
      const by = await this.core.nameOf(tx, actor); const ids = await this.addTo(tx, itemId, n, text(b.shelf, 100), by); const offered: string[] = [];
      for (const id of ids) { const who = await this.core.offer(tx, id, itemId, by); if (who) offered.push(who); }
      await this.core.log(tx, actor, 'LIBRARY_COPIES_ADDED', itemId, { title: i.title, النسخ: n }); return { added: n, offered };
    }, { timeout: 30_000 });
  }
  // تعديل بيانات نسخة أو حالتها. المعارة والمحجوزة تتغيّر حالتها من الإعارة والحجز فقط.
  async saveCopy(actor: Actor, id: string, b: Body) {
    const c0 = await this.db.libraryCopy.findUnique({ where: { id }, select: { itemId: true } }); if (!c0) throw new NotFoundException(tr('library:theCopyDoesNotExist'));
    return this.db.$transaction(async (tx) => {
      const i = await this.core.lock(tx, c0.itemId); const c = (await tx.libraryCopy.findUnique({ where: { id } }))!; const by = await this.core.nameOf(tx, actor); const note = text(b.note, 300);
      const barcode = b.barcode === undefined ? c.barcode : text(b.barcode, 60); if (barcode && (await tx.libraryCopy.count({ where: { barcode, id: { not: id } } }))) throw new ConflictException(tr('library:thisBarcodeIsUsedForAnotherCopy'));
      const shelf = b.shelf === undefined ? c.shelf : text(b.shelf, 100); const status = b.status === undefined ? c.status : String(b.status);
      if (status !== c.status) {
        if (!['AVAILABLE', 'DAMAGED', 'MISSING', 'WITHDRAWN'].includes(status)) throw new BadRequestException(tr('library:theCopyStatusIsNotValid'));
        if (c.status === 'LOANED') throw new ConflictException(tr('library:theCopyIsOnLoanRecordIts')); if (c.status === 'HELD') throw new ConflictException(tr('library:theCopyIsReservedForAReader'));
      }
      await tx.libraryCopy.update({ where: { id }, data: { barcode, shelf, note: b.note === undefined ? c.note : note, status } });
      if (shelf !== c.shelf) await this.core.move(tx, id, 'MOVED', by, `من ${c.shelf ?? i.location ?? 'بلا رف'} إلى ${shelf ?? i.location ?? 'بلا رف'}`);
      let offered: string | null = null;
      if (status !== c.status) { await this.core.move(tx, id, status === 'AVAILABLE' ? (c.status === 'MISSING' ? 'FOUND' : 'REPAIRED') : status, by, note); if (status === 'AVAILABLE') offered = await this.core.offer(tx, id, i.id, by); }
      await this.core.log(tx, actor, 'LIBRARY_COPY_UPDATED', i.id, { title: i.title, النسخة: copyNo(c.no) }); return { ok: true, offered };
    });
  }
  async copies(q: Partial<Record<'status' | 'search' | 'shelf' | 'page', string>>) {
    const { page, skip } = pageOf(q); const s = q.search?.trim(); const no = s && /^\d{1,9}$/.test(s) ? Number(s) : undefined;
    const where: Prisma.LibraryCopyWhereInput = { ...(q.status ? { status: q.status } : {}), AND: [...(q.shelf ? [{ OR: [{ shelf: q.shelf }, { shelf: null, item: { location: q.shelf } }] }] : []), ...(s ? [{ OR: [...(no !== undefined ? [{ no }] : []), { barcode: s }, { item: { title: like(s) } }] }] : [])] };
    const [total, rows, groups] = await Promise.all([this.db.libraryCopy.count({ where }), this.db.libraryCopy.findMany({ where, orderBy: { no: 'asc' }, skip, take: TAKE, include: { item: { select: { id: true, title: true, location: true } }, loans: { where: { status: 'ACTIVE' }, select: { borrowerName: true, dueOn: true } } } }), this.db.libraryCopy.groupBy({ by: ['status'], _count: { _all: true } })]);
    return { page, pages: pagesOf(total), total, counts: Object.fromEntries(groups.map((g) => [g.status, g._count._all])), rows: rows.map((c) => ({ ...this.copyRow(c, c.item.location), itemId: c.item.id, title: c.item.title, holder: c.loans[0]?.borrowerName ?? null })) };
  }
  async copyMoves(id: string) {
    const c = await this.db.libraryCopy.findUnique({ where: { id }, include: { item: { select: { title: true, location: true } }, moves: { orderBy: { createdAt: 'desc' }, take: 200 } } }); if (!c) throw new NotFoundException(tr('library:theCopyDoesNotExist'));
    return { ...this.copyRow(c, c.item.location), title: c.item.title, moves: c.moves.map((m) => ({ id: m.id, kind: m.kind, note: m.note, by: m.byName, at: m.createdAt })) };
  }

  /* ---------- التصنيف والفهرسة ---------- */
  async categories() {
    const rows = await this.db.libraryCategory.findMany({ orderBy: [{ code: { sort: 'asc', nulls: 'last' } }, { nameAr: 'asc' }], include: { _count: { select: { items: true } } } });
    const row = (c: (typeof rows)[number]) => ({ id: c.id, nameAr: c.nameAr, code: c.code, parentId: c.parentId, items: c._count.items });
    return rows.filter((c) => !c.parentId).map((c) => ({ ...row(c), children: rows.filter((x) => x.parentId === c.id).map(row) }));
  }
  async saveCategory(actor: Actor, b: Body, id?: string) {
    const nameAr = need(b.nameAr, 'اسم التصنيف', 100); const parentId = await this.category(b.parentId); const data = { nameAr, code: text(b.code, 20), parentId };
    if (id && !(await this.db.libraryCategory.count({ where: { id } }))) throw new NotFoundException(tr('common:theCategoryDoesNotExist'));
    if (parentId) { const p = await this.db.libraryCategory.findUnique({ where: { id: parentId } }); if (parentId === id || p?.parentId) throw new BadRequestException(tr('library:chooseAMainCategory')); if (id && (await this.db.libraryCategory.count({ where: { parentId: id } }))) throw new ConflictException(tr('library:thisCategoryHasSubcategoriesSoItStays')); }
    if (await this.db.libraryCategory.count({ where: { nameAr, parentId, ...(id ? { id: { not: id } } : {}) } })) throw new ConflictException(tr('library:theCategoryAlreadyExists'));
    return this.db.$transaction(async (tx) => { const r = id ? await tx.libraryCategory.update({ where: { id }, data }) : await tx.libraryCategory.create({ data }); await this.core.log(tx, actor, 'LIBRARY_CATEGORY_SAVED', r.id, { nameAr }, 'LibraryCategory'); return r; });
  }
  async removeCategory(actor: Actor, id: string) {
    const c = await this.db.libraryCategory.findUnique({ where: { id }, include: { _count: { select: { items: true, children: true } } } }); if (!c) throw new NotFoundException(tr('common:theCategoryDoesNotExist'));
    if (c._count.items || c._count.children) throw new ConflictException(tr('library:theCategoryIsInUseMoveIts'));
    return this.db.$transaction(async (tx) => { await tx.libraryCategory.delete({ where: { id } }); await this.core.log(tx, actor, 'LIBRARY_CATEGORY_DELETED', id, { nameAr: c.nameAr }, 'LibraryCategory'); return { ok: true }; });
  }

  private kind(k: string): TermKind { if (!Object.hasOwn(TERM_KINDS, k)) throw new BadRequestException(tr('library:unknownList')); return k as TermKind; }
  private async used(tx: Tx, kind: TermKind) {
    const f = TERM_KINDS[kind]; const items = await tx.libraryItem.findMany({ where: { [f]: { not: null } }, select: { id: true, author: true, publisher: true, keywords: true, location: true } }); return items.map((i) => ({ id: i.id, value: i[f] }));
  }
  // القائمة = المضاف مسبقاً + المستعمل فعلاً في المواد، مع عدد المواد لكل قيمة.
  async terms(k: string) {
    const kind = this.kind(k); const [saved, used, shelves] = await Promise.all([this.db.libraryTerm.findMany({ where: { kind } }), this.used(this.db, kind), kind === 'SHELF' ? this.db.libraryCopy.findMany({ where: { shelf: { not: null } }, select: { shelf: true, itemId: true } }) : []]);
    const count = new Map<string, Set<string>>(); const hit = (n: string, id: string) => count.set(n, (count.get(n) ?? new Set()).add(id));
    for (const u of used) for (const n of termsOf(kind, u.value)) hit(n, u.id); for (const c of shelves) hit(c.shelf!, c.itemId);
    const names = new Set([...saved.map((s) => s.nameAr), ...count.keys()]); const col = new Intl.Collator('ar', { numeric: true });
    return [...names].sort(col.compare).map((nameAr) => ({ nameAr, note: saved.find((s) => s.nameAr === nameAr)?.note ?? null, items: count.get(nameAr)?.size ?? 0 }));
  }
  async saveTerm(actor: Actor, k: string, b: Body) {
    const kind = this.kind(k); const nameAr = need(b.nameAr, 'الاسم', 150); const old = text(b.old, 150); const note = text(b.note, 300); if (/[؛;]/.test(nameAr)) throw new BadRequestException(tr('library:enterOneNameWithoutASemicolon'));
    return this.db.$transaction(async (tx) => {
      const exists = (await tx.libraryTerm.count({ where: { kind, nameAr } })) > 0; let changed = 0;
      if (!old && exists) throw new ConflictException(tr('library:itIsAlreadyInTheList'));
      // تغيير الاسم يصحّحه في كل المواد. وإن كان الاسم الجديد موجوداً تُدمج القيمتان.
      if (old && old !== nameAr) {
        for (const u of await this.used(tx, kind)) if (termsOf(kind, u.value).includes(old)) { await tx.libraryItem.update({ where: { id: u.id }, data: { [TERM_KINDS[kind]]: replaceTerm(kind, u.value, old, nameAr) } }); changed += 1; }
        if (kind === 'SHELF') await tx.libraryCopy.updateMany({ where: { shelf: old }, data: { shelf: nameAr } });
        await tx.libraryTerm.deleteMany({ where: { kind, nameAr: old } });
      }
      await tx.libraryTerm.upsert({ where: { kind_nameAr: { kind, nameAr } }, create: { kind, nameAr, note }, update: { note } });
      await this.core.log(tx, actor, 'LIBRARY_TERM_SAVED', nameAr, { nameAr, ...(old && old !== nameAr ? { 'الاسم السابق': old, المواد: changed } : {}) }, 'LibraryTerm'); return { changed };
    }, { timeout: 30_000 });
  }
  async removeTerm(k: string, name: string) {
    const kind = this.kind(k); const row = (await this.terms(kind)).find((t) => t.nameAr === name); if (!row) throw new NotFoundException(tr('common:itDoesNotExist')); if (row.items) throw new ConflictException(tr('library:itIsUsedInLibraryItems'));
    await this.db.libraryTerm.deleteMany({ where: { kind, nameAr: name } }); return { ok: true };
  }
  // قيم تعبئة نموذج المادة والبحث المتقدم.
  async options() { const [categories, authors, publishers, keywords, shelves] = await Promise.all([this.categories(), this.terms('AUTHOR'), this.terms('PUBLISHER'), this.terms('KEYWORD'), this.terms('SHELF')]); const n = (l: Array<{ nameAr: string }>) => l.map((x) => x.nameAr); return { categories, authors: n(authors), publishers: n(publishers), keywords: n(keywords), shelves: n(shelves) }; }
}
