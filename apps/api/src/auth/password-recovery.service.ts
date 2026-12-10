import { BadRequestException, Injectable, Logger } from '@nestjs/common';
import { createHash, randomBytes } from 'node:crypto';
import * as argon2 from 'argon2';
import { PrismaService } from '../prisma/prisma.service.js';
import { MailService } from '../mail/mail.service.js';

const TOKEN_TTL_MS = 30 * 60 * 1000;
const MAX_REQUESTS_PER_HOUR = 3;
export const GENERIC_RESET_MESSAGE = 'إذا كان للحساب بريد بديل مسجَّل، فقد أُرسل إليه رابط استعادة كلمة المرور (صالح 30 دقيقة).';

const sha = (value: string) => createHash('sha256').update(value).digest('hex');

// استعادة كلمة المرور بالبريد البديل. الرد دائماً متطابق سواء وُجد الحساب أم لا (منع كشف الحسابات).
@Injectable()
export class PasswordRecoveryService {
  private readonly log = new Logger(PasswordRecoveryService.name);
  constructor(private readonly prisma: PrismaService, private readonly mail: MailService) {}

  private baseUrl() {
    return (process.env.APP_PUBLIC_URL ?? (process.env.CORS_ORIGINS ?? '').split(',')[0] ?? '').trim().replace(/\/$/, '');
  }

  // نفس طرق الدخول: الرقم الجامعي أو اسم الدخول أو البريد.
  private async findUser(identifier: string) {
    const id = identifier.trim();
    const select = { id: true, status: true, recoveryEmail: true, displayName: true } as const;
    if (id.includes('@')) return this.prisma.user.findUnique({ where: { email: id.toLowerCase() }, select });
    const student = await this.prisma.student.findUnique({ where: { universityId: id }, select: { user: { select: select } } });
    if (student?.user) return student.user;
    return this.prisma.user.findUnique({ where: { username: id.toLowerCase() }, select });
  }

  async request(identifier: string) {
    const user = await this.findUser(identifier);
    if (!user || user.status !== 'ACTIVE' || !user.recoveryEmail) return { message: GENERIC_RESET_MESSAGE };
    const recent = await this.prisma.passwordResetToken.count({ where: { userId: user.id, createdAt: { gt: new Date(Date.now() - 3600_000) } } });
    if (recent >= MAX_REQUESTS_PER_HOUR) return { message: GENERIC_RESET_MESSAGE };

    const token = randomBytes(32).toString('hex');
    await this.prisma.$transaction([
      this.prisma.passwordResetToken.deleteMany({ where: { userId: user.id, usedAt: null } }),
      this.prisma.passwordResetToken.create({ data: { userId: user.id, tokenHash: sha(token), expiresAt: new Date(Date.now() + TOKEN_TTL_MS) } }),
      this.prisma.auditLog.create({ data: { action: 'PASSWORD_RESET_REQUESTED', entity: 'User', entityId: user.id, userId: user.id } }),
    ]);
    const link = `${this.baseUrl()}/reset-password?token=${token}`;
    const text = `طلبتَ استعادة كلمة المرور لحسابك في جامعة المعالي.\nافتح الرابط التالي لتعيين كلمة مرور جديدة (صالح 30 دقيقة):\n${link}\n\nإن لم تطلب ذلك فتجاهل هذه الرسالة.`;
    const html = `<div dir="rtl" style="font-family:Tahoma,Arial,sans-serif;line-height:1.8"><p>طلبتَ استعادة كلمة المرور لحسابك في <b>جامعة المعالي</b>.</p><p><a href="${link}" style="background:#0B2A4A;color:#fff;padding:10px 18px;border-radius:8px;text-decoration:none">تعيين كلمة مرور جديدة</a></p><p style="color:#666;font-size:13px">الرابط صالح 30 دقيقة ويُستعمل مرة واحدة. إن لم تطلب ذلك فتجاهل هذه الرسالة.</p></div>`;
    const sent = await this.mail.send(user.recoveryEmail, 'استعادة كلمة المرور - جامعة المعالي', html, text);
    if (!sent && process.env.NODE_ENV !== 'production') this.log.warn(`[dev] رابط الاستعادة: ${link}`);
    return { message: GENERIC_RESET_MESSAGE };
  }

  async reset(token: string, newPassword: string) {
    const row = await this.prisma.passwordResetToken.findUnique({ where: { tokenHash: sha(token) }, select: { id: true, userId: true, expiresAt: true, usedAt: true } });
    if (!row || row.usedAt || row.expiresAt.getTime() < Date.now()) throw new BadRequestException('الرابط غير صالح أو منتهي. اطلب رابطاً جديداً.');
    const passwordHash = await argon2.hash(newPassword);
    await this.prisma.$transaction([
      this.prisma.user.update({ where: { id: row.userId }, data: { passwordHash, failedLoginCount: 0, lockedUntil: null } }),
      this.prisma.passwordResetToken.deleteMany({ where: { userId: row.userId } }),
      this.prisma.auditLog.create({ data: { action: 'PASSWORD_RESET_COMPLETED', entity: 'User', entityId: row.userId, userId: row.userId } }),
    ]);
    return { message: 'تم تغيير كلمة المرور. سجّل الدخول بكلمة المرور الجديدة.' };
  }
}
