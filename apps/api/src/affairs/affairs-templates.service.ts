import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';
import type { AffairsUser } from './affairs.service.js';
import type { UploadedBinary } from './affairs-attachments.service.js';
import { AffairsSettingsService } from './affairs-settings.service.js';
import { readTemplate, suggestLinks, type Links, type Slot } from './document-docx.js';
import { SOURCE, SOURCES } from './document-sources.js';
import { buildWord, collect, keysOf, missingOf, sampleData } from './document-data.js';

const CAP = 'capManageDocumentTemplates';
const fromLatin1 = (n: string) => { const u = Buffer.from(n, 'latin1').toString('utf8'); return (u.includes('\uFFFD') ? n : u).replace(/[\\/:*?"<>|\u0000-\u001f]/g, '_').slice(0, 150); };
const LIGHT = { id: true, typeId: true, fileName: true, status: true, addVerify: true, slots: true, fields: true, uploadedByName: true, createdAt: true, activatedAt: true } as const;

// قوالب Word المعتمدة: رفع، ربط كل خانة بمصدر بياناتها، معاينة، ثم اعتماد. الوثائق الصادرة سابقاً لا تتغير.
@Injectable()
export class AffairsTemplatesService {
  constructor(private readonly prisma: PrismaService, private readonly settings: AffairsSettingsService) {}

  private audit(action: string, entityId: string, userId: string, details: unknown) { return this.prisma.auditLog.create({ data: { action, entity: 'DocumentTemplate', entityId, userId, details: JSON.stringify(details) } }); }
  private async one(id: string) { const t = await this.prisma.documentTemplate.findUnique({ where: { id }, include: { type: true } }); if (!t) throw new NotFoundException('القالب غير موجود.'); return t; }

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

  async upload(typeId: string, file: UploadedBinary | undefined, user: AffairsUser) {
    await this.settings.assertCapability(user, CAP); if (!file?.buffer?.length) throw new BadRequestException('اختر ملف Word.');
    if (!(await this.prisma.documentType.findUnique({ where: { id: typeId }, select: { id: true } }))) throw new NotFoundException('نوع الوثيقة غير موجود.');
    let slots: Slot[]; try { slots = readTemplate(file.buffer); } catch (e) { throw new BadRequestException((e as Error).message); }
    if (!slots.length) throw new BadRequestException('لم نجد في الملف أي خانة. ضع في مكان كل معلومة نقاطاً ‎(.........) أو اسمها بين قوسين مزدوجين مثل {{اسم الطالب}} ثم ارفعه من جديد.');
    if (slots.length > 200) throw new BadRequestException('الملف فيه أكثر من 200 خانة. راجعه وارفعه من جديد.');
    // الربط السابق للنوع نفسه يُستعاد للخانات المسماة بالاسم ذاته.
    const last = await this.prisma.documentTemplate.findFirst({ where: { typeId }, orderBy: { createdAt: 'desc' }, select: { fields: true, addVerify: true } }); const old = (last?.fields ?? {}) as unknown as Links; const links = suggestLinks(slots);
    for (const s of slots) if (s.kind === 'NAMED' && old[s.id]) links[s.id] = old[s.id];
    const who = await this.prisma.user.findUnique({ where: { id: user.id }, select: { displayName: true, username: true } });
    const t = await this.prisma.$transaction(async (tx) => {
      // مسودة واحدة لكل نوع: الجديدة تحل مكان التي لم تُعتمد.
      await tx.documentTemplate.deleteMany({ where: { typeId, status: 'DRAFT' } });
      return tx.documentTemplate.create({ data: { typeId, fileName: fromLatin1(file.originalname ?? 'template.docx'), data: new Uint8Array(file.buffer), slots: slots as never, fields: links as never, addVerify: last?.addVerify ?? true, uploadedById: user.id, uploadedByName: who?.displayName || who?.username || null }, select: { id: true, fileName: true } });
    });
    await this.audit('AFFAIRS_TEMPLATE_UPLOADED', t.id, user.id, { fileName: t.fileName }); return { id: t.id };
  }

  // لا يُقبل إلا مصدر معروف لخانة موجودة في الملف.
  private clean(slots: Slot[], input: Record<string, { source: string; text?: string }>): Links {
    const out: Links = {};
    for (const s of slots) {
      const f = input?.[s.id]; if (!f?.source) continue; if (!SOURCE.has(f.source)) throw new BadRequestException(`مصدر غير معروف للخانة «${s.label}».`);
      const text = f.source === 'fixed' ? String(f.text ?? '').trim().slice(0, 1000) : undefined; if (f.source === 'fixed' && !text) throw new BadRequestException(`اكتب النص الثابت للخانة «${s.label}».`);
      out[s.id] = text ? { source: f.source, text } : { source: f.source };
    }
    return out;
  }

  async save(id: string, b: { fields: Record<string, { source: string; text?: string }>; addVerify: boolean }, user: AffairsUser) {
    await this.settings.assertCapability(user, CAP); const t = await this.one(id); const slots = t.slots as unknown as Slot[]; const links = this.clean(slots, b.fields);
    if (t.status === 'ACTIVE') this.complete(slots, links);
    await this.prisma.documentTemplate.update({ where: { id }, data: { fields: links as never, addVerify: b.addVerify } }); await this.audit('AFFAIRS_TEMPLATE_LINKED', id, user.id, { type: t.type.nameAr }); return { ok: true };
  }

  private complete(slots: Slot[], links: Links) {
    const left = this.unlinked(slots, links); if (left.length) throw new BadRequestException(`خانات لم تُربط بعد: ${left.slice(0, 5).map((s) => `«${s.label}»`).join('، ')}${left.length > 5 ? ` و${left.length - 5} غيرها` : ''}. اختر مصدرها أو «يُترك فارغاً».`);
  }

  async activate(id: string, user: AffairsUser) {
    await this.settings.assertCapability(user, CAP); const t = await this.one(id); this.complete(t.slots as unknown as Slot[], t.fields as unknown as Links);
    await this.prisma.$transaction([
      this.prisma.documentTemplate.updateMany({ where: { typeId: t.typeId, status: 'ACTIVE', id: { not: id } }, data: { status: 'OLD' } }),
      this.prisma.documentTemplate.update({ where: { id }, data: { status: 'ACTIVE', activatedAt: new Date() } }),
    ]);
    await this.audit('AFFAIRS_TEMPLATE_ACTIVATED', id, user.id, { type: t.type.nameAr, fileName: t.fileName }); return { ok: true };
  }

  // العودة إلى القالب الموحد للموقع: يبقى الملف في السجل ويمكن استعماله من جديد.
  async stop(id: string, user: AffairsUser) {
    await this.settings.assertCapability(user, CAP); const t = await this.one(id); if (t.status !== 'ACTIVE') throw new BadRequestException('هذا القالب غير مستعمل حالياً.');
    if (!t.type.bodyTemplate.trim()) throw new BadRequestException('لا يوجد نص للقالب الموحد لهذا النوع. اكتب نصه أولاً من «تعديل»، أو أوقف النوع نفسه.');
    await this.prisma.documentTemplate.update({ where: { id }, data: { status: 'OLD' } }); await this.audit('AFFAIRS_TEMPLATE_STOPPED', id, user.id, { type: t.type.nameAr }); return { ok: true };
  }

  async file(id: string, user: AffairsUser) { await this.settings.assertCapability(user, CAP); const t = await this.one(id); return { fileName: t.fileName, data: t.data }; }

  // معاينة ببيانات مثال، أو ببيانات طالب حقيقي عند كتابة رقمه الجامعي.
  async preview(id: string, b: { fields: Record<string, { source: string; text?: string }>; addVerify: boolean; universityId?: string }, user: AffairsUser) {
    await this.settings.assertCapability(user, CAP); const t = await this.one(id); const slots = t.slots as unknown as Slot[]; const links = this.clean(slots, b.fields); const sample = sampleData(links, slots); const no = b.universityId?.trim(); const w = { ...sample, links, addVerify: b.addVerify };
    if (no) {
      const s = await this.prisma.student.findUnique({ where: { universityId: no } }); if (!s) throw new NotFoundException('لا يوجد طالب بهذا الرقم الجامعي.'); const need = keysOf(links);
      Object.assign(w, await collect(this.prisma as never, s, need, { issuingBody: t.type.issuingBody, number: sample.values.number, code: sample.values.code, requestNumber: sample.values.requestNumber, requestSubject: sample.values.requestSubject, issuedBy: sample.values.issuedBy, now: new Date() }));
    }
    return { data: await buildWord(t.data, w, sample.values.number, sample.values.code), missing: no ? missingOf(keysOf(links), w.values, w.rows) : [] };
  }

}
