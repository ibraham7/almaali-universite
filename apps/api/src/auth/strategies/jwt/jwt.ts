import { Injectable, UnauthorizedException } from '@nestjs/common';
import { PassportStrategy } from '@nestjs/passport';
import { ExtractJwt, Strategy } from 'passport-jwt';
import { PrismaService } from '../../../prisma/prisma.service.js';
import { resolveRoles } from '../../../access-control/account-types.js';

// نتحقق من المستخدم في قاعدة البيانات (مع كاش قصير) فلا يبقى توكن حساب موقوف أو مُغيَّر دوره صالحاً حتى ينتهي.
const CACHE_MS = 30_000;
const CACHE_MAX = 2000;

@Injectable()
export class JwtStrategy extends PassportStrategy(Strategy) {
  private readonly cache = new Map<string, { at: number; role: string; roles: string[]; accountType: string; email: string; active: boolean }>();

  constructor(private readonly prisma: PrismaService) {
    super({
      jwtFromRequest: ExtractJwt.fromAuthHeaderAsBearerToken(),
      secretOrKey: process.env.JWT_SECRET!,
      algorithms: ['HS256'],
      ignoreExpiration: false,
    });
  }

  private async current(id: string) {
    const hit = this.cache.get(id);
    if (hit && Date.now() - hit.at < CACHE_MS) return hit;
    const user = await this.prisma.user.findUnique({ where: { id }, select: { email: true, status: true, role: { select: { code: true } } } });
    // الدور الأساسي يُحسب من نوع الحساب والأدوار الوظيفية المسندة (لا من نوع الحساب وحده).
    const r = user ? await resolveRoles(this.prisma, id, user.role.code) : { role: '', roles: [] as string[], accountType: '' };
    const entry = { at: Date.now(), role: r.role, roles: r.roles, accountType: r.accountType, email: user?.email ?? '', active: user?.status === 'ACTIVE' };
    if (this.cache.size >= CACHE_MAX) this.cache.clear();
    this.cache.set(id, entry);
    return entry;
  }

  async validate(payload: {
    sub: string;
    email: string;
    role: string;
    purpose?: string;
  }) {
    if (payload.purpose || !payload.email || !payload.role || !payload.sub) {
      throw new UnauthorizedException();
    }
    const user = await this.current(payload.sub);
    if (!user.active || user.role !== payload.role) throw new UnauthorizedException();
    return {
      id: payload.sub,
      email: payload.email,
      role: user.role,
      roles: user.roles,
      accountType: user.accountType,
    };
  }
}
