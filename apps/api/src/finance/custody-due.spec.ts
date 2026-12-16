import { describe, expect, it } from 'vitest';
import { custodyDue } from './finance-custody.service.js';

describe('custodyDue', () => {
  const now = new Date('2026-05-10T10:00:00Z');
  it('states', () => {
    expect(custodyDue('OPEN', new Date('2026-05-09T00:00:00Z'), now).state).toBe('OVERDUE');
    expect(custodyDue('OPEN', new Date('2026-05-10T00:00:00Z'), now).state).toBe('SOON');
    expect(custodyDue('OPEN', new Date('2026-05-13T00:00:00Z'), now).state).toBe('SOON');
    expect(custodyDue('OPEN', new Date('2026-05-14T00:00:00Z'), now).state).toBe('OK');
    expect(custodyDue('SETTLED', new Date('2020-01-01T00:00:00Z'), now).state).toBe('CLOSED');
  });
});
