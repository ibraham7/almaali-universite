import { describe, expect, it, vi } from 'vitest';
import { AffairsService } from './affairs.service.js';
import { fakeSettings } from './affairs-test-utils.js';
import { PrismaService } from '../prisma/prisma.service.js';

// The affairs "operations log" and the home "latest events" show a staff member only their own operations.
const profiles: Record<string, unknown> = {
  'u-staff': { id: 'st-1', isManager: false, isActive: true },
  'u-affairs': { id: 'st-2', isManager: false, isActive: true },
  'u-mgr': { id: 'st-3', isManager: true, isActive: true },
};

function setup() {
  const prisma: any = {
    studentRequestEvent: { findMany: vi.fn().mockResolvedValue([]) },
    user: { findMany: vi.fn().mockResolvedValue([]) },
    affairsStaff: {
      findUnique: vi.fn(async ({ where }: any) => profiles[where.userId] ?? null),
      findMany: vi.fn().mockResolvedValue([]),
    },
    studentRequest: { count: vi.fn().mockResolvedValue(0), groupBy: vi.fn().mockResolvedValue([]) },
    student: { count: vi.fn().mockResolvedValue(0) },
  };
  return { prisma, service: new AffairsService(prisma as unknown as PrismaService, fakeSettings()) };
}

const whereOfLast = (prisma: any) => prisma.studentRequestEvent.findMany.mock.calls.at(-1)[0].where;

describe('operations log scope', () => {
  it('a registrar or affairs staff member sees what they did, what was assigned to them and events on their requests', async () => {
    for (const role of ['REGISTRAR', 'AFFAIRS_STAFF']) {
      const { prisma, service } = setup();
      await service.operations({ id: 'u-staff', role }, 1);
      expect(whereOfLast(prisma)).toEqual({
        OR: [{ actorUserId: 'u-staff' }, { request: { assignedStaff: { userId: 'u-staff' } } }, { staffId: 'st-1' }],
      });
    }
  });

  it('the unit manager and the system admin see the whole unit (no filter), never more than request events', async () => {
    for (const user of [{ id: 'u-mgr', role: 'AFFAIRS_STAFF' }, { id: 'u-mgr', role: 'REGISTRAR' }, { id: 'u-admin', role: 'SYSTEM_ADMIN' }]) {
      const { prisma, service } = setup();
      await service.operations(user, 1);
      expect(whereOfLast(prisma)).toBeUndefined();
    }
  });

  it('a person with no staff profile still only sees events they performed or on requests assigned to them', async () => {
    const { prisma, service } = setup();
    await service.operations({ id: 'u-nobody', role: 'AFFAIRS_STAFF' }, 1);
    expect(whereOfLast(prisma)).toEqual({ OR: [{ actorUserId: 'u-nobody' }, { request: { assignedStaff: { userId: 'u-nobody' } } }] });
  });

  it('the home "latest events" use the same scope', async () => {
    const { prisma, service } = setup();
    await service.summary({ id: 'u-affairs', role: 'AFFAIRS_STAFF' });
    expect(whereOfLast(prisma)).toEqual({ OR: [{ actorUserId: 'u-affairs' }, { request: { assignedStaff: { userId: 'u-affairs' } } }, { staffId: 'st-2' }] });
    const mgr = setup();
    await mgr.service.summary({ id: 'u-mgr', role: 'AFFAIRS_STAFF' });
    expect(whereOfLast(mgr.prisma)).toBeUndefined();
  });

  it('paging is kept inside the scope', async () => {
    const { prisma, service } = setup();
    await service.operations({ id: 'u-staff', role: 'REGISTRAR' }, 3);
    const args = prisma.studentRequestEvent.findMany.mock.calls.at(-1)[0];
    expect(args).toMatchObject({ skip: 60, take: 31, where: { OR: expect.any(Array) } });
  });
});
