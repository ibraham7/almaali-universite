import { Reflector } from '@nestjs/core';
import { describe, expect, it } from 'vitest';
import { READ_ONLY_ROLES_KEY, ROLES_KEY } from '../../decorators/roles.decorator.js';
import { RolesGuard } from './roles.guard.js';

function ctx(opts: { role: string; method: string; handlerRoles?: string[]; classRoles?: string[]; classReadOnly?: string[] }) {
  const handler = () => undefined;
  class Controller {}
  if (opts.handlerRoles) Reflect.defineMetadata(ROLES_KEY, opts.handlerRoles, handler);
  if (opts.classRoles) Reflect.defineMetadata(ROLES_KEY, opts.classRoles, Controller);
  if (opts.classReadOnly) Reflect.defineMetadata(READ_ONLY_ROLES_KEY, opts.classReadOnly, Controller);
  return {
    getHandler: () => handler,
    getClass: () => Controller,
    switchToHttp: () => ({ getRequest: () => ({ user: { id: 'u', email: 'e', role: opts.role }, method: opts.method }) }),
  } as never;
}

describe('RolesGuard read-only roles', () => {
  const guard = new RolesGuard(new Reflector());
  const base = { classRoles: ['REGISTRAR', 'SYSTEM_ADMIN'], classReadOnly: ['ACADEMIC_AFFAIRS'] };

  it('lets a read-only role through on GET only', () => {
    expect(guard.canActivate(ctx({ ...base, role: 'ACADEMIC_AFFAIRS', method: 'GET' }))).toBe(true);
    for (const method of ['POST', 'PATCH', 'PUT', 'DELETE']) expect(guard.canActivate(ctx({ ...base, role: 'ACADEMIC_AFFAIRS', method }))).toBe(false);
  });

  it('ignores the read-only grant when the handler declares its own roles', () => {
    expect(guard.canActivate(ctx({ ...base, role: 'ACADEMIC_AFFAIRS', method: 'GET', handlerRoles: ['SYSTEM_ADMIN'] }))).toBe(false);
  });

  it('still honours normal roles and rejects others', () => {
    expect(guard.canActivate(ctx({ ...base, role: 'REGISTRAR', method: 'POST' }))).toBe(true);
    expect(guard.canActivate(ctx({ ...base, role: 'STUDENT', method: 'GET' }))).toBe(false);
  });
});
