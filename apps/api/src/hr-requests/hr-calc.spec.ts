import { canDecide, cleanFields, leaveDays, settleCustody } from './hr-calc';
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
  it('settles custody', () => {
    expect(settleCustody(1000, 700, 300)).toEqual({ shortage: 0, overspend: 0 });
    expect(settleCustody(1000, 600, 300)).toEqual({ shortage: 100, overspend: 0 });
    expect(settleCustody(1000, 1200, 0)).toEqual({ shortage: 0, overspend: 200 });
    expect(settleCustody(1000, 1200, 50).error).toBeTruthy();
    expect(settleCustody(1000, 800, 300).error).toBeTruthy();
  });
  it('accepts zero only for fields that allow it', () => {
    const f = HR_TYPES.CUSTODY_SETTLEMENT.fields;
    const base = { custodyDate: '2027-01-01', custodyAmount: '500', spentAmount: '500', details: 'x' };
    expect(cleanFields(f, { ...base, returnedAmount: '0' }).data?.returnedAmount).toBe('0');
    expect(cleanFields(f, { ...base, returnedAmount: '0', custodyAmount: '0' }).error).toContain('مبلغ غير صالح');
  });
});
