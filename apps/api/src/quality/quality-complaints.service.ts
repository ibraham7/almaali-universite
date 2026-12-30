import { tr, trLater, type Text } from '../i18n/index.js';
import { createHash, randomInt } from 'node:crypto';
import { BadRequestException, ConflictException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';
import type { Prisma, QaComplaint } from '../generated/prisma/client.js';
import type { Actor } from '../access-control/access-control.service.js';
import { day, need, text } from '../hr/hr-core.service.js';
import { K, LINK, QualityCoreService, type Body } from './quality-core.service.js';

export const CATEGORIES: Record<string, string> = { ACADEMIC: 'تدريس ومقررات', EXAMS: 'امتحانات ونتائج', ADMIN: 'خدمات إدارية', FINANCE: 'أمور مالية', FACILITIES: 'مبانٍ ومرافق', CONDUCT: 'سلوك ومعاملة', OTHER: 'أخرى' };
const OPEN = ['NEW', 'IN_REVIEW', 'REFERRED']; const PAGE = 25; const KIND: Record<string, string> = { COMPLAINT: 'شكوى', SUGGESTION: 'مقترح' };
// حروف وأرقام لا تلتبس قراءةً (بلا 0 وO و1 وI).
const ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const newCode = () => Array.from({ length: 12 }, () => ALPHABET[randomInt(ALPHABET.length)]).join('').replace(/(.{4})(?=.)/g, '$1-');
const hash = (code: string) => createHash('sha256').update(`qa-complaint:${code.toUpperCase().replace(/[^A-Z0-9]/g, '')}`).digest('hex');
type Full = Prisma.QaComplaintGetPayload<{ include: { steps: true } }>;

// الشكاوى والمقترحات. المجهولة: لا معرّف ولا ساعة ولا سطر في سجل العمليات يدل على صاحبها، ومتابعتها برمزها فقط.
@Injectable()
export class QualityComplaintsService {
  constructor(private readonly prisma: PrismaService, private readonly core: QualityCoreService) {}

  async submit(a: Actor, b: Body) {
    const kind = b.kind === 'SUGGESTION' ? 'SUGGESTION' : 'COMPLAINT'; if (!Object.hasOwn(CATEGORIES, String(b.category))) throw new BadRequestException(tr('quality:chooseTheCategory')); const anonymous = Boolean(b.anonymous);
    const data = { kind, category: String(b.category), subject: need(b.subject, 'الموضوع', 200), body: need(b.body, 'التفاصيل', 5000), anonymous, confidential: anonymous || b.confidential !== false, submitterId: anonymous ? null : a.id, submitterName: anonymous ? null : await this.core.nameOf(a.id) };
    // ساعة الإرسال تكشف صاحبها بمقارنتها بسجل الدخول، فيُحفظ اليوم فقط.
    const createdAt = anonymous ? new Date(`${this.core.today()}T00:00:00Z`) : new Date(); const code = newCode(); const staff = await this.core.holders(K.complaints);
    return this.prisma.$transaction(async (tx) => {
      const c = await tx.qaComplaint.create({ data: { ...data, createdAt, number: await this.core.number(tx, 'qaComplaint', 'QC'), trackHash: hash(code) } });
      // المجهولة تُبلَّغ مع الجولة الدورية لا لحظة الإرسال، كي لا يدل وقت الإشعار على صاحبها.
      if (!anonymous) await this.core.notify(tx, staff, kind === 'COMPLAINT' ? trLater('quality:newComplaint') : trLater('quality:newSuggestion'), CATEGORIES[data.category], `${LINK.office}?tab=complaints`);
      // السجل يراه غير مكتب الجودة، فلا يُكتب فيه اسم صاحب السرّية.
      if (!anonymous) await this.core.log(tx, data.confidential ? null : a, 'QA_COMPLAINT_SENT', 'QaComplaint', c.id, { number: c.number, ...(data.confidential ? { 'صاحبها': 'سرّي' } : {}) });
      return { code, number: c.number };
    });
  }
  private publicView(c: Full) { return { number: c.number, kind: c.kind, category: c.category, subject: c.subject, body: c.body, status: c.status === 'REFERRED' ? 'IN_REVIEW' : c.status, reply: c.reply, on: day(c.createdAt), closedOn: day(c.closedAt), anonymous: c.anonymous, canAdd: OPEN.includes(c.status), steps: c.steps.filter((s) => s.visible).map((s) => ({ id: s.id, kind: s.kind, body: s.body, on: day(s.createdAt) })) }; }
  async mine(a: Actor) { return (await this.prisma.qaComplaint.findMany({ where: { submitterId: a.id }, include: { steps: { orderBy: { createdAt: 'asc' } } }, orderBy: { createdAt: 'desc' }, take: 100 })).map((c) => ({ id: c.id, ...this.publicView(c) })); }
  private async byCode(code: unknown) { const s = text(code, 30); const c = s ? await this.prisma.qaComplaint.findUnique({ where: { trackHash: hash(s) }, include: { steps: { orderBy: { createdAt: 'asc' } } } }) : null; if (!c) throw new NotFoundException(tr('quality:nothingWasFoundWithThisCodeMake')); return c; }
  async track(b: Body) { return this.publicView(await this.byCode(b.code)); }
  // إضافة من صاحب الشكوى، برمزه إن كانت مجهولة أو من حسابه.
  async addInfo(a: Actor, b: Body) {
    const c = b.code ? await this.byCode(b.code) : await this.prisma.qaComplaint.findFirst({ where: { id: String(b.id ?? ''), submitterId: a.id } }); if (!c) throw new NotFoundException(tr('quality:theComplaintDoesNotExist')); if (!OPEN.includes(c.status)) throw new ConflictException(tr('quality:theComplaintIsClosedSendANew'));
    const body = need(b.body, 'النص', 2000); const staff = await this.core.holders(K.complaints); const createdAt = c.anonymous ? new Date(`${this.core.today()}T00:00:00Z`) : new Date();
    await this.prisma.$transaction(async (tx) => { await tx.qaComplaintStep.create({ data: { complaintId: c.id, kind: 'INFO', body, visible: true, createdAt } }); if (!c.anonymous) await this.core.notify(tx, staff, trLater('quality:additionToAComplaint'), c.number, `${LINK.office}?tab=complaints&c=${c.id}`); }); return { ok: true };
  }

  /* ---------- المكتب ---------- */
  async list(a: Actor, q: Record<string, string | undefined>) {
    await this.core.need(a, K.complaints); const page = Math.max(1, Number(q.page) || 1); const s = q.q?.trim().slice(0, 80);
    const where: Prisma.QaComplaintWhereInput = { ...(q.status === 'OPEN' ? { status: { in: OPEN } } : ['NEW', 'IN_REVIEW', 'REFERRED', 'ANSWERED', 'CLOSED'].includes(q.status ?? '') ? { status: q.status } : {}), ...(q.kind && Object.hasOwn(KIND, q.kind) ? { kind: q.kind } : {}), ...(q.category && Object.hasOwn(CATEGORIES, q.category) ? { category: q.category } : {}), ...(s ? { OR: [{ subject: { contains: s, mode: 'insensitive' } }, { number: { contains: s } }] } : {}) };
    const [total, rows, units] = await Promise.all([this.prisma.qaComplaint.count({ where }), this.prisma.qaComplaint.findMany({ where, orderBy: [{ createdAt: 'desc' }, { number: 'desc' }], skip: (page - 1) * PAGE, take: PAGE }), this.core.unitNames()]);
    return { total, page, pages: Math.max(1, Math.ceil(total / PAGE)), rows: rows.map((c) => ({ id: c.id, number: c.number, kind: c.kind, category: c.category, subject: c.subject, status: c.status, priority: c.priority, anonymous: c.anonymous, from: c.submitterName, unit: units.get(c.unitId ?? '') ?? null, on: day(c.createdAt) })) };
  }
  private async full(id: string) { const c = await this.prisma.qaComplaint.findUnique({ where: { id }, include: { steps: { orderBy: { createdAt: 'asc' } } } }); if (!c) throw new NotFoundException(tr('quality:theComplaintDoesNotExist')); return c; }
  async get(a: Actor, id: string) {
    await this.core.need(a, K.complaints); const c = await this.full(id); const units = await this.core.unitNames(); if (c.submitterId === a.id) throw new ForbiddenException(tr('quality:thisIsYourComplaintSoSomeoneElse'));
    return { id, number: c.number, kind: c.kind, category: c.category, subject: c.subject, body: c.body, status: c.status, priority: c.priority, anonymous: c.anonymous, confidential: c.confidential, from: c.submitterName, unitId: c.unitId, unit: units.get(c.unitId ?? '') ?? null, reply: c.reply, on: day(c.createdAt), closedOn: day(c.closedAt), open: OPEN.includes(c.status), steps: c.steps.map((s) => ({ id: s.id, kind: s.kind, body: s.body, by: s.byName, visible: s.visible, on: day(s.createdAt) })) };
  }
  // do: CLASSIFY | NOTE | REFER | MESSAGE (تصل لصاحبها) | ANSWER (رد نهائي) | CLOSE
  async act(a: Actor, id: string, b: Body) {
    await this.core.need(a, K.complaints); const c = await this.full(id); if (c.submitterId === a.id) throw new ForbiddenException(tr('quality:thisIsYourComplaintSoSomeoneElse')); if (!OPEN.includes(c.status)) throw new ConflictException(tr('quality:thisComplaintIsClosed')); const by = await this.core.nameOf(a.id); const what = String(b.do);
    const step = (kind: string, body: string, visible = false) => ({ complaintId: id, kind, body, visible, byName: by }); const tell = (tx: Prisma.TransactionClient, title: Text, body: string) => this.core.notify(tx, [c.submitterId], title, body, LINK.complaints);
    const run = async (data: Partial<QaComplaint>, log: string, details: Record<string, unknown>, more: (tx: Prisma.TransactionClient) => Promise<unknown>) => { await this.prisma.$transaction(async (tx) => { if (!(await tx.qaComplaint.updateMany({ where: { id, status: { in: OPEN } }, data })).count) throw new ConflictException(tr('common:theStatusHasChangedRefreshThePage')); await more(tx); await this.core.log(tx, a, log, 'QaComplaint', id, { number: c.number, ...details }); }); return { ok: true }; };
    const started = c.status === 'NEW' ? { status: 'IN_REVIEW' } : {};
    if (what === 'CLASSIFY') { if (!Object.hasOwn(CATEGORIES, String(b.category)) || !['LOW', 'NORMAL', 'HIGH'].includes(String(b.priority))) throw new BadRequestException(tr('quality:chooseTheCategoryAndThePriority')); return run({ category: String(b.category), priority: String(b.priority), ...started }, 'QA_COMPLAINT_CLASSIFIED', { 'التصنيف': CATEGORIES[String(b.category)] }, async () => undefined); }
    if (what === 'NOTE') { const body = need(b.body, 'الملاحظة', 2000); return run(started, 'QA_COMPLAINT_NOTE', {}, (tx) => tx.qaComplaintStep.create({ data: step('NOTE', body) })); }
    if (what === 'MESSAGE') { const body = need(b.body, 'الرسالة', 2000); return run(started, 'QA_COMPLAINT_MESSAGE', {}, async (tx) => { await tx.qaComplaintStep.create({ data: step('MESSAGE', body, true) }); await tell(tx, trLater('quality:messageAboutYourComplaint'), body); }); }
    if (what === 'REFER') { const u = await this.core.unit(need(b.unitId, 'الوحدة', 60)); if (!(await this.core.names([u.managerId])).size) throw new BadRequestException(tr('quality:noManagerIsAssignedToThisUnit')); const body = need(b.body, 'المطلوب من الوحدة', 1000); return run({ status: 'REFERRED', unitId: u.id }, 'QA_COMPLAINT_REFERRED', { 'الوحدة': u.nameAr }, async (tx) => { await tx.qaComplaintStep.create({ data: step('REFERRED', `${u.nameAr}: ${body}`) }); await this.core.notify(tx, [u.managerId], trLater('quality:aComplaintHasBeenReferredToYou'), c.number, `${LINK.unit}?tab=complaints`); }); }
    if (what === 'ANSWER' || what === 'CLOSE') { const body = need(b.body, what === 'ANSWER' ? 'الرد' : 'سبب الإغلاق', 3000); return run({ status: what === 'ANSWER' ? 'ANSWERED' : 'CLOSED', reply: body, closedAt: new Date() }, what === 'ANSWER' ? 'QA_COMPLAINT_ANSWERED' : 'QA_COMPLAINT_CLOSED', {}, (tx) => tell(tx, what === 'ANSWER' ? trLater('quality:yourComplaintHasBeenAnswered') : trLater('quality:yourComplaintHasBeenClosed'), body)); }
    throw new BadRequestException(tr('quality:theActionIsNotValid'));
  }

  /* ---------- الوحدة المُحال إليها ---------- */
  // تصل لمدير الوحدة وحده. اسم صاحبها لا يظهر ما دامت سرية.
  async referred(a: Actor) {
    const units = (await this.core.myUnits(a)).filter((u) => u.managerId === a.id); if (!units.length) return [];
    const rows = await this.prisma.qaComplaint.findMany({ where: { unitId: { in: units.map((u) => u.id) }, status: 'REFERRED', OR: [{ submitterId: null }, { submitterId: { not: a.id } }] }, include: { steps: { where: { kind: { in: ['REFERRED', 'UNIT_REPLY'] } }, orderBy: { createdAt: 'asc' } } }, orderBy: { createdAt: 'asc' } });
    return rows.map((c) => ({ id: c.id, number: c.number, unit: units.find((u) => u.id === c.unitId)!.nameAr, kind: c.kind, category: c.category, subject: c.subject, body: c.body, from: c.confidential ? null : c.submitterName, on: day(c.createdAt), steps: c.steps.map((s) => ({ id: s.id, kind: s.kind, body: s.body, by: s.byName, on: day(s.createdAt) })) }));
  }
  async unitReply(a: Actor, id: string, b: Body) {
    const c = await this.prisma.qaComplaint.findUnique({ where: { id } }); const u = c?.unitId ? await this.prisma.qaUnit.findUnique({ where: { id: c.unitId } }) : null; if (!c || c.status !== 'REFERRED' || u?.managerId !== a.id || c.submitterId === a.id) throw new NotFoundException(tr('quality:noComplaintWithThisNumberIsReferred'));
    const body = need(b.body, 'رد الوحدة', 3000); const by = await this.core.nameOf(a.id); const staff = await this.core.holders(K.complaints);
    await this.prisma.$transaction(async (tx) => { await tx.qaComplaintStep.create({ data: { complaintId: id, kind: 'UNIT_REPLY', body, byName: by } }); await tx.qaComplaint.update({ where: { id }, data: { status: 'IN_REVIEW' } }); await this.core.notify(tx, staff, trLater('quality:theUnitRepliedToAReferredComplaint'), c.number, `${LINK.office}?tab=complaints&c=${id}`); await this.core.log(tx, a, 'QA_COMPLAINT_UNIT_REPLY', 'QaComplaint', id, { number: c.number }); }); return { ok: true };
  }
}
