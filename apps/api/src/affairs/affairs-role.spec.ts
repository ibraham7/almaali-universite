import { describe, expect, it, vi } from 'vitest';
import { BadRequestException, ForbiddenException } from '@nestjs/common';
import { AffairsService } from './affairs.service.js';
import { isAffairsStaffRole, loadRequestForAction } from './affairs-access.js';
import { UsersService } from '../users/users.service.js';
import { AccessControlService } from '../access-control/access-control.service.js';
import { fakeSettings } from './affairs-test-utils.js';
import type { PrismaService } from '../prisma/prisma.service.js';

const request = { id: 'r1', assignedStaff: { userId: 'u-staff' } };
const tx = { studentRequest: { findUnique: vi.fn().mockResolvedValue(request) } };

describe('affairs staff role (AFFAIRS_STAFF)', () => {
  it('registrar and affairs staff work on their own requests the same way; advisors and others do not', async () => {
    for (const role of ['REGISTRAR', 'AFFAIRS_STAFF']) {
      expect(isAffairsStaffRole(role)).toBe(true);
      await expect(loadRequestForAction(tx, 'r1', { id: 'u-staff', role })).resolves.toBe(request);
      await expect(loadRequestForAction(tx, 'r1', { id: 'someone-else', role })).rejects.toBeInstanceOf(ForbiddenException);
    }
    for (const role of ['STUDENT', 'SITE_EDITOR', 'ADVISOR', 'FINANCE_STAFF', 'HR_STAFF', 'LIBRARY_STAFF', 'QUALITY_OFFICE', 'SECRETARIAT', 'FACULTY_STAFF']) {
      expect(isAffairsStaffRole(role)).toBe(false);
      await expect(loadRequestForAction(tx, 'r1', { id: 'u-staff', role })).rejects.toBeInstanceOf(ForbiddenException);
    }
  });

  it('a staff profile can be added to a registrar or an affairs staff account, not to anyone else (advisors have their own workspace)', async () => {
    // userHasRole يسأل قاعدة البيانات: نوع الحساب أو دور وظيفي مسند ضمن المطلوب.
    const make = (code: string) => {
      const prisma: any = {
        user: {
          findUnique: vi.fn().mockResolvedValue({ id: 'u1', role: { code }, affairsStaff: null }),
          count: vi.fn(async ({ where }: any) => (where.AND[0].OR[0].role.code.in.includes(code) ? 1 : 0)),
        },
        affairsService: { count: vi.fn().mockResolvedValue(0) },
        affairsStaff: { create: vi.fn().mockResolvedValue({ id: 's1' }) }, auditLog: { create: vi.fn() },
      };
      return { prisma, service: new AffairsService(prisma as PrismaService, fakeSettings()) };
    };
    for (const code of ['REGISTRAR', 'AFFAIRS_STAFF']) {
      const { prisma, service } = make(code);
      await expect(service.createStaff({ userId: 'u1' } as never, { id: 'admin', role: 'SYSTEM_ADMIN' })).resolves.toMatchObject({ id: 's1' });
      expect(prisma.affairsStaff.create).toHaveBeenCalled();
    }
    for (const code of ['STUDENT', 'SITE_EDITOR', 'SYSTEM_ADMIN', 'ADVISOR', 'EMPLOYEE']) {
      const { service } = make(code);
      await expect(service.createStaff({ userId: 'u1' } as never, { id: 'admin', role: 'SYSTEM_ADMIN' })).rejects.toBeInstanceOf(BadRequestException);
    }
  });

  it('assigning the affairs staff job role to an employee account also creates its staff profile', async () => {
    const upsert = vi.fn().mockResolvedValue({});
    const prisma: any = {
      user: { findUnique: vi.fn().mockResolvedValue({ id: 'u9', role: { code: 'EMPLOYEE' } }) },
      jobRole: { findUnique: vi.fn().mockResolvedValue({ id: 'jr', code: 'AFFAIRS_STAFF', isActive: true, legacyRole: 'AFFAIRS_STAFF', permissions: [] }) },
      roleAssignment: { findFirst: vi.fn().mockResolvedValue(null), create: vi.fn().mockResolvedValue({ id: 'a1' }) },
      affairsStaff: { upsert }, auditLog: { create: vi.fn() },
    };
    const access = new AccessControlService(prisma as PrismaService);
    await expect(access.assign({ userId: 'u9', jobRoleId: 'jr' }, { id: 'admin', role: 'SYSTEM_ADMIN' })).resolves.toEqual({ id: 'a1' });
    expect(upsert).toHaveBeenCalledWith({ where: { userId: 'u9' }, update: {}, create: { userId: 'u9' } });
    // أنواع الحسابات لا تُسند كأدوار، والأدوار الوظيفية النظامية لا تُسند لحساب طالب.
    prisma.jobRole.findUnique.mockResolvedValue({ id: 'jr2', code: 'SYSTEM_ADMIN', isActive: true, legacyRole: 'SYSTEM_ADMIN', permissions: [] });
    await expect(access.assign({ userId: 'u9', jobRoleId: 'jr2' }, { id: 'admin', role: 'SYSTEM_ADMIN' })).rejects.toBeInstanceOf(BadRequestException);
    prisma.jobRole.findUnique.mockResolvedValue({ id: 'jr', code: 'AFFAIRS_STAFF', isActive: true, legacyRole: 'AFFAIRS_STAFF', permissions: [] });
    prisma.user.findUnique.mockResolvedValue({ id: 'u9', role: { code: 'STUDENT' } });
    await expect(access.assign({ userId: 'u9', jobRoleId: 'jr' }, { id: 'admin', role: 'SYSTEM_ADMIN' })).rejects.toBeInstanceOf(BadRequestException);
  });

  it('staff accounts are created with a basic account type only (no affairs profile at creation)', async () => {
    const create = vi.fn().mockResolvedValue({ id: 'u9' });
    const prisma: any = {
      student: { findUnique: vi.fn().mockResolvedValue(null) }, role: { findUnique: vi.fn().mockResolvedValue({ id: 'r1', code: 'EMPLOYEE', isActive: true }) },
      user: { create }, auditLog: { create: vi.fn() },
    };
    await new UsersService(prisma as PrismaService).createStaffUser({ displayName: 'موظف', username: 'Staff.One', password: 'a-long-password-1', roleCode: 'EMPLOYEE' }, 'admin');
    expect(create.mock.calls[0][0].data).toMatchObject({ username: 'staff.one' });
    expect(create.mock.calls[0][0].data.affairsStaff).toBeUndefined();
  });
});
