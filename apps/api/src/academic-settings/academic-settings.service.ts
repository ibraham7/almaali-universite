import { BadRequestException, ConflictException, Injectable } from '@nestjs/common';
import type { AcademicSettingScope } from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { ACADEMIC_GROUPS, ACADEMIC_SETTING_DEFS, AcademicSettingValueType, crossCheck, defOf, validateAcademicValue } from './academic-settings.defs.js';

export interface SettingContext { collegeId?: string | null; programId?: string | null; date?: Date }
export interface SetInput { key: string; scope: AcademicSettingScope; scopeId?: string; value: unknown; effectiveFrom: string; reason: string }

const RANK: Record<AcademicSettingScope, number> = { PROGRAM: 3, COLLEGE: 2, UNIVERSITY: 1 };

function day(value: string | Date): Date {
  const text = typeof value === 'string' ? value : value.toISOString().slice(0, 10);
  return new Date(`${text}T00:00:00.000Z`);
}
const todayUtc = () => day(new Date());
const iso = (d: Date) => d.toISOString().slice(0, 10);

@Injectable()
export class AcademicSettingsService {
  constructor(private readonly prisma: PrismaService) {}

  // يحلّ القيمة السارية: الأخص نطاقاً (برنامج ثم كلية ثم الجامعة) ثم الأحدث سريانًا. null إن لم تُحدَّد بعد.
  async resolve<T extends AcademicSettingValueType>(key: string, ctx: SettingContext = {}): Promise<T | null> {
    const at = day(ctx.date ?? new Date());
    const rows = await this.prisma.academicSettingValue.findMany({ where: { key, effectiveFrom: { lte: at } } });
    const best = this.pick(rows, ctx);
    return best ? (best.value as T) : null;
  }

  private pick<R extends { scope: AcademicSettingScope; scopeId: string; effectiveFrom: Date; createdAt: Date }>(rows: R[], ctx: SettingContext): R | null {
    const matching = rows.filter((r) => r.scope === 'UNIVERSITY' || (r.scope === 'COLLEGE' && r.scopeId === ctx.collegeId) || (r.scope === 'PROGRAM' && r.scopeId === ctx.programId));
    matching.sort((a, b) => RANK[b.scope] - RANK[a.scope] || b.effectiveFrom.getTime() - a.effectiveFrom.getTime() || b.createdAt.getTime() - a.createdAt.getTime());
    return matching[0] ?? null;
  }

  // الكتالوج مع القيمة السارية لكل إعداد في النطاق المطلوب، وأقرب نسخة قادمة إن وجدت.
  async view(ctx: SettingContext = {}) {
    const at = day(ctx.date ?? new Date());
    const rows = await this.prisma.academicSettingValue.findMany({ orderBy: { effectiveFrom: 'asc' } });
    const items = ACADEMIC_SETTING_DEFS.map((def) => {
      const own = rows.filter((r) => r.key === def.key);
      const current = this.pick(own.filter((r) => r.effectiveFrom <= at), ctx);
      const upcoming = this.pick(own.filter((r) => r.effectiveFrom > at), ctx);
      const shape = (r: typeof current) => (r ? { value: r.value as AcademicSettingValueType, scope: r.scope, scopeId: r.scopeId || null, effectiveFrom: iso(r.effectiveFrom), reason: r.reason } : null);
      return { key: def.key, current: shape(current), upcoming: shape(upcoming) };
    });
    return { groups: ACADEMIC_GROUPS, definitions: ACADEMIC_SETTING_DEFS, items };
  }

  async history(key: string, limit = 100) {
    if (!defOf(key)) throw new BadRequestException('إعداد غير معروف.');
    const rows = await this.prisma.academicSettingValue.findMany({ where: { key }, orderBy: [{ effectiveFrom: 'desc' }, { createdAt: 'desc' }], take: Math.min(Math.max(limit, 1), 300) });
    const userIds = [...new Set(rows.map((r) => r.createdByUserId).filter((v): v is string => !!v))];
    const users = userIds.length ? await this.prisma.user.findMany({ where: { id: { in: userIds } }, select: { id: true, displayName: true, username: true, email: true } }) : [];
    const names = new Map(users.map((u) => [u.id, u.displayName || u.username || u.email]));
    const [colleges, programs] = await Promise.all([
      this.prisma.college.findMany({ select: { id: true, nameAr: true } }),
      this.prisma.program.findMany({ select: { id: true, nameAr: true } }),
    ]);
    const scopeNames = new Map([...colleges, ...programs].map((x) => [x.id, x.nameAr]));
    const now = todayUtc();
    return rows.map((r) => ({
      id: r.id, value: r.value as AcademicSettingValueType, scope: r.scope, scopeId: r.scopeId || null, scopeName: r.scopeId ? scopeNames.get(r.scopeId) ?? null : null,
      effectiveFrom: iso(r.effectiveFrom), reason: r.reason, createdAt: r.createdAt, createdBy: r.createdByUserId ? names.get(r.createdByUserId) ?? null : null,
      state: r.effectiveFrom > now ? 'UPCOMING' : 'ACTIVE_OR_PAST',
    }));
  }

  // يضيف نسخة جديدة. لا أثر رجعي: تاريخ السريان اليوم أو بعده، والسبب إلزامي، والنسخ السابقة تبقى كما هي.
  async set(input: SetInput, userId: string) {
    const def = defOf(input.key);
    if (!def) throw new BadRequestException('إعداد غير معروف.');
    const problem = validateAcademicValue(def, input.value);
    if (problem) throw new BadRequestException(problem);
    const reason = (input.reason ?? '').trim();
    if (reason.length < 3) throw new BadRequestException('اكتب سبب التعديل أو القرار المرجعي.');
    if (!/^\d{4}-\d{2}-\d{2}$/.test(input.effectiveFrom ?? '') || Number.isNaN(day(input.effectiveFrom).getTime())) throw new BadRequestException('تاريخ السريان غير صالح.');
    const effectiveFrom = day(input.effectiveFrom);
    if (effectiveFrom < todayUtc()) throw new BadRequestException('لا يُطبَّق التعديل بأثر رجعي: اختر تاريخ سريان اليوم أو بعده.');

    let scopeId = '';
    if (input.scope === 'COLLEGE') {
      scopeId = input.scopeId ?? '';
      if (!scopeId || !(await this.prisma.college.findUnique({ where: { id: scopeId }, select: { id: true } }))) throw new BadRequestException('اختر كلية صحيحة.');
    } else if (input.scope === 'PROGRAM') {
      scopeId = input.scopeId ?? '';
      if (!scopeId || !(await this.prisma.program.findUnique({ where: { id: scopeId }, select: { id: true } }))) throw new BadRequestException('اختر برنامجاً صحيحاً.');
    }

    // التعارض المنطقي مع الإعدادات المرتبطة السارية في تاريخ السريان نفسه ضمن النطاق نفسه.
    const ctx: SettingContext = { date: effectiveFrom, collegeId: input.scope === 'COLLEGE' ? scopeId : null, programId: input.scope === 'PROGRAM' ? scopeId : null };
    const values: Record<string, AcademicSettingValueType | null> = {};
    for (const other of ACADEMIC_SETTING_DEFS) values[other.key] = other.key === input.key ? (input.value as AcademicSettingValueType) : await this.resolve(other.key, ctx);
    const conflict = crossCheck(values);
    if (conflict) throw new BadRequestException(conflict);

    const before = await this.resolve(input.key, ctx);
    try {
      const row = await this.prisma.$transaction(async (tx) => {
        const created = await tx.academicSettingValue.create({
          data: { key: input.key, scope: input.scope, scopeId, value: input.value as never, effectiveFrom, reason, createdByUserId: userId },
        });
        await tx.auditLog.create({
          data: { action: 'ACADEMIC_SETTING_SET', entity: 'AcademicSettingValue', entityId: created.id, userId, details: JSON.stringify({ key: input.key, scope: input.scope, scopeId: scopeId || null, from: before, to: input.value, effectiveFrom: input.effectiveFrom, reason }) },
        });
        return created;
      });
      return { id: row.id };
    } catch (error) {
      if ((error as { code?: string }).code === 'P2002') throw new ConflictException('توجد نسخة لهذا الإعداد بالنطاق وتاريخ السريان نفسيهما. اختر تاريخاً آخر.');
      throw error;
    }
  }
}
