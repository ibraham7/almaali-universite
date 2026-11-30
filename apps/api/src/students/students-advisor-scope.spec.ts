import { NotFoundException } from '@nestjs/common';
import { describe, expect, it, vi } from 'vitest';
import { StudentsService } from './students.service.js';

// المشرف الأكاديمي يرى طلاب كلياته/برامجه فقط (قائمة الطلاب وملف الطالب).
function fakePrisma(options: { collegeIds?: string[]; inScope?: boolean } = {}) {
  const findMany = vi.fn().mockResolvedValue([]);
  const prisma = {
    student: {
      findMany,
      findUnique: vi.fn().mockResolvedValue({ id: 's1' }),
      count: vi.fn().mockResolvedValue(options.inScope === false ? 0 : 1),
      updateMany: vi.fn().mockResolvedValue({ count: 0 }),
    },
    advisorCollegeAssignment: { findMany: vi.fn().mockResolvedValue((options.collegeIds ?? ['c1']).map((collegeId) => ({ collegeId }))) },
    advisorProgramAssignment: { findMany: vi.fn().mockResolvedValue([]) },
    program: { findMany: vi.fn().mockResolvedValue([{ id: 'p1' }]) },
  };
  return { prisma, findMany };
}

describe('StudentsService: نطاق المشرف الأكاديمي', () => {
  it('findAll بلا advisorId لا يضيف أي شرط نطاق', async () => {
    const { prisma, findMany } = fakePrisma();
    await new StudentsService(prisma as never).findAll({});
    expect(findMany.mock.calls.at(-1)![0].where.AND).toBeUndefined();
  });

  it('findAll مع advisorId يحصر الطلاب بكليات المشرف وبرامجه', async () => {
    const { prisma, findMany } = fakePrisma({ collegeIds: ['c1'] });
    await new StudentsService(prisma as never).findAll({ advisorId: 'adv1' });
    const scope = findMany.mock.calls.at(-1)![0].where.AND[0];
    expect(scope.OR).toEqual([{ collegeId: { in: ['c1'] } }, { programId: { in: ['p1'] } }]);
  });

  it('مشرف بلا أي إسناد لا يرى أي طالب', async () => {
    const { prisma, findMany } = fakePrisma({ collegeIds: [] });
    prisma.program.findMany.mockResolvedValue([]);
    await new StudentsService(prisma as never).findAll({ advisorId: 'adv1' });
    expect(findMany.mock.calls.at(-1)![0].where.AND[0]).toEqual({ id: { in: [] } });
  });

  it('findById: طالب خارج النطاق يرجع «غير موجود»', async () => {
    const { prisma } = fakePrisma({ inScope: false });
    await expect(new StudentsService(prisma as never).findById('s1', 'adv1')).rejects.toBeInstanceOf(NotFoundException);
  });

  it('findById: طالب ضمن النطاق يُرجَع، وبلا advisorId لا يُفحص النطاق', async () => {
    const { prisma } = fakePrisma({ inScope: true });
    const service = new StudentsService(prisma as never);
    await expect(service.findById('s1', 'adv1')).resolves.toMatchObject({ id: 's1' });
    prisma.student.count.mockClear();
    await service.findById('s1');
    expect(prisma.student.count).not.toHaveBeenCalled();
  });
});
