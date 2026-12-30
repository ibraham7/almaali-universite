import { BadRequestException, ConflictException, ForbiddenException, HttpException, HttpStatus, Injectable, NotFoundException, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import * as argon2 from 'argon2';
import { createHash, randomBytes, timingSafeEqual } from 'node:crypto';
import { UsersService } from '../users/users.service.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { resolveRoles } from '../access-control/account-types.js';
import { CompleteStudentSignupDto, StudentSignupDto } from './dto/student-signup.dto.js';
import { isDigitsOnly, isPersonName, isPlaceName, isSyrianNationalId, normalizeDigits } from '../students/student-data-validation.js';

const SIGNUP_WINDOW_MS = 15 * 60 * 1000;
const SIGNUP_MAX_ATTEMPTS = 5;
// قفل الحساب: 5 محاولات فاشلة متتالية يوقفان الدخول 15 دقيقة. أي دخول ناجح يصفّر العداد.
const LOGIN_MAX_FAILURES = 5;
const LOGIN_LOCK_MS = 15 * 60 * 1000;
// تجزئة وهمية: تُنفَّذ عند عدم وجود الحساب فيتساوى زمن الرد ولا يُكشف وجود الحسابات بالتوقيت.
const DUMMY_HASH = argon2.hash(randomBytes(16).toString('hex'));
const SIGNUP_MESSAGE = 'لم تتطابق البيانات مع سجل طالب غير مسجّل. راجع بياناتك لدى الجامعة.';
const TEST_SHORT_LOGIN_EMAILS: Record<string, string> = {
  '01': 'admin.test@university.local',
  '02': 'advisor.test@university.local',
  '03': 'student.test@university.local',
};

function normalize(value: string | null | undefined) {
  return normalizeDigits((value ?? '').normalize('NFKC').trim().replace(/\s+/g, ' ')).toLocaleLowerCase();
}

@Injectable()
export class AuthService {
  constructor(
    private readonly usersService: UsersService,
    private readonly jwtService: JwtService,
    private readonly prisma: PrismaService,
  ) {}

  async bootstrapAdmin(password: string, providedToken?: string) {
    const configuredToken = process.env.ADMIN_BOOTSTRAP_TOKEN;
    if (!configuredToken || configuredToken.length < 32) {
      throw new NotFoundException();
    }

    const expectedHash = createHash('sha256').update(configuredToken).digest();
    const providedHash = createHash('sha256').update(providedToken ?? '').digest();
    if (!timingSafeEqual(providedHash, expectedHash)) {
      throw new UnauthorizedException('رمز التهيئة غير صحيح.');
    }

    const existingAdmin = await this.prisma.user.findFirst({
      where: { role: { code: { in: ['SUPER_ADMIN', 'SYSTEM_ADMIN'] } } },
      select: { id: true },
    });
    if (existingAdmin) {
      throw new ConflictException('يوجد مدير للنظام بالفعل.');
    }

    const role = await this.prisma.role.upsert({
      where: { code: 'SUPER_ADMIN' },
      update: { isActive: true },
      create: {
        code: 'SUPER_ADMIN',
        name: 'مدير النظام الأعلى',
        description: 'البنية العامة للمنظومة والإعدادات الحساسة والصلاحيات',
        isActive: true,
      },
      select: { id: true },
    });

    try {
      const user = await this.prisma.user.create({
        data: {
          email: 'admin.test@university.local',
          username: 'admin',
          displayName: 'مدير النظام',
          passwordHash: await argon2.hash(password),
          status: 'ACTIVE',
          roleId: role.id,
        },
        select: { id: true, username: true, email: true, displayName: true },
      });

      // Disable the route immediately for this running instance. The database
      // check above also keeps it closed after restarts once an admin exists.
      delete process.env.ADMIN_BOOTSTRAP_TOKEN;
      return {
        message: 'تم إنشاء حساب المدير. سجّل الدخول باسم المستخدم admin.',
        user,
      };
    } catch (error) {
      if (error && typeof error === 'object' && 'code' in error && error.code === 'P2002') {
        throw new ConflictException('حساب المدير موجود مسبقًا أو اسم المستخدم مستخدم.');
      }
      throw error;
    }
  }

  async login(username: string, password: string, deviceToken?: string, portal?: 'student' | 'staff') {
    const normalizedUsername = username.trim().toLocaleLowerCase();
    const testLoginsEnabled =
      process.env.NODE_ENV !== 'production' &&
      process.env.ENABLE_TEST_LOGINS === 'true';
    const shortcutEmail = testLoginsEnabled
      ? TEST_SHORT_LOGIN_EMAILS[normalizedUsername]
      : undefined;
    const studentLogin = !shortcutEmail && !normalizedUsername.includes('@')
      ? await this.prisma.student.findUnique({
          where: { universityId: username.trim() },
          select: { user: { select: { email: true } } },
        })
      : null;
    const staffLogin = !shortcutEmail && !studentLogin?.user?.email && !normalizedUsername.includes('@')
      ? await this.usersService.findByUsername(normalizedUsername)
      : null;
    const email = shortcutEmail ?? studentLogin?.user?.email ?? normalizedUsername;

    const user = staffLogin ?? await this.usersService.findByEmail(email);

    if (!user) {
      await argon2.verify(await DUMMY_HASH, password).catch(() => false);
      throw new UnauthorizedException('Invalid credentials');
    }

    if (user.lockedUntil && user.lockedUntil.getTime() > Date.now()) {
      const minutes = Math.max(1, Math.ceil((user.lockedUntil.getTime() - Date.now()) / 60000));
      throw new HttpException(`تم إيقاف الدخول لهذا الحساب مؤقتاً بسبب محاولات متكررة. حاول بعد ${minutes} دقيقة.`, HttpStatus.TOO_MANY_REQUESTS);
    }

    const isPasswordValid = shortcutEmail
      ? password === normalizedUsername
      : await argon2.verify(user.passwordHash, password).catch(() => false);

    if (!isPasswordValid || user.status !== 'ACTIVE') {
      if (!isPasswordValid) await this.recordLoginFailure(user.id);
      throw new UnauthorizedException('Invalid credentials');
    }

    // فصل البوابتين: بعد التحقق من كلمة السر وقبل أي رمز ثنائي أو جلسة، يُرفض الحساب إن لم يطابق نوعه البوابة.
    // (لا يُكشف نوع الحساب لمن لا يملك كلمة السر، ولا يُحتسب هذا الرفض محاولة فاشلة.)
    if (portal) {
      const isStudent = user.role.code === 'STUDENT';
      if (isStudent && portal === 'staff') {
        throw new ForbiddenException('هذا حساب طالب. استخدم بوابة الطلاب لتسجيل الدخول.');
      }
      if (!isStudent && portal === 'student') {
        throw new ForbiddenException('هذا حساب موظف أو إدارة. استخدم بوابة الموظفين والإدارة لتسجيل الدخول.');
      }
    }

    const display = studentLogin?.user?.email ? username.trim() : user.username ?? user.email;
    // المصادقة الثنائية: لا جلسة قبل إتمامها. MFA_DISABLED=true مفتاح طوارئ يعطّلها كلياً دون تعديل الكود.
    if (!shortcutEmail && !this.mfaDisabled()) {
      if (user.mfaEnabledAt && (await this.isTrustedDevice(deviceToken, user))) return this.issueSession(user, display);
      if (user.mfaEnabledAt) return { mfa_required: true as const, mfa_token: await this.signMfaToken(user.id, 'mfa', display) };
      if (await this.mfaRequiredFor(user.id, user.role.code)) return { mfa_setup_required: true as const, mfa_token: await this.signMfaToken(user.id, 'mfa-setup', display) };
    }
    return this.issueSession(user, display);
  }

  // «تذكّر هذا الجهاز»: رمز موقّع صالح 30 يوماً. يبطل تلقائياً عند تغيير كلمة السر أو إيقاف/إعادة تفعيل/تصفير المصادقة الثنائية.
  private deviceFingerprint(user: { passwordHash: string; mfaEnabledAt: Date | null }) {
    return createHash('sha256').update(`${user.passwordHash}:${user.mfaEnabledAt?.getTime() ?? 0}`).digest('hex').slice(0, 24);
  }

  async signDeviceToken(user: { id: string; passwordHash: string; mfaEnabledAt: Date | null }) {
    return this.jwtService.signAsync({ sub: user.id, purpose: 'mfa-device', fp: this.deviceFingerprint(user) }, { expiresIn: '30d' });
  }

  async isTrustedDevice(token: string | undefined, user: { id: string; passwordHash: string; mfaEnabledAt: Date | null }) {
    if (!token) return false;
    try {
      const payload = await this.jwtService.verifyAsync<{ sub?: string; purpose?: string; fp?: string }>(token);
      return payload.purpose === 'mfa-device' && payload.sub === user.id && payload.fp === this.deviceFingerprint(user);
    } catch {
      return false;
    }
  }

  mfaDisabled() {
    return process.env.MFA_DISABLED === 'true';
  }

  // الأدوار التي تُفرض عليها المصادقة الثنائية (قابلة للتغيير بالمتغير MFA_REQUIRED_ROLES).
  // تُفرض إن كان نوع الحساب أو أي دور وظيفي مسند ضمن القائمة.
  async mfaRequiredFor(userId: string, accountType: string) {
    return this.mfaEnforcedFor((await resolveRoles(this.prisma, userId, accountType)).roles);
  }

  mfaEnforcedFor(roleCode: string | string[]) {
    const mine = Array.isArray(roleCode) ? roleCode : [roleCode];
    const roles = (process.env.MFA_REQUIRED_ROLES || 'SUPER_ADMIN,SYSTEM_ADMIN,SYSTEM_SUPERVISOR,EMPLOYEE,REGISTRAR,SITE_EDITOR,AFFAIRS_STAFF,ACADEMIC_AFFAIRS,FINANCE_STAFF,HR_STAFF,LIBRARY_STAFF,QUALITY_OFFICE,SECRETARIAT,FACULTY_STAFF').split(',').map((r) => r.trim()).filter(Boolean);
    return mine.some((r) => roles.includes(r));
  }

  async signMfaToken(userId: string, purpose: 'mfa' | 'mfa-setup', display: string) {
    return this.jwtService.signAsync({ sub: userId, purpose, display }, { expiresIn: '5m' });
  }

  // إصدار الجلسة بعد نجاح كل خطوات الدخول: يصفّر عداد الفشل ويسجّل آخر دخول.
  async issueSession(user: { id: string; email: string; username?: string | null; role: { code: string } }, display: string) {
    // لغة الواجهة المحفوظة بحساب المستخدم (للعرض فقط).
    let language = 'ar';
    // نسجّل وقت آخر دخول ناجح (يظهر بصفحة المستخدمين). فشل التسجيل لا يمنع الدخول.
    try {
      const saved = await this.prisma.user.update({ where: { id: user.id }, data: { lastLoginAt: new Date(), failedLoginCount: 0, lockedUntil: null }, select: { id: true, language: true } });
      language = saved?.language ?? language;
    } catch {
      // العمود اختياري تاريخيًا (أُصلح بهجرة ensure_last_login_at)؛ لا نمنع الدخول بسببه.
    }

    // الدور الأساسي = نوع الحساب مع الأدوار الوظيفية المسندة (مثلاً موظف بدور مسجّل ⇒ REGISTRAR).
    const r = await resolveRoles(this.prisma, user.id, user.role.code);
    const payload = {
      sub: user.id,
      email: user.email,
      role: r.role,
    };

    const accessToken = await this.jwtService.signAsync(payload);
    // هل تظهر له لوحة وحدة شؤون الطلاب؟ المدير وموظف الشؤون والمسجّل. (المشرف له مساحة مستقلة محصورة بكليته.) للواجهة فقط؛ الخادم يفرض الصلاحيات.
    const affairsAccess = ['SYSTEM_ADMIN', 'AFFAIRS_STAFF', 'REGISTRAR'].some((x) => r.roles.includes(x));

    return {
      access_token: accessToken,
      user: {
        id: user.id,
        email: display,
        role: r.role,
        roles: r.roles,
        accountType: r.accountType,
        affairsAccess,
        language,
      },
    };
  }

  // يزيد عداد الفشل ذرياً؛ عند الوصول للحد يُقفل الحساب مؤقتاً ويُسجَّل ذلك في سجل العمليات. لا يمنع فشلُ التسجيل رفضَ الدخول.
  async recordLoginFailure(userId: string) {
    try {
      const updated = await this.prisma.user.update({ where: { id: userId }, data: { failedLoginCount: { increment: 1 } }, select: { failedLoginCount: true } });
      if (updated.failedLoginCount >= LOGIN_MAX_FAILURES) {
        await this.prisma.user.update({ where: { id: userId }, data: { failedLoginCount: 0, lockedUntil: new Date(Date.now() + LOGIN_LOCK_MS) }, select: { id: true } });
        await this.prisma.auditLog.create({ data: { action: 'ACCOUNT_LOCKED', entity: 'User', entityId: userId, userId, details: JSON.stringify({ reason: 'محاولات دخول فاشلة متتالية', minutes: LOGIN_LOCK_MS / 60000 }) } });
      }
    } catch {
      // لا نكشف خطأً داخلياً للمهاجم.
    }
  }

  private hashIp(ip: string) {
    const secret = process.env.JWT_SECRET;
    if (!secret) throw new Error('JWT_SECRET must be configured');
    return createHash('sha256').update(`${secret}:${ip}`).digest('hex');
  }

  async signupStudent(input: StudentSignupDto, ip: string) {
    const inputErrors: string[] = [];
    if (!isPersonName(input.fullName)) inputErrors.push('اسم الطالب');
    if (!isPersonName(input.fatherName)) inputErrors.push('اسم الأب');
    if (!isPersonName(input.motherName)) inputErrors.push('اسم الأم');
    if (input.nationalId?.trim()) {
      if (!isDigitsOnly(input.nationalId)) inputErrors.push('الرقم الوطني: أرقام فقط');
      else if (!isSyrianNationalId(input.nationalId)) inputErrors.push('الرقم الوطني: أدخل 11 رقمًا');
    }
    if (!isDigitsOnly(input.applicationNumber)) inputErrors.push('رقم الاكتتاب: أرقام فقط');
    if (input.birthPlace?.trim() && !isPlaceName(input.birthPlace)) inputErrors.push('مكان الولادة');
    if (input.dateOfBirth?.trim() && !/^\d{4}-\d{2}-\d{2}$/.test(input.dateOfBirth.trim())) inputErrors.push('تاريخ الميلاد: استخدم الصيغة YYYY-MM-DD');
    if (inputErrors.length) {
      throw new BadRequestException({
        message: 'صحح الحقول التالية ثم أعد المحاولة.',
        invalidFields: inputErrors,
      });
    }
    const now = new Date();
    const cutoff = new Date(now.getTime() - SIGNUP_WINDOW_MS);
    const ipHash = this.hashIp(ip || 'unknown');
    const recentAttempts = await this.prisma.signupAttempt.count({
      where: { ipHash, createdAt: { gte: cutoff } },
    });
    if (recentAttempts >= SIGNUP_MAX_ATTEMPTS) {
      throw new BadRequestException('عدد المحاولات كبير. حاول مرة أخرى بعد 15 دقيقة.');
    }

    const student = await this.prisma.student.findUnique({ where: { universityId: input.universityId.trim() } });
    const mismatchedFields: string[] = [];
    const matched = Boolean(student && !student.userId);
    if (student && matched) {
      if (normalize(student.fullName ?? `${student.firstName} ${student.familyName}`) !== normalize(input.fullName)) mismatchedFields.push('اسم الطالب');
      if (normalize(student.middleName) !== normalize(input.fatherName)) mismatchedFields.push('اسم الأب');
      if (!student.motherName || normalize(student.motherName) !== normalize(input.motherName)) mismatchedFields.push('اسم الأم');
      if (!student.applicationNumber || normalize(student.applicationNumber) !== normalize(input.applicationNumber)) mismatchedFields.push('رقم الاكتتاب');
      // الرقم الوطني ومكان الولادة وتاريخ الميلاد: تُقارَن فقط إذا كانت مسجلة في سجل الطالب
      // (ملف الوزارة لا يتضمن الرقم الوطني ومكان الولادة، وتُستكمل لاحقاً)
      if (student.nationalId?.trim() && normalize(student.nationalId) !== normalize(input.nationalId ?? '')) mismatchedFields.push('الرقم الوطني');
      if (student.birthPlace?.trim() && normalize(student.birthPlace) !== normalize(input.birthPlace ?? '')) mismatchedFields.push('مكان الولادة');
      if (student.dateOfBirth && student.dateOfBirth.toISOString().slice(0, 10) !== (input.dateOfBirth ?? '').trim()) mismatchedFields.push('تاريخ الميلاد');
    }
    const identityMatches = matched && mismatchedFields.length === 0;
    await this.prisma.signupAttempt.create({ data: { ipHash, succeeded: identityMatches } });
    if (!matched || !student) throw new BadRequestException(SIGNUP_MESSAGE);
    if (matched && mismatchedFields.length) {
      throw new BadRequestException({
        message: 'راجع الحقول التالية؛ لم تطابق السجل الجامعي.',
        mismatchedFields,
      });
    }
    const verificationToken = await this.jwtService.signAsync(
      { sub: student.id, purpose: 'student-signup', ipHash },
      { expiresIn: '5m' },
    );
    return { verificationToken };
  }

  async completeStudentSignup(input: CompleteStudentSignupDto, ip: string) {
    let claim: { sub: string; purpose: string; ipHash: string };
    try {
      claim = await this.jwtService.verifyAsync(input.verificationToken);
    } catch {
      throw new BadRequestException('انتهت صلاحية التحقق. أعد إدخال بيانات الطالب.');
    }
    if (claim.purpose !== 'student-signup' || claim.ipHash !== this.hashIp(ip || 'unknown')) {
      throw new BadRequestException('انتهت صلاحية التحقق. أعد إدخال بيانات الطالب.');
    }
    const role = await this.prisma.role.findUnique({ where: { code: 'STUDENT' }, select: { id: true, isActive: true } });
    if (!role?.isActive) throw new BadRequestException('تعذر إنشاء الحساب حاليًا.');
    const student = await this.prisma.student.findUnique({ where: { id: claim.sub }, select: { id: true, universityId: true, userId: true } });
    if (!student || student.userId) throw new BadRequestException('هذا الحساب مسجل مسبقًا.');
    const passwordHash = await argon2.hash(input.password);
    try {
      await this.prisma.$transaction(async (tx) => {
        const user = await tx.user.create({ data: {
          email: `${student.universityId}@students.local`, passwordHash, roleId: role.id, status: 'ACTIVE',
        } });
        const claimed = await tx.student.updateMany({ where: { id: student.id, userId: null }, data: { userId: user.id } });
        if (claimed.count !== 1) throw new Error('Already claimed');
        await tx.auditLog.create({ data: { action: 'STUDENT_SIGNUP', entity: 'User', entityId: user.id, details: JSON.stringify({ studentId: student.id }) } });
      });
    } catch {
      throw new BadRequestException('تعذر إنشاء الحساب أو أنه مسجل مسبقًا.');
    }
    return { message: 'تم إنشاء الحساب. سجّل الدخول باستخدام الرقم الجامعي.' };
  }
}
