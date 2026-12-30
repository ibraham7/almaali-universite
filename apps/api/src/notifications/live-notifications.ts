import type { StoredTexts } from '../i18n/index.js';

// بثّ الإشعارات لحظيًا. الإشعار يُكتب في الجدول ثم يُرسل pg_notify داخل نفس المعاملة:
// PostgreSQL لا يسلّم الـ NOTIFY إلا بعد نجاح المعاملة، ويُسقطه إن تراجعت. فلا يصل تنبيه عن إجراء لم يحدث.

export const LIVE_CHANNEL = 'almaali_notifications';

export interface LivePayload { kind: string; title: string; body?: string | null; requestId?: string | null; link?: string | null; level?: string | null; i18n?: StoredTexts }
export interface LiveMessage { u: string[]; n: LivePayload }

// حدّ حجم رسالة NOTIFY في PostgreSQL 8000 بايت. نقتطع النص ونقسّم المستلمين على دفعات.
const MAX_BODY = 300;
const IDS_PER_MESSAGE = 60;
// قيم الترجمة تُرسل إن كانت صغيرة. الإشعار الطويل يظهر بالعربية لحظياً، وبلغة المستخدم عند فتح القائمة.
const MAX_I18N_BYTES = 2500;

export function liveMessages(userIds: string[], input: LivePayload): LiveMessage[] {
  const n: LivePayload = {
    kind: input.kind,
    title: input.title.slice(0, 200),
    body: input.body ? input.body.slice(0, MAX_BODY) : null,
    requestId: input.requestId ?? null,
    link: input.link ?? null,
    level: input.level ?? null,
  };
  if (input.i18n && Buffer.byteLength(JSON.stringify(input.i18n)) <= MAX_I18N_BYTES) n.i18n = input.i18n;
  const out: LiveMessage[] = [];
  for (let i = 0; i < userIds.length; i += IDS_PER_MESSAGE) out.push({ u: userIds.slice(i, i + IDS_PER_MESSAGE), n });
  return out;
}

// `tx` هو عميل Prisma أو عميل المعاملة. عميل بلا $executeRawUnsafe (كالبدائل في الاختبارات) يُتجاوز بهدوء.
export async function publishLive(tx: any, userIds: string[], input: LivePayload) {
  if (!userIds.length || typeof tx?.$executeRawUnsafe !== 'function') return;
  for (const message of liveMessages(userIds, input)) {
    await tx.$executeRawUnsafe('SELECT pg_notify($1, $2)', LIVE_CHANNEL, JSON.stringify(message));
  }
}
