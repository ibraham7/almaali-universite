import { canDecide, cleanFields, leaveDays } from './hr-calc';
import { HR_TYPES } from './hr-defs';

describe('hr calc', () => {
  it('counts leave days inclusively', () => {
    expect(leaveDays('2027-01-10', '2027-01-10')).toBe(1);
    expect(leaveDays('2027-01-10', '2027-01-14')).toBe(5);
  });
  it('validates fields', () => {
    const f = HR_TYPES.LEAVE.fields;
    expect(cleanFields(f, { leaveType: 'ANNUAL', from: '2027-01-10', to: '2027-01-12' }).data).toEqual({ leaveType: 'ANNUAL', from: '2027-01-10', to: '2027-01-12' });
    expect(cleanFields(f, { leaveType: 'X', from: '2027-01-10', to: '2027-01-12' }).error).toContain('قيمة غير مسموحة');
    expect(cleanFields(f, { leaveType: 'ANNUAL', from: 'abc', to: '2027-01-12' }).error).toContain('تاريخ غير صالح');
    expect(cleanFields(f, { leaveType: 'ANNUAL', from: '2027-01-10' }).error).toContain('مطلوب');
  });
  it('enforces sequential approvals', () => {
    const order = ['HR', 'DIRECTOR', 'FINANCE'];
    expect(canDecide(order, { HR: 'PENDING', DIRECTOR: 'PENDING', FINANCE: 'PENDING' }, 'HR')).toBe(true);
    expect(canDecide(order, { HR: 'PENDING', DIRECTOR: 'PENDING', FINANCE: 'PENDING' }, 'FINANCE')).toBe(false);
    expect(canDecide(order, { HR: 'APPROVED', DIRECTOR: 'APPROVED', FINANCE: 'PENDING' }, 'FINANCE')).toBe(true);
  });
});
