import { describe, expect, it, vi } from 'vitest';

import { RegistrationValidationService } from './registration-validation.service.js';
import { PrismaService } from '../prisma/prisma.service.js';

describe('section capacity during confirmation', () => {
  it('accepts the last seat already reserved in the cart', async () => {
    const findUnique = vi.fn().mockResolvedValue({
      id: 'section',
      semesterId: 'semester',
      status: 'OPEN',
      enrolledCount: 40,
      maxCapacity: 40,
    });
    const service = new RegistrationValidationService({
      courseSection: { findUnique },
    } as unknown as PrismaService);

    expect((await service.validateSection('section', 'semester', true)).valid).toBe(true);
    expect((await service.validateSection('section', 'semester')).valid).toBe(false);
  });

  it('rejects an overbooked section even when a seat was reserved', async () => {
    const service = new RegistrationValidationService({
      courseSection: {
        findUnique: vi.fn().mockResolvedValue({
          id: 'section', semesterId: 'semester', status: 'OPEN',
          enrolledCount: 41, maxCapacity: 40,
        }),
      },
    } as unknown as PrismaService);

    expect((await service.validateSection('section', 'semester', true)).valid).toBe(false);
  });
});

describe('before the advisor approves', () => {
  const service = (paid: boolean) => {
    const prisma = {
      studentEnrollment: { findMany: vi.fn().mockResolvedValue([]), findUnique: vi.fn().mockResolvedValue({ studentId: 'st', semesterId: 'sem', items: [{ courseId: 'c3', sectionId: 'x', course: { code: 'C3', nameAr: 'مقرر سنة ثالثة' } }] }) },
      semesterInstallment: { findMany: vi.fn().mockResolvedValue([{ number: 1 }]) },
      studentPaymentException: { findMany: vi.fn().mockResolvedValue([]) },
      studentCharge: { findMany: vi.fn().mockResolvedValue([]) },
      financialAdjustment: { findMany: vi.fn().mockResolvedValue([]) },
      studentPayment: { findMany: vi.fn().mockResolvedValue(paid ? [{ studentId: 'st', installmentNo: 1 }] : []) },
    } as unknown as PrismaService;
    return new RegistrationValidationService(prisma);
  };

  it('stops an unpaid student and names every course above the allowed level', async () => {
    const s = service(false);
    vi.spyOn(s, 'validateCourseEligibility').mockResolvedValue({ valid: false, errors: ['outside'] } as never);
    const errors = await s.validateBeforeApproval('e');
    expect(errors).toHaveLength(2);
    expect(errors[1]).toContain('مقرر سنة ثالثة');
  });

  it('lets a paid student with allowed courses through', async () => {
    const s = service(true);
    vi.spyOn(s, 'validateCourseEligibility').mockResolvedValue({ valid: true, errors: [] } as never);
    expect(await s.validateBeforeApproval('e')).toEqual([]);
  });
});
