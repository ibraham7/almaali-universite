import { describe, expect, it } from 'vitest';
import { ForbiddenException } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { FinanceStaffGuard } from './finance-staff.guard.js';
import { PERMISSION_KEY } from '../access-control/permission.constants.js';

const ctx = (keys: string[] | undefined, user: { role?: string; roles?: string[] }) => {
  const handler = () => undefined;
  if (keys) Reflect.defineMetadata(PERMISSION_KEY, keys, handler);
  return { getHandler: () => handler, switchToHttp: () => ({ getRequest: () => ({ user }) }) } as never;
};
const guard = new FinanceStaffGuard(new Reflector());

describe('FinanceStaffGuard', () => {
  it('allows finance staff on finance endpoints', () => {
    expect(guard.canActivate(ctx(['finance.payments.view'], { role: 'FINANCE_STAFF', roles: ['EMPLOYEE', 'FINANCE_STAFF'] }))).toBe(true);
  });
  it('blocks system and super admins', () => {
    expect(() => guard.canActivate(ctx(['finance.payments.view'], { role: 'SYSTEM_ADMIN', roles: ['SUPER_ADMIN', 'SYSTEM_ADMIN'] }))).toThrow(ForbiddenException);
  });
  it('blocks other functional roles', () => {
    expect(() => guard.canActivate(ctx(['finance.reports.view'], { role: 'REGISTRAR', roles: ['EMPLOYEE', 'REGISTRAR'] }))).toThrow(ForbiddenException);
  });
  it('leaves student own endpoints (no permission metadata) untouched', () => {
    expect(guard.canActivate(ctx(undefined, { role: 'STUDENT', roles: ['STUDENT'] }))).toBe(true);
  });
});
