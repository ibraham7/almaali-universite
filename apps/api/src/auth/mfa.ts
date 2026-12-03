import { createCipheriv, createDecipheriv, createHash, createHmac, hkdfSync, randomBytes, randomInt, timingSafeEqual } from 'node:crypto';

// مصادقة ثنائية TOTP (RFC 6238): HMAC-SHA1، 6 أرقام، خطوة 30 ثانية. متوافقة مع Google/Microsoft Authenticator.
const STEP_SECONDS = 30;
const DIGITS = 6;
const ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
export const RECOVERY_CODE_COUNT = 10;

export function base32Encode(buffer: Buffer): string {
  let bits = 0, value = 0, out = '';
  for (const byte of buffer) {
    value = (value << 8) | byte; bits += 8;
    while (bits >= 5) { out += ALPHABET[(value >>> (bits - 5)) & 31]; bits -= 5; }
  }
  if (bits > 0) out += ALPHABET[(value << (5 - bits)) & 31];
  return out;
}

export function base32Decode(text: string): Buffer {
  let bits = 0, value = 0;
  const bytes: number[] = [];
  for (const char of text.replace(/=+$/, '').toUpperCase()) {
    const index = ALPHABET.indexOf(char);
    if (index < 0) throw new Error('invalid base32');
    value = (value << 5) | index; bits += 5;
    if (bits >= 8) { bytes.push((value >>> (bits - 8)) & 255); bits -= 8; }
  }
  return Buffer.from(bytes);
}

export function newSecret(): string { return base32Encode(randomBytes(20)); }

export function stepAt(ms: number): number { return Math.floor(ms / 1000 / STEP_SECONDS); }

export function totpAt(secret: string, step: number): string {
  const counter = Buffer.alloc(8);
  counter.writeBigUInt64BE(BigInt(step));
  const hmac = createHmac('sha1', base32Decode(secret)).update(counter).digest();
  const offset = hmac[hmac.length - 1] & 15;
  const code = ((hmac[offset] & 127) << 24) | (hmac[offset + 1] << 16) | (hmac[offset + 2] << 8) | hmac[offset + 3];
  return String(code % 10 ** DIGITS).padStart(DIGITS, '0');
}

// يعيد رقم الخطوة المطابقة (للسماح بنافذة ±1 لفارق الساعة) أو null. الخطوة المستعملة سابقاً (lastStep) ترفض لمنع إعادة استعمال الرمز.
export function verifyTotp(secret: string, input: string, lastStep: number | null | undefined, nowMs = Date.now()): number | null {
  const code = input.replace(/\s+/g, '');
  if (!/^\d{6}$/.test(code)) return null;
  const current = stepAt(nowMs);
  for (const step of [current - 1, current, current + 1]) {
    if (lastStep != null && step <= lastStep) continue;
    const expected = Buffer.from(totpAt(secret, step));
    const given = Buffer.from(code);
    if (expected.length === given.length && timingSafeEqual(expected, given)) return step;
  }
  return null;
}

export function otpauthUrl(secret: string, account: string, issuer = 'Al-Maali University'): string {
  return `otpauth://totp/${encodeURIComponent(issuer)}:${encodeURIComponent(account)}?secret=${secret}&issuer=${encodeURIComponent(issuer)}&algorithm=SHA1&digits=${DIGITS}&period=${STEP_SECONDS}`;
}

// تشفير السر في قاعدة البيانات (AES-256-GCM) بمفتاح مشتق من JWT_SECRET، فلا يُقرأ السر لو تسرّبت القاعدة وحدها.
function key(): Buffer {
  const secret = process.env.JWT_SECRET;
  if (!secret) throw new Error('JWT_SECRET must be configured');
  return Buffer.from(hkdfSync('sha256', secret, 'almaali-mfa', 'totp-secret-encryption', 32));
}

export function encryptSecret(secret: string): string {
  const iv = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', key(), iv);
  const body = Buffer.concat([cipher.update(secret, 'utf8'), cipher.final()]);
  return Buffer.concat([iv, cipher.getAuthTag(), body]).toString('base64');
}

export function decryptSecret(stored: string): string {
  const raw = Buffer.from(stored, 'base64');
  const decipher = createDecipheriv('aes-256-gcm', key(), raw.subarray(0, 12));
  decipher.setAuthTag(raw.subarray(12, 28));
  return Buffer.concat([decipher.update(raw.subarray(28)), decipher.final()]).toString('utf8');
}

// رموز الطوارئ: 10 رموز للاستعمال مرة واحدة، تُحفظ مجزّأة ولا تظهر إلا عند إنشائها.
export function newRecoveryCodes(): string[] {
  return Array.from({ length: RECOVERY_CODE_COUNT }, () => `${randomInt(0, 100000).toString().padStart(5, '0')}-${randomInt(0, 100000).toString().padStart(5, '0')}`);
}

export function hashRecoveryCode(code: string): string {
  return createHash('sha256').update(`almaali-recovery:${code.replace(/[\s-]/g, '')}`).digest('hex');
}

export function looksLikeRecoveryCode(input: string): boolean {
  return /^\d{5}-?\d{5}$/.test(input.trim());
}
