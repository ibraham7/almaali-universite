import { describe, expect, it } from 'vitest';
import { dueReminder } from './registration-reminders.service.js';

const end = new Date('2027-01-20T12:00:00Z');
const before = (days: number) => new Date(end.getTime() - days * 86_400_000);

describe('dueReminder', () => {
  it('fires at 7, 3 and 1 days', () => {
    expect(dueReminder(end, before(8), [7, 3, 1])).toBeNull();
    expect(dueReminder(end, before(7), [7, 3, 1])).toBe(7);
    expect(dueReminder(end, before(3.5), [7, 3, 1])).toBe(7);
    expect(dueReminder(end, before(3), [7, 3, 1])).toBe(3);
    expect(dueReminder(end, before(0.5), [7, 3, 1])).toBe(1);
  });
  it('zero turns a reminder off, and nothing is sent after the end', () => {
    expect(dueReminder(end, before(2), [7, 3, 0])).toBe(3);
    expect(dueReminder(end, before(0.5), [0, 0, 0])).toBeNull();
    expect(dueReminder(end, before(-1), [7, 3, 1])).toBeNull();
  });
});
