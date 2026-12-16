import { nextStatus } from './payment-order-calc';

describe('payment order transitions', () => {
  it('follows pending → activated → paid', () => {
    expect(nextStatus('activate', 'PENDING')).toBe('ACTIVATED');
    expect(nextStatus('pay', 'ACTIVATED')).toBe('PAID');
  });
  it('cannot pay before activation or after payment', () => {
    expect(nextStatus('pay', 'PENDING')).toBeNull();
    expect(nextStatus('pay', 'PAID')).toBeNull();
    expect(nextStatus('void', 'PAID')).toBeNull();
    expect(nextStatus('activate', 'REJECTED')).toBeNull();
  });
});
