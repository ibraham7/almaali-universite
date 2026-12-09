import { EventEmitter } from 'node:events';
import { describe, expect, it, vi } from 'vitest';
import { LIVE_CHANNEL, liveMessages, publishLive } from './live-notifications.js';
import { NotificationsHubService } from './notifications-hub.service.js';
import { notifyUsers } from '../affairs/affairs-notifications.js';

function fakeStream() {
  const req = new EventEmitter();
  const writes: string[] = [];
  const res: any = {
    writableEnded: false,
    headers: {} as Record<string, string>,
    status: vi.fn(),
    setHeader(name: string, value: string) { this.headers[name] = value; },
    flushHeaders: vi.fn(),
    write: (chunk: string) => { writes.push(chunk); return true; },
    end() { this.writableEnded = true; },
  };
  return { req: req as any, res, writes };
}

describe('live notifications', () => {
  it('publishes one pg_notify per batch of recipients, inside the given transaction client', async () => {
    const tx = { $executeRawUnsafe: vi.fn() };
    const ids = Array.from({ length: 130 }, (_, i) => `u${i}`);
    await publishLive(tx, ids, { kind: 'REQUEST_STATUS', title: 'تمت الموافقة على طلبك', body: 'x'.repeat(1000), requestId: 'r1' });
    expect(tx.$executeRawUnsafe).toHaveBeenCalledTimes(3);
    const [sql, channel, payload] = tx.$executeRawUnsafe.mock.calls[0];
    expect(sql).toBe('SELECT pg_notify($1, $2)');
    expect(channel).toBe(LIVE_CHANNEL);
    const message = JSON.parse(payload);
    expect(message.u).toHaveLength(60);
    expect(message.n.body).toHaveLength(300);
    expect(Buffer.byteLength(payload)).toBeLessThan(8000);
  });

  it('skips quietly when nobody is listed or the client cannot run SQL', async () => {
    const tx = { $executeRawUnsafe: vi.fn() };
    await publishLive(tx, [], { kind: 'X', title: 't' });
    await publishLive({}, ['a'], { kind: 'X', title: 't' });
    expect(tx.$executeRawUnsafe).not.toHaveBeenCalled();
    expect(liveMessages(['a'], { kind: 'X', title: 't' })).toEqual([{ u: ['a'], n: { kind: 'X', title: 't', body: null, requestId: null, link: null, level: null } }]);
  });

  it('notifyUsers writes the rows first, then publishes to the same recipients', async () => {
    const order: string[] = [];
    const tx = {
      affairsNotification: { createMany: vi.fn(async () => { order.push('write'); }) },
      $executeRawUnsafe: vi.fn(async () => { order.push('notify'); }),
    };
    await notifyUsers(tx, ['a', 'a', null], { kind: 'X', title: 't' });
    expect(order).toEqual(['write', 'notify']);
    expect(JSON.parse(tx.$executeRawUnsafe.mock.calls[0][2]).u).toEqual(['a']);
  });

  it('hub sends each notification only to the streams of its recipients, and cleans up on close', async () => {
    const hub = new NotificationsHubService();
    const a = fakeStream();
    const b = fakeStream();
    hub.attach('user-a', a.req, a.res);
    hub.attach('user-b', b.req, b.res);
    expect(a.res.headers['Content-Type']).toContain('text/event-stream');
    expect(a.res.headers['Cache-Control']).toContain('no-transform');

    hub.dispatch({ u: ['user-a'], n: { kind: 'X', title: 'مرحبا' } });
    expect(a.writes.some((w) => w.startsWith('event: notification') && w.includes('مرحبا'))).toBe(true);
    expect(b.writes.some((w) => w.startsWith('event: notification'))).toBe(false);

    a.req.emit('close');
    expect(a.res.writableEnded).toBe(true);
    expect(hub.connectionCount()).toBe(1);
    await hub.onModuleDestroy();
    expect(hub.connectionCount()).toBe(0);
  });
});
