import { useEffect, useRef, useState } from 'react';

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
export function useLiveNotifications(onNotification: (item: LiveNotification) => void) {
  const [connected, setConnected] = useState(false);
  const handler = useRef(onNotification);
  useEffect(() => { handler.current = onNotification; }, [onNotification]);

  useEffect(() => {
    let stopped = false;
    let controller: AbortController | null = null;
    let timer: ReturnType<typeof setTimeout> | null = null;
    let delay = MIN_RETRY_MS;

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
          headers: { Authorization: `Bearer ${token}`, Accept: 'text/event-stream' },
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
            if (event === 'ready') { setConnected(true); delay = MIN_RETRY_MS; }
            if (event === 'notification') {
              try { handler.current(JSON.parse(data) as LiveNotification); } catch { /* حدث غير صالح */ }
            }
          }
        }
      } catch {
        // انقطاع أو خطأ شبكة: نعيد المحاولة أدناه
      }
      setConnected(false);
      schedule();
    };

    void connect();
    return () => {
      stopped = true;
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
