import { tr } from '../i18n/index.js';
import { BadRequestException, HttpException, HttpStatus, Injectable, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import * as argon2 from 'argon2';
import { PrismaService } from '../prisma/prisma.service.js';
import { AuthService } from './auth.service.js';
import { decryptSecret, encryptSecret, hashRecoveryCode, looksLikeRecoveryCode, newRecoveryCodes, newSecret, otpauthUrl, verifyTotp } from './mfa.js';

const invalidCode = () => tr('system:theCodeIsIncorrectOrHasExpired');

@Injectable()
export class AuthMfaService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly jwt: JwtService,
    private readonly auth: AuthService,
  ) {}

  // ---------- أثناء تسجيل الدخول (برمز مؤقت من خطوة كلمة السر) ----------

  private async userFromToken(token: string, purpose: 'mfa' | 'mfa-setup') {
    let payload: { sub?: string; purpose?: string; display?: string };
    try { payload = await this.jwt.verifyAsync(token); } catch { throw new UnauthorizedException(tr('system:theSignInSessionHasExpiredStart')); }
    if (payload.purpose !== purpose || !payload.sub) throw new UnauthorizedException(tr('system:theSignInSessionHasExpiredStart'));
    const user = await this.prisma.user.findUnique({ where: { id: payload.sub }, include: { role: { select: { code: true } } } });
    if (!user || user.status !== 'ACTIVE') throw new UnauthorizedException(tr('system:theSignInSessionHasExpiredStart'));
    if (user.lockedUntil && user.lockedUntil.getTime() > Date.now()) {
      const minutes = Math.max(1, Math.ceil((user.lockedUntil.getTime() - Date.now()) / 60000));
      throw new HttpException(tr('system:signInToThisAccountIsTemporarily', { minutes }), HttpStatus.TOO_MANY_REQUESTS);
    }
    return { user, display: payload.display ?? user.username ?? user.email };
  }

  // يتحقق من رمز التطبيق أو رمز طوارئ. رمز الطوارئ يُستهلك، ورمز التطبيق لا يقبل مرتين.
  private async checkCode(user: { id: string; mfaSecretEnc: string | null; mfaLastStep: number | null; mfaRecoveryHashes: string[] }, input: string): Promise<boolean> {
    if (looksLikeRecoveryCode(input)) {
      const hash = hashRecoveryCode(input);
      if (!user.mfaRecoveryHashes.includes(hash)) return false;
      const result = await this.prisma.user.updateMany({ where: { id: user.id, mfaRecoveryHashes: { has: hash } }, data: { mfaRecoveryHashes: user.mfaRecoveryHashes.filter((h) => h !== hash) } });
      if (result.count === 1) await this.audit('MFA_RECOVERY_CODE_USED', user.id, { left: user.mfaRecoveryHashes.length - 1 });
      return result.count === 1;
    }
    if (!user.mfaSecretEnc) return false;
    const step = verifyTotp(decryptSecret(user.mfaSecretEnc), input, user.mfaLastStep);
    if (step === null) return false;
    // لا يقبل الرمز إلا إذا كانت الخطوة أحدث من آخر خطوة مستعملة (حتى مع طلبين متزامنين).
    const result = await this.prisma.user.updateMany({ where: { id: user.id, OR: [{ mfaLastStep: null }, { mfaLastStep: { lt: step } }] }, data: { mfaLastStep: step } });
    return result.count === 1;
  }

  private async withDevice<T extends object>(user: { id: string; passwordHash: string; mfaEnabledAt: Date | null }, session: T, remember?: boolean) {
    return remember ? { ...session, device_token: await this.auth.signDeviceToken(user) } : session;
  }

  async verifyLogin(token: string, code: string, remember?: boolean) {
    const { user, display } = await this.userFromToken(token, 'mfa');
    if (!user.mfaEnabledAt || !(await this.checkCode(user, code))) {
      await this.auth.recordLoginFailure(user.id);
      throw new UnauthorizedException(invalidCode());
    }
    return this.withDevice(user, await this.auth.issueSession(user, display), remember);
  }

  async startSetup(token: string) {
    const { user } = await this.userFromToken(token, 'mfa-setup');
    return this.beginEnrollment(user.id, user.mfaEnabledAt, user.username ?? user.email);
  }

  async finishSetup(token: string, code: string, remember?: boolean) {
    const { user, display } = await this.userFromToken(token, 'mfa-setup');
    const recoveryCodes = await this.confirmEnrollment(user, code);
    // بعد التفعيل تغيّر mfaEnabledAt، فنعيد قراءة المستخدم لبصمة الجهاز الصحيحة.
    const fresh = remember ? await this.loadUser(user.id) : user;
    return { ...(await this.withDevice(fresh, await this.auth.issueSession(user, display), remember)), recoveryCodes };
  }

  // ---------- من داخل الحساب (جلسة كاملة) ----------

  private async loadUser(userId: string) {
    const user = await this.prisma.user.findUnique({ where: { id: userId }, include: { role: { select: { code: true } } } });
    if (!user) throw new UnauthorizedException();
    return user;
  }

  async status(userId: string) {
    const user = await this.loadUser(userId);
    return { enabled: Boolean(user.mfaEnabledAt), required: !this.auth.mfaDisabled() && (await this.auth.mfaRequiredFor(user.id, user.role.code)), recoveryLeft: user.mfaRecoveryHashes.length };
  }

  async begin(userId: string) {
    const user = await this.loadUser(userId);
    return this.beginEnrollment(user.id, user.mfaEnabledAt, user.username ?? user.email);
  }

  async confirm(userId: string, code: string) {
    const user = await this.loadUser(userId);
    return { recoveryCodes: await this.confirmEnrollment(user, code) };
  }

  private async assertPasswordAndCode(userId: string, password: string, code: string) {
    const user = await this.loadUser(userId);
    if (!user.mfaEnabledAt) throw new BadRequestException(tr('system:twoStepVerificationIsNotTurnedOn'));
    if (!(await argon2.verify(user.passwordHash, password).catch(() => false)) || !(await this.checkCode(user, code))) {
      await this.auth.recordLoginFailure(user.id);
      throw new UnauthorizedException(tr('system:thePasswordOrCodeIsIncorrect'));
    }
    return user;
  }

  async disable(userId: string, password: string, code: string) {
    const user = await this.assertPasswordAndCode(userId, password, code);
    if (!this.auth.mfaDisabled() && (await this.auth.mfaRequiredFor(user.id, user.role.code))) throw new BadRequestException(tr('system:twoStepVerificationIsMandatoryForYour'));
    await this.prisma.user.update({ where: { id: userId }, data: { mfaSecretEnc: null, mfaEnabledAt: null, mfaLastStep: null, mfaRecoveryHashes: [] }, select: { id: true } });
    await this.audit('MFA_DISABLED', userId, { by: 'self' });
    return { enabled: false };
  }

  async regenerateRecoveryCodes(userId: string, password: string, code: string) {
    await this.assertPasswordAndCode(userId, password, code);
    const codes = newRecoveryCodes();
    await this.prisma.user.update({ where: { id: userId }, data: { mfaRecoveryHashes: codes.map(hashRecoveryCode) }, select: { id: true } });
    await this.audit('MFA_RECOVERY_CODES_REGENERATED', userId, {});
    return { recoveryCodes: codes };
  }

  // مدير النظام: من فقد هاتفه ورموز الطوارئ. يُلزم بإعادة التسجيل عند دخوله التالي (إن كان دوره إلزامياً).
  async adminReset(targetUserId: string, actorId: string) {
    const target = await this.prisma.user.findUnique({ where: { id: targetUserId }, select: { id: true } });
    if (!target) throw new BadRequestException(tr('common:theUserDoesNotExist'));
    await this.prisma.user.update({ where: { id: targetUserId }, data: { mfaSecretEnc: null, mfaEnabledAt: null, mfaLastStep: null, mfaRecoveryHashes: [] }, select: { id: true } });
    await this.audit('MFA_RESET_BY_ADMIN', actorId, { targetUserId });
    return { reset: true };
  }

  // ---------- مشترك ----------

  private async beginEnrollment(userId: string, enabledAt: Date | null, account: string) {
    if (enabledAt) throw new BadRequestException(tr('system:twoStepVerificationIsAlreadyOn'));
    const secret = newSecret();
    await this.prisma.user.update({ where: { id: userId }, data: { mfaSecretEnc: encryptSecret(secret), mfaLastStep: null }, select: { id: true } });
    return { secret, otpauthUrl: otpauthUrl(secret, account) };
  }

  private async confirmEnrollment(user: { id: string; mfaEnabledAt: Date | null; mfaSecretEnc: string | null; mfaLastStep: number | null }, code: string) {
    if (user.mfaEnabledAt) throw new BadRequestException(tr('system:twoStepVerificationIsAlreadyOn'));
    if (!user.mfaSecretEnc) throw new BadRequestException(tr('system:startTheSetupFirst'));
    const step = verifyTotp(decryptSecret(user.mfaSecretEnc), code, null);
    if (step === null) throw new UnauthorizedException(invalidCode());
    const codes = newRecoveryCodes();
    await this.prisma.user.update({ where: { id: user.id }, data: { mfaEnabledAt: new Date(), mfaLastStep: step, mfaRecoveryHashes: codes.map(hashRecoveryCode) }, select: { id: true } });
    await this.audit('MFA_ENABLED', user.id, {});
    return codes;
  }

  private async audit(action: string, userId: string, details: Record<string, unknown>) {
    try {
      await this.prisma.auditLog.create({ data: { action, entity: 'User', entityId: userId, userId, details: JSON.stringify(details) } });
    } catch {
      // التدقيق لا يوقف العملية.
    }
  }
}
