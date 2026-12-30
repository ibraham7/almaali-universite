import { tr, trTerm } from '../i18n/index.js';
import { randomUUID } from 'node:crypto';
import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import type { Prisma } from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';
import type { AffairsUser } from './affairs.service.js';
import type { UploadedBinary } from './affairs-attachments.service.js';
import { AffairsSettingsService } from './affairs-settings.service.js';
import { readTemplate, suggestLinks, type Links, type Slot } from './document-docx.js';
import { SOURCE, SOURCES } from './document-sources.js';
import { FIELD_TYPES } from './service-form.js';
import type { TemplateFieldsDto } from './dto/affairs.dto.js';
import { buildWord, collect, keysOf, missingOf, sampleData } from './document-data.js';

const CAP = 'capManageDocumentTemplates';
const fromLatin1 = (n: string) => { const u = Buffer.from(n, 'latin1').toString('utf8'); return (u.includes('\uFFFD') ? n : u).replace(/[\\/:*?"<>|\u0000-\u001f]/g, '_').slice(0, 150); };
const LIGHT = { id: true, typeId: true, fileName: true, status: true, addVerify: true, slots: true, fields: true, uploadedByName: true, createdAt: true, activatedAt: true, version: true, note: true, activatedByName: true, stoppedAt: true } as const;
type Given = TemplateFieldsDto['fields'];

// قوالب Word المعتمدة: رفع، ربط كل خانة بمصدر بياناتها، معاينة، ثم اعتماد. النسخة المعتمدة لا تُعدَّل في مكانها:
// كل تغيير نسخة جديدة برقمها، فيبقى السجل كاملاً ولا تتغير الوثائق الصادرة.
@Injectable()
export class AffairsTemplatesService {
  constructor(private readonly prisma: PrismaService, private readonly settings: AffairsSettingsService) {}

  private audit(action: string, entityId: string, userId: string, details: unknown) { return this.prisma.auditLog.create({ data: { action, entity: 'DocumentTemplate', entityId, userId, details: JSON.stringify(details) } }); }
  private async one(id: string) { const t = await this.prisma.documentTemplate.findUnique({ where: { id }, include: { type: true } }); if (!t) throw new NotFoundException(tr('students:theTemplateDoesNotExist')); return t; }

  async setup(user: AffairsUser) {
    const canEdit = await this.settings.assertCapability(user, CAP).then(() => true, () => false);
    const [types, templates] = await Promise.all([this.prisma.documentType.findMany({ orderBy: [{ createdAt: 'asc' }, { nameAr: 'asc' }] }), this.prisma.documentTemplate.findMany({ select: LIGHT, orderBy: { createdAt: 'desc' } })]);
    return {
      canEdit, sources: SOURCES.map(({ key, label, group }) => ({ key, label, group })),
      types: types.map((t) => ({ ...t, templates: templates.filter((x) => x.typeId === t.id).map(({ slots, fields, ...x }) => ({ ...x, slots: (slots as unknown as Slot[]).length, unlinked: this.unlinked(slots as unknown as Slot[], fields as unknown as Links).length })) })),
    };
  }

  private unlinked(slots: Slot[], links: Links) { return slots.filter((s) => !links[s.id]); }

  async detail(id: string, user: AffairsUser) {
    await this.settings.assertCapability(user, CAP); const { data: _d, type, ...t } = await this.one(id);
    return { ...t, typeName: type.nameAr };
  }

  private async who(id: string) { const u = await this.prisma.user.findUnique({ where: { id }, select: { displayName: true, username: true } }); return u?.displayName || u?.username || null; }

  private parse(file: UploadedBinary | undefined) {
    if (!file?.buffer?.length) throw new BadRequestException(tr('students:chooseAWordFile'));
    let slots: Slot[]; try { slots = readTemplate(file.buffer); } catch (e) { throw new BadRequestException((e as Error).message); }
    if (!slots.length) throw new BadRequestException(tr('students:noFieldsWereFoundInTheFile'));
    if (slots.length > 200) throw new BadRequestException(tr('students:theFileHasMoreThan200Fields'));
    return { slots, file };
  }

  async upload(typeId: string, input: UploadedBinary | undefined, user: AffairsUser) {
    await this.settings.assertCapability(user, CAP); const { slots, file } = this.parse(input);
    if (!(await this.prisma.documentType.findUnique({ where: { id: typeId }, select: { id: true } }))) throw new NotFoundException(tr('students:theDocumentTypeDoesNotExist'));
    // الربط السابق للنوع نفسه يُستعاد للخانات المسماة بالاسم ذاته.
    const last = await this.prisma.documentTemplate.findFirst({ where: { typeId }, orderBy: { createdAt: 'desc' }, select: { fields: true, addVerify: true } }); const old = (last?.fields ?? {}) as unknown as Links; const links = suggestLinks(slots);
    for (const s of slots) if (s.kind === 'NAMED' && old[s.id]) links[s.id] = old[s.id];
    const by = await this.who(user.id);
    const t = await this.prisma.$transaction(async (tx) => {
      // مسودة واحدة لكل نوع: الجديدة تحل مكان التي لم تُعتمد.
      await tx.documentTemplate.deleteMany({ where: { typeId, status: 'DRAFT' } });
      return tx.documentTemplate.create({ data: { typeId, fileName: fromLatin1(file.originalname ?? 'template.docx'), data: new Uint8Array(file.buffer), slots: slots as never, fields: links as never, addVerify: last?.addVerify ?? true, uploadedById: user.id, uploadedByName: by }, select: { id: true, fileName: true } });
    });
    await this.audit('AFFAIRS_TEMPLATE_UPLOADED', t.id, user.id, { fileName: t.fileName }); return { id: t.id };
  }

  // رفع القالب من صفحة الخدمة: إن لم تكن للخدمة وثيقة تُنشأ باسمها وتُربط بها.
  async uploadForService(serviceId: string, input: UploadedBinary | undefined, user: AffairsUser) {
    await this.settings.assertCapability(user, CAP); this.parse(input);
    const typeId = await this.prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT "id" FROM "AffairsService" WHERE "id" = ${serviceId} FOR UPDATE`;
      const s = await tx.affairsService.findUnique({ where: { id: serviceId } }); if (!s) throw new NotFoundException(tr('students:theServiceDoesNotExist')); if (s.documentTypeId) return s.documentTypeId;
      const code = `SVC_${s.code}`.slice(0, 40); const taken = await tx.documentType.findUnique({ where: { code }, select: { id: true } });
      const t = await tx.documentType.create({ data: { code: taken ? `SVC_${randomUUID().slice(0, 8).toUpperCase()}` : code, nameAr: s.nameAr, titleAr: s.nameAr, issuingBody: 'دائرة شؤون الطلاب', bodyTemplate: '' } });
      await tx.affairsService.update({ where: { id: serviceId }, data: { documentTypeId: t.id } }); return t.id;
    });
    return { ...(await this.upload(typeId, input, user)), typeId };
  }

  // لا يُقبل إلا مصدر معروف لخانة موجودة في الملف.
  private clean(slots: Slot[], input: Given): Links {
    const out: Links = {};
    for (const s of slots) {
      const f = input?.[s.id]; if (!f?.source) continue; if (!SOURCE.has(f.source)) throw new BadRequestException(tr('students:unknownSourceForTheFieldLabel', { label: trTerm(s.label) }));
      const text = f.source === 'fixed' ? String(f.text ?? '').trim().slice(0, 1000) : undefined; if (f.source === 'fixed' && !text) throw new BadRequestException(tr('students:enterTheFixedTextForTheField', { label: trTerm(s.label) }));
      if (f.source === 'student') {
        const type = FIELD_TYPES.includes(f.type as never) ? f.type : 'text'; const options = type === 'choice' ? [...new Set((Array.isArray(f.options) ? f.options : []).map((x) => String(x).trim().slice(0, 150)).filter(Boolean))].slice(0, 50) : [];
        if (type === 'choice' && options.length < 2) throw new BadRequestException(tr('students:enterAtLeastTwoOptionsForThe', { label: trTerm(s.label) }));
        const label = String(f.label ?? '').trim().slice(0, 200); out[s.id] = { source: 'student', type, required: f.required !== false, ...(label && label !== s.label ? { label } : {}), ...(options.length ? { options } : {}) }; continue;
      }
      out[s.id] = text ? { source: f.source, text } : { source: f.source };
    }
    return out;
  }

  private lock(tx: Prisma.TransactionClient, typeId: string) { return tx.$queryRaw`SELECT "id" FROM "DocumentType" WHERE "id" = ${typeId} FOR UPDATE`; }
  private async nextVersion(tx: Prisma.TransactionClient, typeId: string) { return ((await tx.documentTemplate.aggregate({ where: { typeId }, _max: { version: true } }))._max.version ?? 0) + 1; }

  // نسخة جديدة من ملف سبق اعتماده، بربط معدّل أو كما هو.
  private async republish(t: Awaited<ReturnType<AffairsTemplatesService['one']>>, links: Links, addVerify: boolean, note: string | null, user: AffairsUser) {
    const by = await this.who(user.id); const now = new Date();
    return this.prisma.$transaction(async (tx) => {
      await this.lock(tx, t.typeId); const live = await tx.documentTemplate.findUnique({ where: { id: t.id }, select: { status: true } }); if (live?.status !== t.status) throw new ConflictException(tr('students:theTemplateHasJustChangedOpenIt'));
      await tx.documentTemplate.updateMany({ where: { typeId: t.typeId, status: 'ACTIVE' }, data: { status: 'OLD', stoppedAt: now } });
      return tx.documentTemplate.create({ data: { typeId: t.typeId, fileName: t.fileName, data: t.data, slots: t.slots as never, fields: links as never, addVerify, status: 'ACTIVE', version: await this.nextVersion(tx, t.typeId), note, uploadedById: user.id, uploadedByName: by, activatedByName: by, activatedAt: now }, select: { id: true, version: true } });
    });
  }

  async save(id: string, b: TemplateFieldsDto, user: AffairsUser) {
    await this.settings.assertCapability(user, CAP); const t = await this.one(id); const slots = t.slots as unknown as Slot[]; const links = this.clean(slots, b.fields);
    if (t.status === 'OLD') throw new BadRequestException(tr('students:thisIsAnEarlierVersionKeptIn'));
    if (t.status === 'DRAFT') { await this.prisma.documentTemplate.update({ where: { id }, data: { fields: links as never, addVerify: b.addVerify } }); await this.audit('AFFAIRS_TEMPLATE_LINKED', id, user.id, { type: t.type.nameAr }); return { id }; }
    this.complete(slots, links); if (t.addVerify === b.addVerify && JSON.stringify(this.clean(slots, t.fields as never)) === JSON.stringify(links)) return { id };
    const n = await this.republish(t, links, b.addVerify, b.note?.trim() || 'تعديل ربط الخانات', user); await this.audit('AFFAIRS_TEMPLATE_LINKED', n.id, user.id, { type: t.type.nameAr, version: n.version }); return { id: n.id };
  }

  private complete(slots: Slot[], links: Links) {
    const left = this.unlinked(slots, links); if (left.length) throw new BadRequestException(tr('students:fieldsNotLinkedYetV0V1Choose', { v0: left.slice(0, 5).map((s) => `«${trTerm(s.label)}»`).join(tr('common:listSeparator')), v1: left.length > 5 ? tr('students:andV0More', { v0: left.length - 5 }) : '' }));
  }

  async activate(id: string, note: string | undefined, user: AffairsUser) {
    await this.settings.assertCapability(user, CAP); const t = await this.one(id); this.complete(t.slots as unknown as Slot[], t.fields as unknown as Links); if (t.status === 'ACTIVE') return { id };
    let out = { id, version: null as number | null };
    if (t.status === 'OLD') out = await this.republish(t, t.fields as unknown as Links, t.addVerify, note?.trim() || `استعمال النسخة ${t.version} من جديد`, user);
    else {
      const by = await this.who(user.id); const now = new Date();
      await this.prisma.$transaction(async (tx) => {
        await this.lock(tx, t.typeId); await tx.documentTemplate.updateMany({ where: { typeId: t.typeId, status: 'ACTIVE' }, data: { status: 'OLD', stoppedAt: now } }); out.version = await this.nextVersion(tx, t.typeId);
        if (!(await tx.documentTemplate.updateMany({ where: { id, status: 'DRAFT' }, data: { status: 'ACTIVE', activatedAt: now, activatedByName: by, version: out.version, note: note?.trim() || null } })).count) throw new ConflictException(tr('students:theTemplateHasJustChangedOpenIt2'));
      });
    }
    await this.audit('AFFAIRS_TEMPLATE_ACTIVATED', out.id, user.id, { type: t.type.nameAr, fileName: t.fileName, version: out.version }); return { id: out.id };
  }

  // العودة إلى القالب الموحد للموقع: يبقى الملف في السجل ويمكن استعماله من جديد.
  async stop(id: string, user: AffairsUser) {
    await this.settings.assertCapability(user, CAP); const t = await this.one(id); if (t.status !== 'ACTIVE') throw new BadRequestException(tr('students:thisTemplateIsNotCurrentlyInUse'));
    if (!t.type.bodyTemplate.trim()) throw new BadRequestException(tr('students:thereIsNoStandardTemplateTextFor'));
    await this.prisma.documentTemplate.update({ where: { id }, data: { status: 'OLD', stoppedAt: new Date() } }); await this.audit('AFFAIRS_TEMPLATE_STOPPED', id, user.id, { type: t.type.nameAr }); return { ok: true };
  }

  async file(id: string, user: AffairsUser) { await this.settings.assertCapability(user, CAP); const t = await this.one(id); return { fileName: t.fileName, data: t.data }; }

  // معاينة ببيانات مثال، أو ببيانات طالب حقيقي عند كتابة رقمه الجامعي.
  async preview(id: string, b: TemplateFieldsDto, user: AffairsUser) {
    await this.settings.assertCapability(user, CAP); const t = await this.one(id); const slots = t.slots as unknown as Slot[]; const links = this.clean(slots, b.fields); const sample = sampleData(links, slots); const no = b.universityId?.trim(); const w = { ...sample, links, addVerify: b.addVerify };
    if (no) {
      const s = await this.prisma.student.findUnique({ where: { universityId: no } }); if (!s) throw new NotFoundException(tr('common:thereIsNoStudentWithThisUniversity')); const need = keysOf(links);
      Object.assign(w, await collect(this.prisma as never, s, need, { issuingBody: t.type.issuingBody, number: sample.values.number, code: sample.values.code, requestNumber: sample.values.requestNumber, requestSubject: sample.values.requestSubject, issuedBy: sample.values.issuedBy, now: new Date() }));
    }
    return { data: await buildWord(t.data, w, sample.values.number, sample.values.code), missing: no ? missingOf(keysOf(links), w.values, w.rows) : [] };
  }

}
