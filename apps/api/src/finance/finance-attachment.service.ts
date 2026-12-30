import { tr } from '../i18n/index.js';
import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';
import type { Actor } from '../access-control/access-control.service.js';
import { detectMedia, type UploadedBinary } from '../site/site-media.service.js';

export const MAX_BYTES = 8 * 1024 * 1024;
const MAX_PER_OWNER = 25;
export const OWNER_TYPES = ['CONTRACT', 'SUPPLIER', 'EXPENSE', 'CUSTODY', 'HR_EMPLOYEE', 'HR_LEAVE', 'HR_CONTRACT', 'LIBRARY_ITEM', 'LIBRARY_COVER', 'LETTER'] as const;
export type OwnerType = (typeof OWNER_TYPES)[number];

// الأنواع المسموحة: PDF وصور (تُعرَف من المحتوى)، وWord/Excel الحديثة (حاوية zip مع امتداد docx/xlsx).
export function detect(file: UploadedBinary) {
  const m = detectMedia(file.buffer); if (m) return m;
  const ext = file.originalname.split('.').pop()?.toLowerCase();
  const zip = file.buffer.length > 4 && file.buffer[0] === 0x50 && file.buffer[1] === 0x4b && file.buffer[2] === 0x03 && file.buffer[3] === 0x04;
  if (zip && ext === 'docx') return { mime: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', ext };
  if (zip && ext === 'xlsx') return { mime: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', ext };
  return null;
}
// multer يفك أسماء الملفات كـ latin1؛ نعيدها إلى UTF-8 كي لا تتشوه الأسماء العربية.
const fromLatin1 = (n: string) => { try { const u = Buffer.from(n, 'latin1').toString('utf8'); return u.includes('\uFFFD') ? n : u; } catch { return n; } };
export const safe = (name: string, ext: string) => `${(fromLatin1(name) || 'file').replace(/[\\/:*?"<>|\u0000-\u001f]/g, '_').replace(/\.[^.]*$/, '').trim().slice(0, 80) || 'file'}.${ext}`;

@Injectable()
export class FinanceAttachmentService {
  constructor(private readonly prisma: PrismaService) {}

  private async assertOwner(type: string, id: string) {
    if (!OWNER_TYPES.includes(type as OwnerType)) throw new BadRequestException(tr('finance:theOwnerTypeIsNotValid'));
    const pick = { where: { id }, select: { id: true } } as const;
    const found = type === 'LETTER' ? await this.prisma.letter.findUnique(pick) : type === 'LIBRARY_ITEM' || type === 'LIBRARY_COVER' ? await this.prisma.libraryItem.findUnique(pick) : type === 'HR_EMPLOYEE' ? await this.prisma.hrEmployee.findUnique(pick) : type === 'HR_LEAVE' ? await this.prisma.hrLeaveRequest.findUnique(pick) : type === 'HR_CONTRACT' ? await this.prisma.hrContract.findUnique(pick) : type === 'CONTRACT' ? await this.prisma.contract.findUnique({ where: { id }, select: { id: true } }) : type === 'EXPENSE' ? await this.prisma.expense.findUnique({ where: { id }, select: { id: true } }) : type === 'CUSTODY' ? await this.prisma.custody.findUnique({ where: { id }, select: { id: true } }) : await this.prisma.supplier.findUnique({ where: { id }, select: { id: true } });
    if (!found) throw new NotFoundException(tr('common:theItemDoesNotExist'));
  }

  list(type: string, id: string) {
    return this.prisma.attachment.findMany({ where: { ownerType: type, ownerId: id }, select: { id: true, fileName: true, mimeType: true, sizeBytes: true, uploadedByName: true, createdAt: true }, orderBy: { createdAt: 'desc' } });
  }

  async upload(actor: Actor, type: string, id: string, file: UploadedBinary | undefined) {
    await this.assertOwner(type, id);
    if (!file?.buffer?.length) throw new BadRequestException(tr('common:chooseAFile'));
    if (file.buffer.length > MAX_BYTES) throw new BadRequestException(tr('common:theFileIsLargerThan8Mb'));
    const kind = detect(file);
    if (!kind) throw new BadRequestException(tr('common:fileTypeNotAllowedPdfImageWord'));
    if ((await this.prisma.attachment.count({ where: { ownerType: type, ownerId: id } })) >= MAX_PER_OWNER) throw new BadRequestException(tr('finance:theMaximumNumberOfAttachmentsHasBeen'));
    const u = await this.prisma.user.findUnique({ where: { id: actor.id }, select: { displayName: true, email: true } }).catch(() => null);
    return this.prisma.attachment.create({ data: { ownerType: type, ownerId: id, fileName: safe(file.originalname, kind.ext), mimeType: kind.mime, sizeBytes: file.buffer.length, data: new Uint8Array(file.buffer), uploadedByName: u?.displayName || u?.email || null }, select: { id: true, fileName: true, mimeType: true, sizeBytes: true } });
  }

  async get(id: string) {
    const a = await this.prisma.attachment.findUnique({ where: { id } });
    if (!a) throw new NotFoundException(tr('common:theAttachmentDoesNotExist'));
    return a;
  }

  async remove(id: string) { await this.get(id); await this.prisma.attachment.delete({ where: { id } }); return { ok: true }; }
}
