import { BadRequestException } from '@nestjs/common';
import { describe, expect, it, vi } from 'vitest';
import { AccountService } from './account.service.js';

function setup() {
  const row = { email: 'a@almaali.test', phone: null, recoveryEmail: null, avatarMime: null, language: 'ar', displayName: 'مستخدم', student: null };
  const prisma = {
    user: {
      findUnique: vi.fn(async () => row),
      update: vi.fn(async ({ data }: { data: Partial<typeof row> }) => Object.assign(row, data)),
    },
    auditLog: { create: vi.fn(async () => ({})) },
    $transaction: vi.fn(async (steps: Promise<unknown>[]) => Promise.all(steps)),
  };
  return { prisma, service: new AccountService(prisma as never) };
}

describe('AccountService language', () => {
  it('saves the chosen language and nothing else', async () => {
    const { prisma, service } = setup();
    const result = await service.update('u1', { language: 'en' });
    expect(prisma.user.update).toHaveBeenCalledWith({ where: { id: 'u1' }, data: { language: 'en' } });
    expect(result.language).toBe('en');
  });

  it.each(['fr', '', 'AR', null])('rejects an unavailable language: %s', async (language) => {
    const { prisma, service } = setup();
    await expect(service.update('u1', { language: language as string })).rejects.toBeInstanceOf(BadRequestException);
    expect(prisma.user.update).not.toHaveBeenCalled();
  });

  it('keeps the language when other details are edited', async () => {
    const { prisma, service } = setup();
    await service.update('u1', { phone: '+963900000000' });
    expect(prisma.user.update).toHaveBeenCalledWith({ where: { id: 'u1' }, data: { phone: '+963900000000' } });
  });
});
