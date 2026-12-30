import { EventEmitter } from 'node:events';
import type { Request, Response } from 'express';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { PrismaService } from '../prisma/prisma.service.js';
import { SystemVitalsService } from './system-vitals.service.js';

function setup() {
  const upsert = vi.fn().mockResolvedValue({}); const service = new SystemVitalsService({ systemDay: { upsert } } as unknown as PrismaService);
  const request = (ms: number, { type = 'application/json; charset=utf-8', status = 200, url = '/students' } = {}) => {
    const res = Object.assign(new EventEmitter(), { statusCode: status, getHeader: (name: string) => (name.toLowerCase() === 'content-type' ? type : undefined) });
    service.track({ method: 'GET', originalUrl: url } as Request, res as unknown as Response, () => undefined);
    vi.advanceTimersByTime(ms); res.emit('finish');
  };
  const saved = async () => { await service.flush(); return upsert.mock.calls.at(-1)![0].create as { requests: number; totalMs: number; errors: number; upSeconds: number }; };
  return { request, saved };
}

describe('system vitals', () => {
  beforeEach(() => { vi.useFakeTimers({ toFake: ['performance', 'Date', 'setTimeout'] }); });
  afterEach(() => { vi.useRealTimers(); });

  it('averages ordinary requests and counts server errors only', async () => {
    const { request, saved } = setup(); request(100); request(300, { status: 500 }); request(50, { status: 404 });
    expect(await saved()).toMatchObject({ requests: 3, totalMs: 450, errors: 1 });
  });
  it('leaves the live notification stream out of the count and the average', async () => {
    const { request, saved } = setup(); request(100); request(20 * 60_000, { type: 'text/event-stream; charset=utf-8', url: '/affairs/notifications/stream' });
    expect(await saved()).toMatchObject({ requests: 1, totalMs: 100, upSeconds: 1200 });
  });
  it('still counts a stream request that fails before it opens', async () => {
    const { request, saved } = setup(); request(40, { status: 503, url: '/affairs/notifications/stream' });
    expect(await saved()).toMatchObject({ requests: 1, totalMs: 40, errors: 1 });
  });
  it('ignores the readiness check', async () => {
    const { request, saved } = setup(); request(5, { url: '/' }); expect(await saved()).toMatchObject({ requests: 0, totalMs: 0 });
  });
});
