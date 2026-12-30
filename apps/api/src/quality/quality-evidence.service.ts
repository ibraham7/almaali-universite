import { tr, trLater } from '../i18n/index.js';
import { BadRequestException, ConflictException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';
import type { Prisma } from '../generated/prisma/client.js';
import type { Actor } from '../access-control/access-control.service.js';
import { detect, MAX_BYTES, safe } from '../finance/finance-attachment.service.js';
import { day, need, text } from '../hr/hr-core.service.js';
import type { UploadedBinary } from '../site/site-media.service.js';
import { EDITABLE } from './quality-calc.js';
import { K, LINK, OFFICE, QualityCoreService, type Body } from './quality-core.service.js';

export const DOC_CATEGORIES: Record<string, string> = { POLICY: 'سياسات ولوائح', PLAN: 'خطط', REPORT: 'تقارير', MINUTES: 'محاضر وقرارات', STATS: 'إحصاءات وبيانات', EVIDENCE: 'أدلة تنفيذ', OTHER: 'أخرى' };
export const DOC_STATUS = ['PENDING', 'REVIEWED', 'APPROVED', 'REJECTED'];
const PAGE = 25; const META = { id: true, documentId: true, version: true, fileName: true, mimeType: true, sizeBytes: true, note: true, status: true, uploadedByName: true, createdAt: true, reviewedById: true, reviewedByName: true, reviewedAt: true, approvedByName: true, approvedAt: true, decisionNote: true } as const;

// الأدلة والوثائق: إصدارات متتابعة، ولكل إصدار مراجعة ثم اعتماد من شخصين مختلفين. لا يُستبدل إصدار سابق.
@Injectable()
export class QualityEvidenceService {
  constructor(private readonly prisma: PrismaService, private readonly core: QualityCoreService) {}

  private async access(a: Actor, d: { unitId: string | null; actionId: string | null }) {
    const keys = await this.core.keys(a); const unit = d.unitId ? await this.prisma.qaUnit.findUnique({ where: { id: d.unitId } }) : null;
    const owner = d.actionId ? (await this.prisma.qaAction.count({ where: { id: d.actionId, ownerId: a.id } })) > 0 : false;
    return { keys, unit, side: unit ? this.core.sideOf(a, unit) : null, owner, office: OFFICE.some((k) => keys.has(k)) };
  }
  private async document(id: string) { const d = await this.prisma.qaDocument.findUnique({ where: { id } }); if (!d) throw new NotFoundException(tr('common:theDocumentDoesNotExist')); return d; }
  private async assertAssessment(id: string) { const x = await this.prisma.qaAssessment.findUnique({ where: { id }, include: { cycle: true, unit: true } }); if (!x) throw new NotFoundException(tr('quality:theAssessmentDoesNotExist')); return x; }

  // من يرفع: مسؤول الجودة لتقييم وحدته أثناء الاستكمال، والمكتب والوحدة لبقية الوثائق.
  private async mayWrite(a: Actor, d: { unitId: string | null; assessmentId: string | null; actionId: string | null }) {
    const { keys, side, owner } = await this.access(a, d);
    if (d.assessmentId) {
      const x = await this.assertAssessment(d.assessmentId); if (side !== 'OFFICER') throw new ForbiddenException(tr('quality:assessmentEvidenceIsUploadedByTheUnits'));
      if (x.cycle.status !== 'LAUNCHED' || !EDITABLE.includes(x.status)) throw new ConflictException(tr('quality:theAssessmentIsNotBeingCompletedSo')); return;
    }
    if (d.actionId && (owner || side || keys.has(K.improve))) return;
    if (side || [K.review, K.cycles, K.standards, K.improve].some((k) => keys.has(k))) return; throw new ForbiddenException(tr('quality:youDoNotHavePermissionToUpload'));
  }
  private file(f: UploadedBinary | undefined) {
    if (!f?.buffer?.length) throw new BadRequestException(tr('common:chooseAFile')); if (f.buffer.length > MAX_BYTES) throw new BadRequestException(tr('common:theFileIsLargerThan8Mb'));
    const k = detect(f); if (!k) throw new BadRequestException(tr('common:fileTypeNotAllowedPdfImageWord')); return { fileName: safe(f.originalname, k.ext), mimeType: k.mime, sizeBytes: f.buffer.length, data: new Uint8Array(f.buffer) };
  }

  async upload(a: Actor, f: UploadedBinary | undefined, b: Body) {
    const file = this.file(f); let unitId = text(b.unitId, 60); const assessmentId = text(b.assessmentId, 60); const requirementId = text(b.requirementId, 60); const actionId = text(b.actionId, 60);
    if (assessmentId) { const x = await this.assertAssessment(assessmentId); unitId = x.unitId; if (!requirementId || !(await this.prisma.qaRequirement.count({ where: { id: requirementId, cycleId: x.cycleId } }))) throw new BadRequestException(tr('quality:setTheRequirement')); }
    else if (actionId) { const act = await this.prisma.qaAction.findUnique({ where: { id: actionId }, include: { finding: true } }); if (!act) throw new NotFoundException(tr('common:theActionDoesNotExist')); unitId = act.finding.unitId; }
    else if (unitId) await this.core.unit(unitId);
    await this.mayWrite(a, { unitId, assessmentId, actionId }); const by = await this.core.nameOf(a.id); const category = Object.hasOwn(DOC_CATEGORIES, String(b.category)) ? String(b.category) : 'EVIDENCE';
    const title = text(b.title, 200) ?? file.fileName.replace(/\.[^.]*$/, '');
    return this.prisma.$transaction(async (tx) => {
      const d = await tx.qaDocument.create({ data: { number: await this.core.number(tx, 'qaDocument', 'QD'), title, category, unitId, assessmentId, requirementId: assessmentId ? requirementId : null, actionId: assessmentId ? null : actionId, createdById: a.id, versions: { create: { version: 1, ...file, note: text(b.note, 500), uploadedByName: by } } } });
      await this.core.log(tx, a, 'QA_DOCUMENT_ADDED', 'QaDocument', d.id, { number: d.number, title }); return { id: d.id, number: d.number };
    });
  }
  async addVersion(a: Actor, id: string, f: UploadedBinary | undefined, b: Body) {
    const d = await this.document(id); await this.mayWrite(a, d); const file = this.file(f); const note = need(b.note, 'سبب الإصدار الجديد', 500); const by = await this.core.nameOf(a.id);
    return this.prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT 1 FROM "QaDocument" WHERE id = ${id} FOR UPDATE`; const last = await tx.qaDocumentVersion.aggregate({ where: { documentId: id }, _max: { version: true } }); const version = (last._max.version ?? 0) + 1;
      await tx.qaDocumentVersion.create({ data: { documentId: id, version, ...file, note, uploadedByName: by } }); await tx.qaDocument.update({ where: { id }, data: { status: 'PENDING' } });
      await this.core.log(tx, a, 'QA_DOCUMENT_VERSION', 'QaDocument', id, { number: d.number, title: d.title, 'الإصدار': version, 'السبب': note }); return { version };
    });
  }
  async remove(a: Actor, id: string) {
    const d = await this.document(id); await this.mayWrite(a, d); const n = await this.prisma.qaDocumentVersion.count({ where: { documentId: id } });
    if (d.status !== 'PENDING' || n > 1) throw new ConflictException(tr('quality:theDocumentHasBeenReviewedOrHas'));
    await this.prisma.$transaction(async (tx) => { await tx.qaDocumentVersion.deleteMany({ where: { documentId: id } }); if (!(await tx.qaDocument.deleteMany({ where: { id, status: 'PENDING' } })).count) throw new ConflictException(tr('quality:theDocumentStatusHasChangedRefreshThe')); await this.core.log(tx, a, 'QA_DOCUMENT_DELETED', 'QaDocument', id, { number: d.number, title: d.title }); }); return { ok: true };
  }

  async list(a: Actor, q: Record<string, string | undefined>) {
    await this.core.need(a, ...OFFICE); const page = Math.max(1, Number(q.page) || 1); const s = q.q?.trim().slice(0, 80);
    const where: Prisma.QaDocumentWhereInput = { ...(q.unit ? { unitId: q.unit } : {}), ...(DOC_STATUS.includes(q.status ?? '') ? { status: q.status } : {}), ...(q.category && Object.hasOwn(DOC_CATEGORIES, q.category) ? { category: q.category } : {}), ...(s ? { OR: [{ title: { contains: s, mode: 'insensitive' } }, { number: { contains: s } }] } : {}) };
    const [total, rows, units] = await Promise.all([this.prisma.qaDocument.count({ where }), this.prisma.qaDocument.findMany({ where, orderBy: { createdAt: 'desc' }, skip: (page - 1) * PAGE, take: PAGE, include: { versions: { orderBy: { version: 'desc' }, take: 1, select: META } } }), this.core.unitNames()]);
    const reqs = new Map((await this.prisma.qaRequirement.findMany({ where: { id: { in: rows.map((r) => r.requirementId).filter((x): x is string => !!x) } }, select: { id: true, code: true } })).map((r) => [r.id, r.code]));
    return { total, page, pages: Math.max(1, Math.ceil(total / PAGE)), rows: rows.map((d) => ({ id: d.id, number: d.number, title: d.title, category: d.category, unit: units.get(d.unitId ?? '') ?? null, requirement: reqs.get(d.requirementId ?? '') ?? null, status: d.status, version: d.versions[0]?.version ?? 0, versionId: d.versions[0]?.id ?? null, fileName: d.versions[0]?.fileName ?? '', by: d.versions[0]?.uploadedByName ?? null, on: day(d.versions[0]?.createdAt) })) };
  }
  async get(a: Actor, id: string) {
    const d = await this.document(id); const { keys, unit, side, owner, office } = await this.access(a, d); if (!office && !side && !owner) throw new ForbiddenException(tr('quality:theDocumentBelongsToAnotherUnit'));
    const versions = await this.prisma.qaDocumentVersion.findMany({ where: { documentId: id }, orderBy: { version: 'desc' }, select: META }); const last = versions[0]; const outside = !side && d.createdById !== a.id; const write = await this.mayWrite(a, d).then(() => true, () => false);
    return {
      id, number: d.number, title: d.title, category: d.category, unit: unit?.nameAr ?? null, status: d.status, versions: versions.map((v, i) => ({ id: v.id, version: v.version, fileName: v.fileName, sizeBytes: v.sizeBytes, note: v.note, status: i > 0 && ['PENDING', 'REVIEWED'].includes(v.status) ? 'SUPERSEDED' : v.status, by: v.uploadedByName, on: day(v.createdAt), reviewedBy: v.reviewedByName, reviewedOn: day(v.reviewedAt), approvedBy: v.approvedByName, approvedOn: day(v.approvedAt), decisionNote: v.decisionNote })),
      can: { version: write, remove: write && d.status === 'PENDING' && versions.length === 1, review: outside && keys.has(K.review) && d.status === 'PENDING', approve: outside && keys.has(K.approve) && d.status === 'REVIEWED' && last?.reviewedById !== a.id },
    };
  }
  async download(a: Actor, versionId: string) {
    const v = await this.prisma.qaDocumentVersion.findUnique({ where: { id: versionId }, include: { document: true } }); if (!v) throw new NotFoundException(tr('common:theFileDoesNotExist'));
    const { side, owner, office } = await this.access(a, v.document); if (!office && !side && !owner) throw new ForbiddenException(tr('quality:theDocumentBelongsToAnotherUnit')); return v;
  }
  // step: REVIEW (راجعها) ثم APPROVE (اعتمدها شخص آخر)، أو REJECT بسبب.
  async decide(a: Actor, id: string, b: Body) {
    const d = await this.document(id); const { keys, side } = await this.access(a, d); const step = String(b.step); if (!['REVIEW', 'APPROVE', 'REJECT'].includes(step)) throw new BadRequestException(tr('quality:theActionIsNotValid'));
    if (side || d.createdById === a.id) throw new ForbiddenException(tr('quality:youCannotReviewADocumentThatYou')); const last = await this.prisma.qaDocumentVersion.findFirstOrThrow({ where: { documentId: id }, orderBy: { version: 'desc' }, select: META });
    const key = d.status === 'REVIEWED' ? K.approve : K.review; const from = d.status; if (step === 'APPROVE' ? from !== 'REVIEWED' : step === 'REVIEW' ? from !== 'PENDING' : !['PENDING', 'REVIEWED'].includes(from)) throw new ConflictException(tr('quality:theDocumentStatusDoesNotAllowThis'));
    if (!keys.has(key)) throw new ForbiddenException(key === K.approve ? tr('quality:approvalIsForThoseWithApprovalPermission2') : tr('quality:reviewIsForThoseWithReviewPermission2')); if (key === K.approve && last.reviewedById === a.id) throw new ForbiddenException(tr('quality:youReviewedThisDocumentYourselfSoSomeone'));
    const note = step === 'REJECT' ? need(b.note, 'سبب الرفض', 500) : text(b.note, 500); const by = await this.core.nameOf(a.id); const now = new Date(); const to = step === 'REVIEW' ? 'REVIEWED' : step === 'APPROVE' ? 'APPROVED' : 'REJECTED';
    await this.prisma.$transaction(async (tx) => {
      if (!(await tx.qaDocumentVersion.updateMany({ where: { id: last.id, status: from }, data: { status: to, ...(key === K.review ? { reviewedById: a.id, reviewedByName: by, reviewedAt: now } : { approvedByName: by, approvedAt: now }), ...(note ? { decisionNote: note } : {}) } })).count) throw new ConflictException(tr('quality:theDocumentStatusHasChangedRefreshThe'));
      await tx.qaDocument.update({ where: { id }, data: { status: to } });
      if (step === 'REJECT') await this.core.notify(tx, [d.createdById], trLater('quality:evidenceYouUploadedWasRejected'), `${d.title}: ${note}`, d.assessmentId ? `${LINK.unit}?a=${d.assessmentId}` : LINK.unit);
      await this.core.log(tx, a, step === 'REVIEW' ? 'QA_DOCUMENT_REVIEWED' : step === 'APPROVE' ? 'QA_DOCUMENT_APPROVED' : 'QA_DOCUMENT_REJECTED', 'QaDocument', id, { number: d.number, title: d.title, 'الإصدار': last.version, ...(note ? { 'ملاحظة': note } : {}) });
    }); return { ok: true };
  }
}
