import { describe, expect, it } from 'vitest';
import { base32Decode, base32Encode, decryptSecret, encryptSecret, hashRecoveryCode, looksLikeRecoveryCode, newRecoveryCodes, newSecret, otpauthUrl, totpAt, verifyTotp } from './mfa.js';

// متجهات اختبار RFC 6238 (SHA1، السر ASCII "12345678901234567890"): آخر 6 أرقام من الرموز الرسمية ذات الـ8 أرقام.
const RFC_SECRET = base32Encode(Buffer.from('12345678901234567890'));

describe('TOTP', () => {
  it('matches the RFC 6238 test vectors', () => {
    expect(totpAt(RFC_SECRET, Math.floor(59 / 30))).toBe('287082');
    expect(totpAt(RFC_SECRET, Math.floor(1111111109 / 30))).toBe('081804');
    expect(totpAt(RFC_SECRET, Math.floor(1234567890 / 30))).toBe('005924');
    expect(totpAt(RFC_SECRET, Math.floor(20000000000 / 30))).toBe('353130');
  });

  it('round-trips base32', () => {
    const buffer = Buffer.from('hello-world-1234');
    expect(base32Decode(base32Encode(buffer)).equals(buffer)).toBe(true);
    expect(() => base32Decode('not*base32')).toThrow();
  });

  it('accepts the current and adjacent steps only', () => {
    const now = 1_700_000_000_000;
    const step = Math.floor(now / 30000);
    expect(verifyTotp(RFC_SECRET, totpAt(RFC_SECRET, step), null, now)).toBe(step);
    expect(verifyTotp(RFC_SECRET, totpAt(RFC_SECRET, step - 1), null, now)).toBe(step - 1);
    expect(verifyTotp(RFC_SECRET, totpAt(RFC_SECRET, step + 1), null, now)).toBe(step + 1);
    expect(verifyTotp(RFC_SECRET, totpAt(RFC_SECRET, step - 2), null, now)).toBeNull();
    expect(verifyTotp(RFC_SECRET, '12345', null, now)).toBeNull();
    expect(verifyTotp(RFC_SECRET, 'abcdef', null, now)).toBeNull();
  });

  it('rejects a code that was already used (replay)', () => {
    const now = 1_700_000_000_000;
    const step = Math.floor(now / 30000);
    const code = totpAt(RFC_SECRET, step);
    expect(verifyTotp(RFC_SECRET, code, step, now)).toBeNull();
    expect(verifyTotp(RFC_SECRET, code, step - 1, now)).toBe(step);
  });

  it('encrypts the secret at rest and fails on tampering', () => {
    process.env.JWT_SECRET = 'test-secret-test-secret-test-secret-1234';
    const secret = newSecret();
    const stored = encryptSecret(secret);
    expect(stored).not.toContain(secret);
    expect(decryptSecret(stored)).toBe(secret);
    const raw = Buffer.from(stored, 'base64'); raw[raw.length - 1] ^= 1;
    expect(() => decryptSecret(raw.toString('base64'))).toThrow();
  });

  it('builds an otpauth URL and recovery codes', () => {
    expect(otpauthUrl('ABC', 'admin')).toContain('secret=ABC');
    const codes = newRecoveryCodes();
    expect(new Set(codes).size).toBe(10);
    expect(codes.every(looksLikeRecoveryCode)).toBe(true);
    expect(hashRecoveryCode(codes[0])).toBe(hashRecoveryCode(codes[0].replace('-', ' ')));
    expect(looksLikeRecoveryCode('123456')).toBe(false);
  });
});
