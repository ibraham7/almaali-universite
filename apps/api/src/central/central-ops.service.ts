import { tr } from '../i18n/index.js';
import { BadRequestException, Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';
import type { Actor } from '../access-control/access-control.service.js';
import { dayVitals } from './central-calc.js';
import { CentralGate } from './central-gate.js';
import type { Q } from './central-modules.service.js';
import { SystemVitalsService } from './system-vitals.service.js';

const HOUR = 3_600_000;
// مراقبة النظام والنسخ الاحتياطي. النسخ والاختبار ينفّذهما عامل النسخ على الخادم، وهنا الطلب والنتيجة فقط.
@Injectable()
export class CentralOpsService {
  constructor(private readonly prisma: PrismaService, private readonly gate: CentralGate, private readonly vitals: SystemVitalsService) {}

  async system(actor: Actor, q: Q) {
    await this.gate.need(actor, 'central.system.view');
    const p = this.prisma; const now = new Date(); const days = [7, 30, 90].includes(Number(q.days)) ? Number(q.days) : 30; const since = new Date(+now - days * 24 * HOUR);
    const [rows, size, locked, lockEvents, accounts, active, total, summary] = await Promise.all([
      this.vitals.rows(now, days), p.$queryRaw<Array<{ bytes: number }>>`SELECT pg_database_size(current_database())::float8 AS bytes`,
      p.user.count({ where: { lockedUntil: { gt: now } } }), p.auditLog.count({ where: { action: 'ACCOUNT_LOCKED', createdAt: { gte: since } } }),
      p.user.count({ where: { status: 'ACTIVE' } }), p.user.count({ where: { lastLoginAt: { gte: new Date(+now - 24 * HOUR) } } }), p.auditLog.count(), this.vitals.read(now),
    ]);
    const list = dayVitals(rows, days, now); const requests = list.reduce((a, r) => a + r.requests, 0); const errors = list.reduce((a, r) => a + r.errors, 0);
    return { days, startedAt: new Date(+now - process.uptime() * 1000), databaseBytes: size[0].bytes, summary, requests, errors, errorRate: requests ? Math.round((errors / requests) * 10_000) / 100 : null, users: { locked, lockEvents, accounts, active }, auditEntries: total, rows: list };
  }

  async backups(actor: Actor) {
    await this.gate.need(actor, 'central.backup.view');
    const p = this.prisma; const now = Date.now();
    const [runs, last, tested, pending] = await Promise.all([
      p.backupRun.findMany({ orderBy: { createdAt: 'desc' }, take: 60 }), p.backupRun.findFirst({ where: { status: 'DONE', kind: { not: 'RESTORE_TEST' } }, orderBy: { finishedAt: 'desc' } }),
      p.backupRun.findFirst({ where: { status: 'DONE', kind: 'RESTORE_TEST' }, orderBy: { finishedAt: 'desc' } }), p.backupRun.findFirst({ where: { status: { in: ['REQUESTED', 'RUNNING'] } }, orderBy: { createdAt: 'asc' } }),
    ]);
    const age = last?.finishedAt ? now - +last.finishedAt : null;
    // طلب لم يستلمه أحد خلال ثلاث دقائق، أو لا تشغيل إطلاقاً: عامل النسخ لا يعمل على الخادم.
    const silent = !runs.length || (pending?.status === 'REQUESTED' && now - +pending.createdAt > 3 * 60_000);
    return {
      state: silent ? 'OFF' : age === null ? 'NONE' : age > 36 * HOUR ? 'OLD' : 'OK', lastAt: last?.finishedAt ?? null, testedAt: tested?.finishedAt ?? null, busy: Boolean(pending), canRun: await this.gate.can(actor, 'central.backup.create'),
      runs: runs.map((r) => ({ id: r.id, kind: r.kind, status: r.status, by: r.requestedByName, fileName: r.fileName, sizeBytes: r.sizeBytes === null ? null : Number(r.sizeBytes), note: r.note, createdAt: r.createdAt, finishedAt: r.finishedAt })),
    };
  }
  async requestBackup(actor: Actor, kind: unknown) {
    await this.gate.need(actor, 'central.backup.create');
    if (kind !== 'MANUAL' && kind !== 'RESTORE_TEST') throw new BadRequestException(tr('system:theRequestIsNotValid'));
    const p = this.prisma; if (await p.backupRun.count({ where: { status: { in: ['REQUESTED', 'RUNNING'] } } })) throw new BadRequestException(tr('system:aBackupIsAlreadyInProgressWait'));
    const user = await p.user.findUnique({ where: { id: actor.id }, select: { displayName: true, username: true, email: true } });
    const run = await p.backupRun.create({ data: { kind, requestedById: actor.id, requestedByName: user?.displayName?.trim() || user?.username || user?.email } });
    await p.auditLog.create({ data: { action: kind === 'MANUAL' ? 'BACKUP_REQUESTED' : 'BACKUP_TEST_REQUESTED', entity: 'BackupRun', entityId: run.id, userId: actor.id } });
    return { id: run.id };
  }
}
