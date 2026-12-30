import { tr, trLater } from '../i18n/index.js';
import { BadRequestException, ConflictException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import type { Prisma } from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';
import type { AffairsUser } from './affairs.service.js';
import { AffairsSettingsService } from './affairs-settings.service.js';
import { audit, loadRequestForAction } from './affairs-access.js';
import { notifyUsers } from './affairs-notifications.js';
import { CODE_PATTERN, ISSUABLE_REQUEST_STATUSES, documentNumber, generateVerificationCode, maskName, renderTemplate, slotsOf } from './affairs-documents.rules.js';
import { STATUS_TEXT, buildWord, collect, keysOf, missingOf, studentName, type WordPayload } from './document-data.js';
import type { Links, Slot } from './document-docx.js';
import { answersFor, type FormData } from './service-form.js';
import { CreateDocumentTypeDto, ListDocumentsQueryDto, UpdateDocumentTypeDto } from './dto/affairs.dto.js';

const PAGE_SIZE = 20;

@Injectable()
export class AffairsDocumentsService {
  constructor(private readonly prisma: PrismaService, private readonly settings: AffairsSettingsService) {}

  // ---------- document types (wording of each document) ----------
  listTypes() {
    return this.prisma.documentType.findMany({ orderBy: [{ createdAt: 'asc' }, { nameAr: 'asc' }] });
  }

  async createType(dto: CreateDocumentTypeDto, user: AffairsUser) {
    await this.settings.assertCapability(user, 'capManageDocumentTemplates');
    const code = dto.code ?? `DOC_${generateVerificationCode().slice(0, 8)}`;
    if (await this.prisma.documentType.findUnique({ where: { code } })) throw new ConflictException(tr('students:thisDocumentTypeCodeIsAlreadyUsed'));
    this.checkText(dto.bodyTemplate);
    const created = await this.prisma.documentType.create({
      data: {
        code, nameAr: dto.nameAr.trim(), titleAr: dto.titleAr.trim(), issuingBody: dto.issuingBody.trim(), bodyTemplate: dto.bodyTemplate?.trim() ?? '',
        footerNote: dto.footerNote?.trim() || null, includesResults: dto.includesResults ?? false,
      },
    });
    await this.prisma.auditLog.create({ data: { action: 'AFFAIRS_DOCUMENT_TYPE_CREATED', entity: 'DocumentType', entityId: created.id, userId: user.id, details: JSON.stringify({ code: created.code }) } });
    return created;
  }

  // الخانة المكتوبة خطأً في النص كانت ستُحذف بصمت من الوثيقة.
  private checkText(text?: string) {
    const bad = slotsOf(text ?? '').filter((x) => !x.key).map((x) => `«${x.name}»`); if (bad.length) throw new BadRequestException(tr('students:unknownFieldsInTheTextV0Choose', { v0: bad.join(tr('common:listSeparator')) }));
  }

  async updateType(id: string, dto: UpdateDocumentTypeDto, user: AffairsUser) {
    await this.settings.assertCapability(user, 'capManageDocumentTemplates');
    this.checkText(dto.bodyTemplate);
    if (!(await this.prisma.documentType.findUnique({ where: { id } }))) throw new NotFoundException(tr('students:theDocumentTypeDoesNotExist'));
    const data: Record<string, unknown> = {};
    for (const key of ['nameAr', 'titleAr', 'issuingBody', 'bodyTemplate'] as const) if (dto[key] !== undefined) data[key] = dto[key]!.trim();
    if (dto.footerNote !== undefined) data.footerNote = dto.footerNote.trim() || null;
    if (dto.includesResults !== undefined) data.includesResults = dto.includesResults;
    if (dto.isActive !== undefined) data.isActive = dto.isActive;
    const updated = await this.prisma.documentType.update({ where: { id }, data });
    await this.prisma.auditLog.create({ data: { action: 'AFFAIRS_DOCUMENT_TYPE_UPDATED', entity: 'DocumentType', entityId: id, userId: user.id, details: JSON.stringify({ fields: Object.keys(data) }) } });
    return updated;
  }

  // ---------- issuing ----------
  // ما يلزم قبل الإصدار: ما يكتبه الموظف بيده، وما ينقص ملف الطالب.
  async form(requestId: string, user: AffairsUser) {
    const p = await this.prepare(this.prisma as never, requestId, user, 'يُحدَّد عند الإصدار', '', new Date());
    return { typeName: p.type.nameAr, word: Boolean(p.template), missing: missingOf(p.need, p.data.values, p.data.rows), manual: p.slots.filter((s) => ['manual', 'student'].includes(p.links[s.id]?.source)).map((s) => ({ id: s.id, label: p.links[s.id].label || s.label, context: s.context, byStudent: p.links[s.id].source === 'student', value: p.answers[s.id] ?? '' })) };
  }

  async preview(requestId: string, manual: Record<string, string> | undefined, user: AffairsUser) {
    const code = 'A'.repeat(16); const p = await this.prepare(this.prisma as never, requestId, user, 'يُحدَّد عند الإصدار', code, new Date(), true); if (!p.template) throw new BadRequestException(tr('students:previewIsAvailableForDocumentsIssuedFrom'));
    return buildWord(p.template.data, { links: p.links, ...p.data, manual: this.manualOf(p, manual), addVerify: p.ready && p.template.addVerify }, 'يُحدَّد عند الإصدار', code);
  }

  // ما كتبه الموظف، وإلا فما عبّأه الطالب في طلبه.
  private manualOf(p: { slots: Slot[]; links: Links; answers: Record<string, string> }, given?: Record<string, string>) { return Object.fromEntries(p.slots.filter((s) => ['manual', 'student'].includes(p.links[s.id]?.source)).map((s) => [s.id, String(given?.[s.id] ?? p.answers[s.id] ?? '').trim().slice(0, 1000)])); }

  // الطلب ونوع الوثيقة وقالبها وقيم خاناتها. تُستعمل للنموذج والمعاينة والإصدار، فلا يختلف المعروض عن الصادر.
  private async prepare(tx: Prisma.TransactionClient, requestId: string, user: AffairsUser, number: string, code: string, now: Date, draft = false) {
    await this.settings.assertCapability(user, 'capIssueDocuments');
    await loadRequestForAction(tx as never, requestId, user);
    const request = await tx.studentRequest.findUnique({ where: { id: requestId }, include: { student: true, service: { include: { documentType: true } } } });
    if (!request) throw new NotFoundException(tr('common:theRequestDoesNotExist'));
    const type = request.service.documentType;
    if (!type || !type.isActive) throw new BadRequestException(tr('students:thisServiceIsNotLinkedToAn'));
    // معاينة النموذج المعبّأ متاحة أثناء دراسة الطلب؛ الإصدار بعد قبوله فقط.
    const ready = ISSUABLE_REQUEST_STATUSES.includes(request.status);
    if (!ready && !draft) throw new BadRequestException(tr('students:theDocumentIsIssuedAfterTheRequest'));
    if (!draft && (await tx.issuedDocument.count({ where: { requestId, status: 'ACTIVE' } })) > 0) throw new ConflictException(tr('students:anActiveDocumentHasAlreadyBeenIssued'));
    const template = await tx.documentTemplate.findFirst({ where: { typeId: type.id, status: 'ACTIVE' } });
    if (!template && !type.bodyTemplate.trim()) throw new BadRequestException(tr('students:noTemplateHasBeenApprovedForThis'));
    const links = (template?.fields ?? {}) as unknown as Links; const need = template ? keysOf(links) : new Set(slotsOf(type.bodyTemplate).map((x) => x.key ?? ''));
    const issuer = await tx.user.findUnique({ where: { id: user.id }, select: { displayName: true, username: true, email: true } });
    const issuedBy = issuer ? issuer.displayName || issuer.username || issuer.email : null;
    // الكلية والقسم والبرنامج تُحفظ دائماً في لقطة الوثيقة.
    const data = await collect(tx, request.student, new Set([...need, 'college', 'department', 'program']), { issuingBody: type.issuingBody, number, code, requestNumber: request.number, requestSubject: request.subject ?? request.service.nameAr ?? null, issuedBy, now });
    const slots = (template?.slots ?? []) as unknown as Slot[];
    return { request, type, template, links, slots, answers: template ? answersFor(slots, links, template.id, request.formData as unknown as FormData | null) : {}, need, data, issuedBy, ready };
  }

  // A document is issued from a request that was accepted or completed, by the assigned staff member or a system admin.
  async issue(requestId: string, user: AffairsUser, manual?: Record<string, string>) {
    return this.prisma.$transaction(async (tx) => {
      const now = new Date(); const code = generateVerificationCode();
      const p = await this.prepare(tx, requestId, user, '', code, now); const { request, type, template, links, data, issuedBy } = p;
      const s = request.student; const v = data.values;
      const dateText = new Intl.DateTimeFormat('ar-SY-u-nu-latn', { dateStyle: 'long' }).format(now);
      const info = {
        studentName: studentName(s), universityId: s.universityId, college: v.college || null, department: v.department || null,
        program: v.program || null, status: STATUS_TEXT[s.status] ?? s.status, date: dateText,
      };

      let results: unknown[] | undefined;
      if (type.includesResults && !template) {
        const rows = await tx.courseResult.findMany({
          where: { studentId: s.id }, orderBy: [{ createdAt: 'asc' }],
          include: { course: { select: { code: true, nameAr: true, credits: true } }, semester: { select: { nameAr: true } } },
        });
        results = rows.map((r) => ({ semester: r.semester.nameAr, code: r.course.code, name: r.course.nameAr, credits: r.course.credits, score: r.score.toString(), grade: r.gradeLabel, passed: r.passed }));
      }

      const counter = await tx.documentCounter.upsert({ where: { year: now.getFullYear() }, create: { year: now.getFullYear(), last: 1 }, update: { last: { increment: 1 } } });
      const number = documentNumber(now.getFullYear(), counter.last);
      const payload = {
        type: { nameAr: type.nameAr, titleAr: type.titleAr, issuingBody: type.issuingBody, footerNote: type.footerNote },
        student: info, body: template ? '' : renderTemplate(type.bodyTemplate, { ...v, ...info, number }), results: results ?? null, issuedDate: dateText,
        issuedBy, requestNumber: request.number,
        // لقطة كاملة: تعديل القالب أو ملف الطالب لاحقاً لا يغيّر الوثيقة الصادرة.
        ...(template ? { word: { links, values: { ...v, ...('number' in v ? { number } : {}) }, rows: data.rows, manual: this.manualOf(p, manual), addVerify: template.addVerify } satisfies WordPayload } : {}),
      };
      const doc = await tx.issuedDocument.create({
        data: { number, verificationCode: code, typeId: type.id, templateId: template?.id ?? null, studentId: s.id, requestId, payload: payload as never, issuedByUserId: user.id, issuedAt: now },
        select: { id: true, number: true, verificationCode: true, status: true, issuedAt: true },
      });
      await tx.studentRequestEvent.create({ data: { requestId, type: 'DOCUMENT_ISSUED', note: `صدرت الوثيقة ${number} (${type.nameAr})`, visibleToStudent: true, actorUserId: user.id, staffId: request.assignedStaffId } });
      await audit(tx, 'AFFAIRS_DOCUMENT_ISSUED', requestId, user.id, { number: request.number, documentId: doc.id, documentNumber: number, type: type.code });
      await notifyUsers(tx, [s.userId], { kind: 'DOCUMENT_ISSUED', title: trLater('students:yourDocumentHasBeenIssued'), body: trLater('students:namearNumberNumberRequestNumber2', { nameAr: type.nameAr, number, number2: request.number }), requestId });

      // A document-only service is finished once its document is issued.
      if (request.status === 'ACCEPTED' && request.service.outcome === 'DOCUMENT') {
        await tx.studentRequest.update({ where: { id: requestId }, data: { status: 'COMPLETED', closedAt: now } });
        await tx.studentRequestEvent.create({ data: { requestId, type: 'STATUS_CHANGED', fromStatus: 'ACCEPTED', toStatus: 'COMPLETED', note: 'صدرت الوثيقة المطلوبة', visibleToStudent: true, actorUserId: user.id, staffId: request.assignedStaffId } });
      }
      return doc;
    });
  }

  // ---------- reading ----------
  private async docRow(id: string) {
    return this.prisma.issuedDocument.findUnique({
      where: { id },
      include: { student: { select: { id: true, userId: true, universityId: true } }, type: { select: { nameAr: true } } },
    });
  }

  async get(id: string, user: AffairsUser) {
    const doc = await this.docRow(id);
    if (!doc || (user.role === 'STUDENT' && doc.student.userId !== user.id)) throw new NotFoundException(tr('common:theDocumentDoesNotExist'));
    const { word, ...payload } = doc.payload as Record<string, unknown>;
    return {
      id: doc.id, number: doc.number, verificationCode: doc.verificationCode, status: doc.status, issuedAt: doc.issuedAt, typeName: doc.type.nameAr, payload, word: Boolean(word),
      revokedAt: doc.revokedAt, revokedReason: user.role === 'STUDENT' ? null : doc.revokedReason, requestId: doc.requestId, studentId: doc.student.id,
    };
  }

  // ملف Word للوثيقة الصادرة، يُبنى من قالبها ولقطة بياناتها.
  async wordFile(id: string, user: AffairsUser) {
    const doc = await this.prisma.issuedDocument.findUnique({ where: { id }, include: { template: { select: { data: true } }, student: { select: { userId: true } } } });
    if (!doc || (user.role === 'STUDENT' && doc.student.userId !== user.id)) throw new NotFoundException(tr('common:theDocumentDoesNotExist'));
    const word = (doc.payload as { word?: WordPayload }).word; if (!word || !doc.template) throw new BadRequestException(tr('students:thisDocumentWasNotIssuedFromA'));
    return { fileName: `${doc.number}.docx`, data: await buildWord(doc.template.data, word, doc.number, doc.verificationCode) };
  }

  async list(query: ListDocumentsQueryDto) {
    const page = query.page ?? 1;
    const term = query.search?.trim();
    const where = {
      ...(query.status ? { status: query.status as 'ACTIVE' } : {}),
      ...(term ? { OR: [
        { number: { contains: term, mode: 'insensitive' as const } },
        { student: { universityId: { contains: term, mode: 'insensitive' as const } } },
        { student: { fullName: { contains: term, mode: 'insensitive' as const } } },
        { student: { firstName: { contains: term, mode: 'insensitive' as const } } },
        { student: { familyName: { contains: term, mode: 'insensitive' as const } } },
      ] } : {}),
    };
    const [total, rows] = await Promise.all([
      this.prisma.issuedDocument.count({ where }),
      this.prisma.issuedDocument.findMany({
        where, orderBy: { issuedAt: 'desc' }, skip: (page - 1) * PAGE_SIZE, take: PAGE_SIZE,
        include: { type: { select: { nameAr: true } }, student: { select: { universityId: true, fullName: true, firstName: true, middleName: true, familyName: true } }, request: { select: { number: true } } },
      }),
    ]);
    return {
      total, page, pageSize: PAGE_SIZE,
      items: rows.map((d) => ({ id: d.id, number: d.number, typeName: d.type.nameAr, status: d.status, issuedAt: d.issuedAt, revokedAt: d.revokedAt, revokedReason: d.revokedReason, studentName: studentName(d.student), universityId: d.student.universityId, requestNumber: d.request?.number ?? null, requestId: d.requestId })),
    };
  }

  async ofStudent(studentId: string) {
    const rows = await this.prisma.issuedDocument.findMany({ where: { studentId }, orderBy: { issuedAt: 'desc' }, include: { type: { select: { nameAr: true } } } });
    return rows.map((d) => ({ id: d.id, number: d.number, typeName: d.type.nameAr, status: d.status, issuedAt: d.issuedAt, revokedAt: d.revokedAt, revokedReason: d.revokedReason }));
  }

  async mine(user: AffairsUser) {
    const student = await this.prisma.student.findUnique({ where: { userId: user.id }, select: { id: true } });
    if (!student) throw new ForbiddenException(tr('students:yourAccountIsNotLinkedToA'));
    return (await this.ofStudent(student.id)).map((d) => ({ ...d, revokedReason: undefined }));
  }

  // ---------- revoking (never deleted) ----------
  // Allowed for a system admin or the person who issued the document.
  async revoke(id: string, reason: string, user: AffairsUser) {
    const why = (reason ?? '').trim();
    if (!why) throw new BadRequestException(tr('common:aCancellationReasonIsRequired'));
    await this.settings.assertCapability(user, 'capRevokeOwnDocuments');
    return this.prisma.$transaction(async (tx) => {
      const doc = await tx.issuedDocument.findUnique({ where: { id }, include: { student: { select: { userId: true } } } });
      if (!doc) throw new NotFoundException(tr('common:theDocumentDoesNotExist'));
      if (user.role !== 'SYSTEM_ADMIN' && doc.issuedByUserId !== user.id) throw new ForbiddenException(tr('students:youDoNotHavePermissionToCancel'));
      if (doc.status === 'REVOKED') throw new BadRequestException(tr('students:theDocumentHasAlreadyBeenCancelled'));
      await tx.issuedDocument.update({ where: { id }, data: { status: 'REVOKED', revokedAt: new Date(), revokedReason: why, revokedByUserId: user.id } });
      if (doc.requestId) {
        await tx.studentRequestEvent.create({ data: { requestId: doc.requestId, type: 'DOCUMENT_REVOKED', note: `أُلغيت الوثيقة ${doc.number}`, visibleToStudent: true, actorUserId: user.id } });
        await tx.studentRequestEvent.create({ data: { requestId: doc.requestId, type: 'DOCUMENT_REVOKED', note: `سبب إلغاء ${doc.number}: ${why}`, visibleToStudent: false, actorUserId: user.id } });
      }
      await audit(tx, 'AFFAIRS_DOCUMENT_REVOKED', doc.requestId ?? doc.id, user.id, { documentId: id, documentNumber: doc.number, reason: why });
      await notifyUsers(tx, [doc.student?.userId], { kind: 'DOCUMENT_REVOKED', title: trLater('students:aDocumentWasCancelled'), body: trLater('students:documentNumberNumber', { number: doc.number }), requestId: doc.requestId });
      return { ok: true };
    });
  }

  // ---------- public check (no login): the least data needed ----------
  async verify(code: string) {
    if (!CODE_PATTERN.test(code ?? '')) return { status: 'NOT_FOUND' as const };
    const doc = await this.prisma.issuedDocument.findUnique({
      where: { verificationCode: code },
      include: { type: { select: { nameAr: true, issuingBody: true } }, student: { select: { fullName: true, firstName: true, middleName: true, familyName: true } } },
    });
    if (!doc) return { status: 'NOT_FOUND' as const };
    return {
      status: doc.status === 'ACTIVE' ? ('VALID' as const) : ('REVOKED' as const),
      number: doc.number, typeName: doc.type.nameAr, issuingBody: doc.type.issuingBody, issuedAt: doc.issuedAt,
      studentName: maskName(studentName(doc.student)), revokedAt: doc.status === 'REVOKED' ? doc.revokedAt : null,
    };
  }
}
