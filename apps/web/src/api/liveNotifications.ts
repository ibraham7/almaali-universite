import { useEffect, useRef, useState } from 'react';
import { language } from '../i18n';

const API_URL = import.meta.env.VITE_API_URL ?? 'http://localhost:3000';
const MIN_RETRY_MS = 3_000;
const MAX_RETRY_MS = 60_000;

export interface LiveNotification { kind: string; title: string; body?: string | null; requestId?: string | null; link?: string | null; level?: string | null }

// يقرأ أحداث SSE من نص متدفق: الحدث ينتهي بسطر فارغ، وأسطره «event:» و«data:».
function parseEvents(buffer: string): { events: { event: string; data: string }[]; rest: string } {
  const blocks = buffer.split(/\r?\n\r?\n/);
  const rest = blocks.pop() ?? '';
  const events = blocks.map((block) => {
    let event = 'message';
    const data: string[] = [];
    for (const line of block.split(/\r?\n/)) {
      if (line.startsWith('event:')) event = line.slice(6).trim();
      else if (line.startsWith('data:')) data.push(line.slice(5).trimStart());
    }
    return { event, data: data.join('\n') };
  });
  return { events, rest };
}

// بث الإشعارات لحظيًا من الخادم. التوثيق بترويسة Authorization (لهذا fetch وليس EventSource الذي لا يرسل ترويسات).
// يعيد الاتصال تلقائيًا بتأخير متزايد، ويعيد `connected` ليعرف المستدعي متى يعود للتحقق الدوري.
// تبويبات الدخول الواحد تتشارك اتصالاً واحداً: المتصفح يسمح بستة اتصالات للموقع، فلو أمسك كل تبويب اتصالاً دائماً لتوقفت الصفحات عن التحميل.
// التبويب الذي يملك القفل يتصل ويبث للبقية، وعند إغلاقه ينتقل القفل تلقائياً إلى غيره.
type Shared = { type: 'item'; item: LiveNotification } | { type: 'status'; on: boolean } | { type: 'hello' };
export function useLiveNotifications(onNotification: (item: LiveNotification) => void) {
  const [connected, setConnected] = useState(false);
  const handler = useRef(onNotification);
  useEffect(() => { handler.current = onNotification; }, [onNotification]);

  useEffect(() => {
    let stopped = false;
    let controller: AbortController | null = null;
    let timer: ReturnType<typeof setTimeout> | null = null;
    let delay = MIN_RETRY_MS;
    let leading = false;
    let online = false;
    let release: (() => void) | null = null;
    // الاسم من توقيع الدخول نفسه: تبويب بحساب آخر لا تصله إشعارات هذا الحساب.
    const session = localStorage.getItem('access_token')?.slice(-32) ?? '';
    const shared = Boolean(session) && 'locks' in navigator && typeof BroadcastChannel !== 'undefined';
    const name = `almaali-live-${session}`;
    const channel = shared ? new BroadcastChannel(name) : null;
    const tell = (message: Shared) => channel?.postMessage(message);
    const status = (on: boolean) => { online = on; setConnected(on); tell({ type: 'status', on }); };
    const receive = (item: LiveNotification) => { handler.current(item); tell({ type: 'item', item }); };
    if (channel) channel.onmessage = ({ data }: MessageEvent<Shared>) => {
      if (data.type === 'hello') { if (leading) tell({ type: 'status', on: online }); return; }
      if (leading) return;
      if (data.type === 'item') handler.current(data.item); else setConnected(data.on);
    };

    const schedule = () => {
      if (stopped) return;
      timer = setTimeout(() => void connect(), delay);
      delay = Math.min(delay * 2, MAX_RETRY_MS);
    };

    const connect = async () => {
      const token = localStorage.getItem('access_token');
      if (!token) { schedule(); return; }
      controller = new AbortController();
      try {
        const response = await fetch(`${API_URL}/affairs/notifications/stream`, {
          headers: { Authorization: `Bearer ${token}`, Accept: 'text/event-stream', 'Accept-Language': language },
          signal: controller.signal,
          cache: 'no-store',
        });
        // 401/403: لا فائدة من الإلحاح؛ نجرب بعد أطول مدة (قد يتجدد الدخول).
        if (!response.ok || !response.body) { if (response.status === 401 || response.status === 403) delay = MAX_RETRY_MS; throw new Error(String(response.status)); }
        const reader = response.body.getReader();
        const decoder = new TextDecoder();
        let buffer = '';
        for (;;) {
          const { value, done } = await reader.read();
          if (done) break;
          buffer += decoder.decode(value, { stream: true });
          const parsed = parseEvents(buffer);
          buffer = parsed.rest;
          for (const { event, data } of parsed.events) {
            if (event === 'ready') { status(true); delay = MIN_RETRY_MS; }
            if (event === 'notification') {
              try { receive(JSON.parse(data) as LiveNotification); } catch { /* حدث غير صالح */ }
            }
          }
        }
      } catch {
        // انقطاع أو خطأ شبكة: نعيد المحاولة أدناه
      }
      if (stopped) return;
      status(false);
      schedule();
    };

    const waiting = new AbortController();
    const lead = () => { if (stopped) return; leading = true; void connect(); };
    if (shared) {
      navigator.locks.request(name, { signal: waiting.signal }, () => new Promise<void>((resolve) => { release = resolve; if (stopped) resolve(); else lead(); })).catch(() => undefined);
      tell({ type: 'hello' });
    } else lead();
    return () => {
      stopped = true;
      waiting.abort();
      release?.();
      channel?.close();
      if (timer) clearTimeout(timer);
      controller?.abort();
    };
  }, []);

  return connected;
}

// يبثّه الجرس داخل الصفحة عند كل إشعار لحظي، فتحدّث الصفحة المفتوحة بياناتها بلا إعادة تحميل.
export const LIVE_NOTIFICATION_EVENT = 'almaali:live-notification';

export function announceLiveNotification(item: LiveNotification) {
  window.dispatchEvent(new CustomEvent<LiveNotification>(LIVE_NOTIFICATION_EVENT, { detail: item }));
}

// تحدّث الصفحة بياناتها عند وصول إشعار يخصها (حسب نوعه).
export function useLiveRefresh(reload: () => unknown, kinds: (kind: string) => boolean) {
  const reloadRef = useRef(reload);
  const kindsRef = useRef(kinds);
  useEffect(() => { reloadRef.current = reload; kindsRef.current = kinds; }, [reload, kinds]);
  useEffect(() => {
    const listener = (event: Event) => {
      const kind = (event as CustomEvent<LiveNotification>).detail?.kind;
      if (kind && kindsRef.current(kind)) void reloadRef.current();
    };
    window.addEventListener(LIVE_NOTIFICATION_EVENT, listener);
    return () => window.removeEventListener(LIVE_NOTIFICATION_EVENT, listener);
  }, []);
}
