import { Injectable, Logger, type OnModuleDestroy, type OnModuleInit } from '@nestjs/common';
import type { NextFunction, Request, Response } from 'express';
import { PrismaService } from '../prisma/prisma.service.js';
import { vitals, WINDOW_DAYS } from './central-calc.js';

const FLUSH_MS = 60_000;

// بث الإشعارات اتصال يبقى مفتوحاً حتى 20 دقيقة. مدته ليست زمن رد، فلا يدخل في العدد ولا في المتوسط.
const isStream = (res: Response) => String(res.getHeader('content-type') ?? '').startsWith('text/event-stream');

// يقيس مدة تشغيل الخادم وزمن الرد، ويحفظ مجموع اليوم كل دقيقة. لا يسجّل من طلب ولا ماذا طلب.
@Injectable()
export class SystemVitalsService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(SystemVitalsService.name);
  private timer?: ReturnType<typeof setInterval>;
  private requests = 0; private totalMs = 0; private errors = 0; private last = performance.now();
  constructor(private readonly prisma: PrismaService) {}

  onModuleInit() {
    const run = () => this.flush().catch((e: unknown) => this.logger.error(`تعذر حفظ قياس التشغيل: ${e instanceof Error ? e.message : String(e)}`));
    this.timer = setInterval(run, FLUSH_MS); this.timer.unref();
  }
  onModuleDestroy() { if (this.timer) clearInterval(this.timer); }

  track = (req: Request, res: Response, next: NextFunction) => {
    // «/» فحص جاهزية آلي متكرر يخفّض المتوسط بلا معنى.
    if (req.method !== 'OPTIONS' && req.originalUrl !== '/') { const t = performance.now(); res.once('finish', () => { if (isStream(res)) return; this.requests += 1; this.totalMs += performance.now() - t; if (res.statusCode >= 500) this.errors += 1; }); }
    next();
  };

  async flush() {
    const now = performance.now(); const requests = this.requests; const ms = this.totalMs; const errors = this.errors; const up = Math.round((now - this.last) / 1000);
    const today = new Date(); const day = new Date(`${today.toISOString().slice(0, 10)}T00:00:00Z`);
    const add = { upSeconds: { increment: up }, requests: { increment: requests }, totalMs: { increment: Math.round(ms) }, errors: { increment: errors } };
    await this.prisma.systemDay.upsert({ where: { day }, update: add, create: { day, firstAt: new Date(+today - up * 1000), upSeconds: up, requests, totalMs: Math.round(ms), errors } });
    this.last = now; this.requests -= requests; this.totalMs -= ms; this.errors -= errors;
  }

  async read(now = new Date()) { return vitals(await this.rows(now, WINDOW_DAYS), now); }

  async rows(now: Date, days: number) {
    const rows = await this.prisma.systemDay.findMany({ where: { day: { gte: new Date(+now - (days + 1) * 86_400_000) } }, omit: { quality: true } });
    // ما لم يُحفظ بعد من الدقيقة الحالية.
    const today = now.toISOString().slice(0, 10); const pending = Math.round((performance.now() - this.last) / 1000);
    return rows.map((r) => (r.day.toISOString().slice(0, 10) === today ? { ...r, upSeconds: r.upSeconds + pending } : r));
  }
}
