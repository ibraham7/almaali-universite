import { describe, expect, it } from 'vitest';
import { ForbiddenException } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { FinanceStaffGuard, financeAccess } from './finance-staff.guard.js';
import { PERMISSION_KEY } from '../access-control/permission.constants.js';

type Src = { type: string };
const ALL = ['finance.payments.view', 'finance.payments.create', 'finance.reports.view', 'finance.adjustments.approve', 'finance.indicators.view'];
// صلاحيات فعلية مصطنعة: مدير النظام يملك كل شيء من دوره الأساسي (BASE)، ويمكن إضافة منح صريح.
const access = (legacyRole: string, explicit: Record<string, string> = {}) => ({
  effective: async () => ({
    user: { legacyRole },
    items: ALL.map((key) => {
      const sources: Src[] = [];
      if (legacyRole === 'SYSTEM_ADMIN' || legacyRole === 'SUPER_ADMIN') sources.push({ type: 'BASE' });
      if (explicit[key]) sources.push({ type: explicit[key] });
      return { key, denied: null, sources };
    }),
  }),
}) as never;
const ctx = (keys: string[] | undefined, user: { id: string; role?: string; roles?: string[] }) => {
  const handler = () => undefined;
  if (keys) Reflect.defineMetadata(PERMISSION_KEY, keys, handler);
  return { getHandler: () => handler, switchToHttp: () => ({ getRequest: () => ({ user }) }) } as never;
};
const admin = { id: 'a', role: 'SYSTEM_ADMIN', roles: ['SUPER_ADMIN', 'SYSTEM_ADMIN'] };

describe('finance access rule', () => {
  it('finance staff works by their permissions', async () => {
    const g = new FinanceStaffGuard(new Reflector(), access('EMPLOYEE', { 'finance.payments.view': 'ROLE' }));
    await expect(g.canActivate(ctx(['finance.payments.view'], { id: 'f', role: 'FINANCE_STAFF', roles: ['EMPLOYEE', 'FINANCE_STAFF'] }))).resolves.toBe(true);
  });
  it('admin sees general indicators only', async () => {
    const g = new FinanceStaffGuard(new Reflector(), access('SYSTEM_ADMIN'));
    await expect(g.canActivate(ctx(['finance.reports.view', 'finance.indicators.view'], admin))).resolves.toBe(true);
    await expect(g.canActivate(ctx(['finance.reports.view'], admin))).rejects.toThrow(ForbiddenException);
    await expect(g.canActivate(ctx(['finance.payments.create'], admin))).rejects.toThrow(ForbiddenException);
    await expect(g.canActivate(ctx(['finance.adjustments.approve'], admin))).rejects.toThrow(ForbiddenException);
  });
  it('admin explicitly granted reports can open reports, still cannot modify', async () => {
    const g = new FinanceStaffGuard(new Reflector(), access('SYSTEM_ADMIN', { 'finance.reports.view': 'GRANT' }));
    await expect(g.canActivate(ctx(['finance.reports.view'], admin))).resolves.toBe(true);
    await expect(g.canActivate(ctx(['finance.payments.create'], admin))).rejects.toThrow(ForbiddenException);
  });
  it('another employee gets access through delegation', async () => {
    const reg = { id: 'r', role: 'REGISTRAR', roles: ['EMPLOYEE', 'REGISTRAR'] };
    const none = new FinanceStaffGuard(new Reflector(), access('EMPLOYEE'));
    await expect(none.canActivate(ctx(['finance.payments.view'], reg))).rejects.toThrow(ForbiddenException);
    const delegated = new FinanceStaffGuard(new Reflector(), access('EMPLOYEE', { 'finance.payments.view': 'DELEGATION' }));
    await expect(delegated.canActivate(ctx(['finance.payments.view'], reg))).resolves.toBe(true);
  });
  it('student own endpoints are untouched', async () => {
    const g = new FinanceStaffGuard(new Reflector(), access('STUDENT'));
    await expect(g.canActivate(ctx(undefined, { id: 's', role: 'STUDENT', roles: ['STUDENT'] }))).resolves.toBe(true);
  });
  it('lists what an admin can use', async () => {
    const r = await financeAccess(access('SYSTEM_ADMIN'), admin);
    expect([...r.keys]).toEqual(['finance.indicators.view']);
  });
});
