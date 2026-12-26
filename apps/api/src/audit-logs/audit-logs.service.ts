import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';
import { moduleOf } from '../central/central-calc.js';

const hideAmounts = (details: string | null) => { try { return JSON.stringify({ summary: (JSON.parse(details ?? '{}') as { summary?: string }).summary ?? '' }); } catch { return null; } };

@Injectable()
export class AuditLogsService {
  constructor(private readonly prisma: PrismaService) {}

  async create(data: {
    action: string;
    entity: string;
    entityId?: string;
    userId?: string;
    details?: string;
  }) {
    return this.prisma.auditLog.create({
      data: {
        action: data.action,
        entity: data.entity,
        entityId: data.entityId,
        userId: data.userId,
        details: data.details,
      },
    });
  }

  // بحث وتصفية: q نص حر (نوع العملية/العنصر/التفاصيل/اسم المنفّذ)، action نوع العملية، user اسم/اسم دخول/بريد المنفّذ، from/to تاريخان (YYYY-MM-DD).
  async findAll(page = 1, filters: { q?: string; action?: string; user?: string; from?: string; to?: string; module?: string } = {}, pageSize = 25) {
    const and: Record<string, unknown>[] = [];
    const text = (value?: string) => value?.trim().slice(0, 100) || undefined;
    const day = (value?: string, end = false) => {
      if (!value || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return undefined;
      const date = new Date(`${value}T${end ? '23:59:59.999' : '00:00:00.000'}Z`);
      return Number.isNaN(date.getTime()) ? undefined : date;
    };
    const userMatch = async (value: string) => {
      const users = await this.prisma.user.findMany({
        where: { OR: [{ displayName: { contains: value, mode: 'insensitive' } }, { username: { contains: value, mode: 'insensitive' } }, { email: { contains: value, mode: 'insensitive' } }] },
        select: { id: true }, take: 200,
      });
      return users.map((user) => user.id);
    };
    const action = text(filters.action);
    if (action) and.push({ action });
    // الوحدة تُشتق من العنصر المتأثر، بنفس تقسيم اللوحة المركزية.
    const module = text(filters.module);
    if (module) and.push({ entity: { in: (await this.prisma.auditLog.groupBy({ by: ['entity'] })).map((g) => g.entity).filter((e) => moduleOf(e) === module) } });
    const user = text(filters.user);
    if (user) and.push({ userId: { in: await userMatch(user) } });
    const from = day(filters.from), to = day(filters.to, true);
    if (from || to) and.push({ createdAt: { ...(from ? { gte: from } : {}), ...(to ? { lte: to } : {}) } });
    const q = text(filters.q);
    if (q) {
      const ids = await userMatch(q);
      and.push({ OR: [
        { action: { contains: q, mode: 'insensitive' } }, { entity: { contains: q, mode: 'insensitive' } },
        { details: { contains: q, mode: 'insensitive' } }, ...(ids.length ? [{ userId: { in: ids } }] : []),
      ] });
    }
    const logs = await this.prisma.auditLog.findMany({
      ...(and.length ? { where: { AND: and } } : {}),
      orderBy: { createdAt: 'desc' },
      skip: (page - 1) * pageSize,
      take: pageSize + 1,
    });
    const items = logs.slice(0, pageSize);
    // اسم المنفّذ بدل المعرّف الداخلي
    const userIds = [...new Set(items.map((item) => item.userId).filter((id): id is string => !!id))];
    const users = userIds.length ? await this.prisma.user.findMany({ where: { id: { in: userIds } }, select: { id: true, displayName: true, username: true, email: true } }) : [];
    const names = new Map(users.map((user) => [user.id, user.displayName?.trim() || user.username || user.email]));
    return {
      // مبالغ رواتب الموظفين لا تُعرض في السجل العام: تفصيلها في سجل الموارد البشرية لمن يملك صلاحية الرواتب.
      items: items.map((item) => ({ ...item, details: item.entity === 'HrPay' ? hideAmounts(item.details) : item.details, userName: item.userId ? names.get(item.userId) ?? null : null })),
      hasMore: logs.length > pageSize,
      page,
    };
  }

  // حتى 5000 سطر من نتيجة التصفية نفسها، ويُسجَّل التصدير.
  async export(userId: string, filters: Parameters<AuditLogsService['findAll']>[1]) {
    const data = await this.findAll(1, filters, 5000);
    await this.create({ action: 'AUDIT_LOG_EXPORTED', entity: 'AuditLog', userId, details: JSON.stringify({ summary: `تصدير ${data.items.length} سطر من سجل التدقيق` }) });
    return data;
  }

  // أنواع العمليات الموجودة فعلًا بالسجل (لقائمة التصفية).
  async actions() {
    const rows = await this.prisma.auditLog.groupBy({ by: ['action'], orderBy: { action: 'asc' } });
    return rows.map((row) => row.action);
  }

  async findByEntity(entity: string, entityId: string) {
    return this.prisma.auditLog.findMany({
      where: {
        entity,
        entityId,
      },
      orderBy: {
        createdAt: 'desc',
      },
    });
  }
}
