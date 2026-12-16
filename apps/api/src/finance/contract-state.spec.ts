import { describe, expect, it } from 'vitest';
import { contractState } from './finance-contract.service.js';

const now = new Date('2027-03-01T00:00:00Z');
describe('contractState', () => {
  it('classifies', () => {
    expect(contractState({ status: 'ACTIVE', endDate: new Date('2027-12-31'), alertDays: 30 }, now).state).toBe('ACTIVE');
    expect(contractState({ status: 'ACTIVE', endDate: new Date('2027-03-20'), alertDays: 30 }, now)).toEqual({ state: 'EXPIRING', daysLeft: 19 });
    expect(contractState({ status: 'ACTIVE', endDate: new Date('2027-02-20'), alertDays: 30 }, now).state).toBe('EXPIRED');
    expect(contractState({ status: 'DRAFT', endDate: new Date('2027-02-20'), alertDays: 30 }, now).state).toBe('DRAFT');
    expect(contractState({ status: 'TERMINATED', endDate: new Date('2028-02-20'), alertDays: 30 }, now).state).toBe('TERMINATED');
  });
});
