import { describe, expect, it } from 'vitest';
import { effectiveRoles, withRoles } from './account-types.js';

describe('account types and functional roles', () => {
  it('an employee with the registrar job role works as a registrar', () => {
    expect(effectiveRoles('EMPLOYEE', ['REGISTRAR'])).toEqual({ accountType: 'EMPLOYEE', roles: ['EMPLOYEE', 'REGISTRAR'], role: 'REGISTRAR' });
  });

  it('a faculty member with the advisor job role works as an advisor', () => {
    expect(effectiveRoles('FACULTY_STAFF', ['ADVISOR']).role).toBe('ADVISOR');
    expect(effectiveRoles('FACULTY_STAFF', []).role).toBe('FACULTY_STAFF');
  });

  it('the super admin is treated as a system admin everywhere', () => {
    const r = effectiveRoles('SUPER_ADMIN', []);
    expect(r.role).toBe('SYSTEM_ADMIN');
    expect(r.roles).toEqual(['SUPER_ADMIN', 'SYSTEM_ADMIN']);
  });

  it('with several job roles the higher-priority one leads the interface', () => {
    expect(effectiveRoles('EMPLOYEE', ['FINANCE_STAFF', 'ACADEMIC_AFFAIRS']).role).toBe('ACADEMIC_AFFAIRS');
  });

  it('user queries match the account type or an active assignment/delegation of the job role', () => {
    const where = withRoles(['SYSTEM_ADMIN', 'ADVISOR']) as { AND: Array<{ OR: Array<Record<string, any>> }> };
    const or = where.AND[0].OR;
    expect(or[0].role.code.in).toEqual(expect.arrayContaining(['SYSTEM_ADMIN', 'SUPER_ADMIN', 'ADVISOR']));
    expect(or[1].roleAssignments.some.jobRole.legacyRole.in).toEqual(['ADVISOR']);
    expect(or[2].delegationsReceived.some.jobRole.legacyRole.in).toEqual(['ADVISOR']);
    expect((withRoles(['SYSTEM_ADMIN']) as { AND: Array<{ OR: unknown[] }> }).AND[0].OR).toHaveLength(1);
  });
});
