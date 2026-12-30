import { tr } from '../i18n/index.js';
import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';

export const MAX_AVATAR_BYTES = 512 * 1024;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
// لغات الواجهة المتاحة.
const LANGUAGES = ['ar', 'en'];
const PHONE_RE = /^\+?[0-9]{7,15}$/;

// الصورة تُعرَّف من محتوى الملف لا من اسمه: JPG/PNG/WebP فقط.
function detectImage(b: Buffer): string | null {
  if (b.length >= 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return 'image/jpeg';
  if (b.length >= 8 && b.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return 'image/png';
  if (b.length >= 12 && b.subarray(0, 4).toString('latin1') === 'RIFF' && b.subarray(8, 12).toString('latin1') === 'WEBP') return 'image/webp';
  return null;
}

// تعديل المستخدم لبياناته الشخصية القابلة للتعديل فقط (الجوال، البريد البديل، الصورة). البريد الأساسي واسم الدخول والدور لا تُمس.
@Injectable()
export class AccountService {
  constructor(private readonly prisma: PrismaService) {}

  async me(userId: string) {
    const u = await this.prisma.user.findUnique({ where: { id: userId }, select: { phone: true, recoveryEmail: true, avatarMime: true, language: true, displayName: true, student: { select: { fullName: true, firstName: true, familyName: true } } } });
    if (!u) throw new NotFoundException(tr('common:theAccountDoesNotExist'));
    // اسم الشخص كما يظهر برأس الصفحة؛ للطالب من سجله، ولغيره اسمه المعروض في الحساب.
    const name = (u.student ? u.student.fullName || `${u.student.firstName} ${u.student.familyName}` : u.displayName)?.trim() || null;
    return { name, phone: u.phone, recoveryEmail: u.recoveryEmail, hasAvatar: Boolean(u.avatarMime), language: u.language };
  }

  async update(userId: string, body: { phone?: string | null; recoveryEmail?: string | null; language?: string }) {
    const user = await this.prisma.user.findUnique({ where: { id: userId }, select: { email: true } });
    if (!user) throw new NotFoundException(tr('common:theAccountDoesNotExist'));
    const data: { phone?: string | null; recoveryEmail?: string | null; language?: string } = {};
    if (body.phone !== undefined) {
      const phone = (body.phone ?? '').replace(/[\s\-()]/g, '');
      if (phone && !PHONE_RE.test(phone)) throw new BadRequestException(tr('system:thePhoneNumberIsNotValidDigits'));
      data.phone = phone || null;
    }
    if (body.recoveryEmail !== undefined) {
      const mail = (body.recoveryEmail ?? '').trim().toLowerCase();
      if (mail && !EMAIL_RE.test(mail)) throw new BadRequestException(tr('system:theAlternativeEmailIsNotValid'));
      if (mail && mail === user.email.toLowerCase()) throw new BadRequestException(tr('system:theAlternativeEmailMustDifferFromThe'));
      data.recoveryEmail = mail || null;
    }
    if (body.language !== undefined) {
      if (!LANGUAGES.includes(body.language)) throw new BadRequestException(tr('system:theLanguageIsNotAvailable'));
      data.language = body.language;
    }
    if (!Object.keys(data).length) throw new BadRequestException(tr('system:thereIsNothingToEdit'));
    await this.prisma.$transaction([
      this.prisma.user.update({ where: { id: userId }, data }),
      this.prisma.auditLog.create({ data: { action: 'ACCOUNT_PROFILE_UPDATED', entity: 'User', entityId: userId, userId, details: JSON.stringify({ fields: Object.keys(data) }) } }),
    ]);
    return this.me(userId);
  }

  async setAvatar(userId: string, file: { buffer: Buffer } | undefined) {
    if (!file?.buffer?.length) throw new BadRequestException(tr('system:chooseAPhoto'));
    if (file.buffer.length > MAX_AVATAR_BYTES) throw new BadRequestException(tr('system:thePhotoIsLargerThan512Kb'));
    const mime = detectImage(file.buffer);
    if (!mime) throw new BadRequestException(tr('system:fileTypeNotAllowedJpgPngOr'));
    await this.prisma.$transaction([
      this.prisma.user.update({ where: { id: userId }, data: { avatarMime: mime, avatarData: new Uint8Array(file.buffer) } }),
      this.prisma.auditLog.create({ data: { action: 'ACCOUNT_AVATAR_CHANGED', entity: 'User', entityId: userId, userId } }),
    ]);
    return { hasAvatar: true };
  }

  async removeAvatar(userId: string) {
    await this.prisma.$transaction([
      this.prisma.user.update({ where: { id: userId }, data: { avatarMime: null, avatarData: null } }),
      this.prisma.auditLog.create({ data: { action: 'ACCOUNT_AVATAR_REMOVED', entity: 'User', entityId: userId, userId } }),
    ]);
    return { hasAvatar: false };
  }

  async avatar(userId: string) {
    const u = await this.prisma.user.findUnique({ where: { id: userId }, select: { avatarMime: true, avatarData: true } });
    if (!u?.avatarMime || !u.avatarData) throw new NotFoundException(tr('system:thereIsNoPhoto'));
    return { mime: u.avatarMime, data: Buffer.from(u.avatarData) };
  }
}
