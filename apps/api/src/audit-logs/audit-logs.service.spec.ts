import { describe, expect, it, vi } from 'vitest';

import { AuditLogsService } from './audit-logs.service.js';
import { PrismaService } from '../prisma/prisma.service.js';

describe('AuditLogsService pagination', () => {
  it('returns 25 records and detects whether another page exists', async () => {
    const records = Array.from({ length: 26 }, (_, index) => ({ id: String(index) }));
    const findMany = vi.fn().mockResolvedValue(records);
    const prisma = { auditLog: { findMany } } as unknown as PrismaService;
    const service = new AuditLogsService(prisma);

    const result = await service.findAll(2);

    expect(findMany).toHaveBeenCalledWith({
      orderBy: { createdAt: 'desc' },
      skip: 25,
      take: 26,
    });
    expect(result).toEqual({
      items: records.slice(0, 25).map((record) => ({ ...record, userName: null })),
      hasMore: true,
      page: 2,
    });
  });

  it('reports the last page without a next page', async () => {
    const findMany = vi.fn().mockResolvedValue([{ id: 'last' }]);
    const prisma = { auditLog: { findMany } } as unknown as PrismaService;
    const service = new AuditLogsService(prisma);

    expect(await service.findAll(1)).toMatchObject({
      items: [{ id: 'last' }],
      hasMore: false,
    });
  });
});

describe('AuditLogsService search and filters', () => {
  it('filters by action, date range and user, and shows the performer name instead of the internal id', async () => {
    const findMany = vi.fn().mockResolvedValue([{ id: 'a', userId: 'u1', action: 'STUDENT_UPDATED' }]);
    const userFind = vi.fn(async (args: any) => (args.where.id ? [{ id: 'u1', displayName: 'سارة', username: 's', email: 's@x' }] : [{ id: 'u1' }]));
    const service = new AuditLogsService({ auditLog: { findMany }, user: { findMany: userFind } } as unknown as PrismaService);

    const result = await service.findAll(1, { action: 'STUDENT_UPDATED', user: 'سارة', from: '2026-12-01', to: '2026-12-02' });

    const where = findMany.mock.calls[0][0].where.AND;
    expect(where).toContainEqual({ action: 'STUDENT_UPDATED' });
    expect(where).toContainEqual({ userId: { in: ['u1'] } });
    expect(where).toContainEqual({ createdAt: { gte: new Date('2026-12-01T00:00:00.000Z'), lte: new Date('2026-12-02T23:59:59.999Z') } });
    expect(result.items[0]).toMatchObject({ id: 'a', userName: 'سارة' });
  });

  it('ignores malformed dates and blank values', async () => {
    const findMany = vi.fn().mockResolvedValue([]);
    const service = new AuditLogsService({ auditLog: { findMany }, user: { findMany: vi.fn() } } as unknown as PrismaService);
    await service.findAll(1, { from: 'not-a-date', to: '2026-13-99x', q: '   ', action: '' });
    expect(findMany.mock.calls[0][0].where).toBeUndefined();
  });

  it('free text searches action, entity, details and the performer name', async () => {
    const findMany = vi.fn().mockResolvedValue([]);
    const service = new AuditLogsService({ auditLog: { findMany }, user: { findMany: vi.fn().mockResolvedValue([{ id: 'u9' }]) } } as unknown as PrismaService);
    await service.findAll(1, { q: 'سارة' });
    const or = findMany.mock.calls[0][0].where.AND[0].OR;
    expect(or).toHaveLength(4);
    expect(or).toContainEqual({ userId: { in: ['u9'] } });
  });
});
