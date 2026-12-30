import { Injectable, Logger, OnModuleDestroy } from '@nestjs/common';
import type { Request, Response } from 'express';
import { Client } from 'pg';
import { readTexts, requestLanguage, type Language } from '../i18n/index.js';
import { LIVE_CHANNEL, type LiveMessage } from './live-notifications.js';

const HEARTBEAT_MS = 25_000;
// الاتصال يُغلق بعد مدة فيعيد المتصفح فتحه بالتوكن الحالي: لا يبقى بث مفتوح بعد انتهاء صلاحية الدخول.
const MAX_STREAM_MS = 20 * 60_000;
const MAX_STREAMS_PER_USER = 6;
const RECONNECT_MS = 5_000;

interface Stream { res: Response; language: Language; close: () => void }

// يستمع لقناة PostgreSQL ويوزّع كل إشعار على اتصالات (SSE) صاحبه المفتوحة في هذه العملية.
@Injectable()
export class NotificationsHubService implements OnModuleDestroy {
  private readonly logger = new Logger('LiveNotifications');
  private readonly streams = new Map<string, Set<Stream>>();
  private client: Client | null = null;
  private starting: Promise<void> | null = null;
  private stopped = false;
  private retryTimer: NodeJS.Timeout | null = null;

  // يفتح بث الإشعارات لمستخدم: ترويسات SSE، نبضة دورية، وإغلاق نظيف عند انقطاع المتصفح.
  attach(userId: string, req: Request, res: Response) {
    void this.ensureListening();
    res.status(200);
    res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
    // no-transform: يمنع ضغط الرد (compression) فيصل كل حدث فورًا. X-Accel-Buffering: يمنع nginx من تجميعه.
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');
    res.setHeader('X-Accel-Buffering', 'no');
    res.flushHeaders();
    res.write('retry: 5000\n\nevent: ready\ndata: {}\n\n');

    const set = this.streams.get(userId) ?? new Set<Stream>();
    this.streams.set(userId, set);
    if (set.size >= MAX_STREAMS_PER_USER) set.values().next().value?.close();

    const heartbeat = setInterval(() => res.write(': ping\n\n'), HEARTBEAT_MS);
    const lifetime = setTimeout(() => close(), MAX_STREAM_MS);
    let closed = false;
    const stream: Stream = { res, language: requestLanguage(req), close: () => close() };
    const close = () => {
      if (closed) return;
      closed = true;
      clearInterval(heartbeat);
      clearTimeout(lifetime);
      set.delete(stream);
      if (!set.size) this.streams.delete(userId);
      if (!res.writableEnded) res.end();
    };
    set.add(stream);
    req.on('close', close);
  }

  // يُستدعى لكل رسالة من القناة (ومباشرة في الاختبارات).
  dispatch(message: LiveMessage) {
    const data = (language: Language) => `event: notification\ndata: ${JSON.stringify(readTexts(message.n, language))}\n\n`;
    for (const userId of message.u) {
      for (const stream of this.streams.get(userId) ?? []) stream.res.write(data(stream.language));
    }
  }

  connectionCount() {
    let total = 0;
    for (const set of this.streams.values()) total += set.size;
    return total;
  }

  // اتصال واحد مخصص للاستماع، يُفتح عند أول بث ويُعاد فتحه تلقائيًا إن انقطع.
  private ensureListening(): Promise<void> {
    if (this.client || this.stopped || !process.env.DATABASE_URL) return Promise.resolve();
    this.starting ??= this.connect().finally(() => { this.starting = null; });
    return this.starting;
  }

  private async connect() {
    const client = new Client({ connectionString: process.env.DATABASE_URL });
    const retry = (error?: unknown) => {
      if (error) this.logger.warn(`انقطع الاستماع للإشعارات: ${error instanceof Error ? error.message : String(error)}`);
      if (this.client === client) this.client = null;
      client.removeAllListeners();
      void client.end().catch(() => undefined);
      if (!this.stopped && !this.retryTimer) {
        this.retryTimer = setTimeout(() => { this.retryTimer = null; void this.ensureListening(); }, RECONNECT_MS);
      }
    };
    client.on('error', retry);
    client.on('end', () => retry());
    client.on('notification', (msg) => {
      if (msg.channel !== LIVE_CHANNEL || !msg.payload) return;
      try { this.dispatch(JSON.parse(msg.payload) as LiveMessage); } catch { /* رسالة غير صالحة: تُتجاهل */ }
    });
    try {
      await client.connect();
      await client.query(`LISTEN ${LIVE_CHANNEL}`);
      this.client = client;
    } catch (error) {
      retry(error);
    }
  }

  async onModuleDestroy() {
    this.stopped = true;
    if (this.retryTimer) clearTimeout(this.retryTimer);
    for (const set of this.streams.values()) for (const stream of [...set]) stream.close();
    const client = this.client;
    this.client = null;
    if (client) { client.removeAllListeners(); await client.end().catch(() => undefined); }
  }
}
