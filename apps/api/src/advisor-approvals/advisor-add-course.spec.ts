import { BadRequestException } from '@nestjs/common';
import { describe, expect, it, vi } from 'vitest';
import { AdvisorApprovalsService } from './advisor-approvals.service.js';

// مقرر يرفضه فحص التسجيل: يصل المشرف كرفض بسببه، ويبقى الطلب بانتظار الموافقة.
const setup = (answer: unknown) => {
  const prisma = {
    advisorApproval: { findUnique: vi.fn(async () => ({ id: 'ap', advisorId: 'adv', status: 'PENDING', enrollmentId: 'en', enrollment: { status: 'PENDING', semesterId: 's', createdAt: new Date(), student: { userId: 'u' } } })) },
    studentEnrollment: { update: vi.fn(), updateMany: vi.fn() },
    enrollmentItem: { findFirst: vi.fn(async () => ({ id: 'it' })) },
    auditLog: { create: vi.fn() },
  };
  const enrollments = { addItem: vi.fn(async () => answer), dropItem: vi.fn(async () => answer) };
  const service = new AdvisorApprovalsService(prisma as never, enrollments as never, {} as never);
  return { service, prisma };
};

describe('advisor edits a pending registration', () => {
  const refusal = { success: false, errors: ['prerequisite first'] };
  it('a refused course is an error with its reason, never a success', async () => {
    const { service, prisma } = setup(refusal);
    const error = await service.addCourse('ap', 'adv', 'c', 'x').catch((e: unknown) => e);
    expect(error).toBeInstanceOf(BadRequestException);
    expect((error as BadRequestException).getResponse()).toMatchObject({ message: refusal.errors });
    expect(prisma.auditLog.create).not.toHaveBeenCalled();
    expect(prisma.studentEnrollment.updateMany).toHaveBeenCalledWith({ where: { id: 'en', status: 'DRAFT' }, data: { status: 'PENDING' } });
  });
  it('a refused removal is an error too', async () => {
    const { service, prisma } = setup(refusal);
    await expect(service.removeCourse('ap', 'adv', 'it')).rejects.toBeInstanceOf(BadRequestException);
    expect(prisma.auditLog.create).not.toHaveBeenCalled();
  });
});
