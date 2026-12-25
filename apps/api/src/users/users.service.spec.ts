import { Test, TestingModule } from '@nestjs/testing';
import { UsersService } from './users.service.js';
import { PrismaService } from '../prisma/prisma.service.js';

describe('UsersService', () => {
  let service: UsersService;
  const user = { findUnique: vi.fn() };

  beforeEach(async () => {
    user.findUnique.mockReset();
    const module: TestingModule = await Test.createTestingModule({
      providers: [UsersService, { provide: PrismaService, useValue: { user } }],
    }).compile();

    service = module.get<UsersService>(UsersService);
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  it('selects only login fields and avoids the optional lastLoginAt column', async () => {
    user.findUnique.mockResolvedValue(null);

    await service.findByEmail('student@example.edu');

    expect(user.findUnique).toHaveBeenCalledWith({
      where: { email: 'student@example.edu' },
      select: {
        id: true,
        email: true,
        username: true,
        passwordHash: true,
        failedLoginCount: true,
        lockedUntil: true,
        mfaEnabledAt: true,
        status: true,
        role: { select: { code: true } },
      },
    });
  });

  it('renames a staff account with an audit entry, and refuses students and empty names', async () => {
    const update = vi.fn(); const create = vi.fn();
    const prisma = { user: { findUnique: user.findUnique, update }, auditLog: { create }, $transaction: vi.fn(async (x: unknown[]) => x) };
    const s = new UsersService(prisma as never);
    user.findUnique.mockResolvedValue({ displayName: 'omar', student: null });
    await expect(s.updateName('u1', '  عمر   الأحمد ', 'admin')).resolves.toEqual({ id: 'u1', displayName: 'عمر الأحمد' });
    expect(update).toHaveBeenCalledWith({ where: { id: 'u1' }, data: { displayName: 'عمر الأحمد' } });
    expect(create).toHaveBeenCalledWith({ data: expect.objectContaining({ action: 'USER_NAME_UPDATED', entityId: 'u1', userId: 'admin' }) });
    await expect(s.updateName('u1', ' ', 'admin')).rejects.toThrow('الاسم');
    user.findUnique.mockResolvedValue({ displayName: null, student: { id: 's1' } });
    await expect(s.updateName('u2', 'اسم جديد', 'admin')).rejects.toThrow('الطالب');
    expect(update).toHaveBeenCalledTimes(1);
  });
});
