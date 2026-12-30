import { tr, trTerm } from '../i18n/index.js';
import { BadRequestException, Body, Controller, Delete, Get, Injectable, Module, NotFoundException, Param, Post, Put, Req, UseGuards } from '@nestjs/common';
import { PrismaModule } from '../prisma/prisma.module.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { AccessControlModule } from '../access-control/access-control.module.js';
import type { Actor } from '../access-control/access-control.service.js';
import { PermissionGuard, RequirePermission } from '../access-control/require-permission.js';
import { JwtGuard } from '../auth/guards/jwt/jwt.guard.js';
import { dateOrNull, day, need, text } from '../hr/hr-core.service.js';
import { localToday } from '../teaching/attendance-calc.js';

type B = Record<string, unknown>;
const KEY = 'reminders.items.manage'; const pick = (v: unknown, list: string[], label: string) => { const s = String(v ?? list[0]); if (!list.includes(s)) throw new BadRequestException(tr('common:labelIsNotValid', { label: trTerm(label) })); return s; };
// كم دقيقة يبقى الذكر قبل أن يتبدّل (تقابلها مهلة التحديث في TodayReminder بالواجهة).
const DHIKR_MINUTES = 10;
export const dhikrAt = <T>(list: T[], now = Date.now()): T | null => (list.length ? list[Math.floor(now / (DHIKR_MINUTES * 60_000)) % list.length] : null);
export const damascusHour = (now = new Date()) => Number(new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Damascus', hour: '2-digit', hourCycle: 'h23' }).format(now));

@Injectable()
export class RemindersService {
  constructor(private readonly prisma: PrismaService) {}
  async all() { return (await this.prisma.reminder.findMany({ orderBy: [{ kind: 'desc' }, { createdAt: 'desc' }] })).map((r) => ({ ...r, startsOn: day(r.startsOn), endsOn: day(r.endsOn) })); }
  async save(b: B, id?: string) {
    const startsOn = dateOrNull(b.startsOn, 'من'); const endsOn = dateOrNull(b.endsOn, 'إلى'); if (startsOn && endsOn && endsOn < startsOn) throw new BadRequestException(tr('common:theEndDateIsBeforeTheStart')); const kind = pick(b.kind, ['DHIKR', 'REMINDER'], 'النوع');
    const data = { kind, text: need(b.text, 'النص', 600), source: text(b.source, 200), audience: pick(b.audience, ['ALL', 'STUDENTS', 'STAFF'], 'الفئة'), period: kind === 'DHIKR' ? pick(b.period, ['ANY', 'MORNING', 'EVENING'], 'الوقت') : 'ANY', startsOn, endsOn, isActive: b.isActive === undefined ? true : Boolean(b.isActive) };
    if (id && !(await this.prisma.reminder.count({ where: { id } }))) throw new NotFoundException(tr('common:theItemDoesNotExist')); return id ? this.prisma.reminder.update({ where: { id }, data }) : this.prisma.reminder.create({ data });
  }
  async remove(id: string) { await this.prisma.reminder.deleteMany({ where: { id } }); return { ok: true }; }
  // ما يظهر الآن لهذا المستخدم: ذكر واحد يتبدّل كل عشر دقائق، وكل التذكيرات السارية.
  async today(a: Actor) {
    const d = new Date(`${localToday()}T00:00:00Z`); const h = damascusHour(); const part = h >= 4 && h < 12 ? 'MORNING' : h >= 15 ? 'EVENING' : 'ANY';
    const rows = await this.prisma.reminder.findMany({ where: { isActive: true, audience: { in: ['ALL', a.role === 'STUDENT' ? 'STUDENTS' : 'STAFF'] }, period: { in: ['ANY', part] }, AND: [{ OR: [{ startsOn: null }, { startsOn: { lte: d } }] }, { OR: [{ endsOn: null }, { endsOn: { gte: d } }] }] }, orderBy: [{ createdAt: 'asc' }, { id: 'asc' }], select: { id: true, kind: true, text: true, source: true } });
    return { dhikr: dhikrAt(rows.filter((r) => r.kind === 'DHIKR')), reminders: rows.filter((r) => r.kind === 'REMINDER') };
  }
}

@Controller('reminders')
@UseGuards(JwtGuard, PermissionGuard)
export class RemindersController {
  constructor(private readonly reminders: RemindersService) {}
  @Get('today') today(@Req() r: { user: Actor }) { return this.reminders.today(r.user); }
  @Get() @RequirePermission(KEY) all() { return this.reminders.all(); }
  @Post() @RequirePermission(KEY) create(@Body() b: B) { return this.reminders.save(b ?? {}); }
  @Put(':id') @RequirePermission(KEY) update(@Param('id') id: string, @Body() b: B) { return this.reminders.save(b ?? {}, id); }
  @Delete(':id') @RequirePermission(KEY) remove(@Param('id') id: string) { return this.reminders.remove(id); }
}

@Module({ imports: [PrismaModule, AccessControlModule], controllers: [RemindersController], providers: [RemindersService] })
export class RemindersModule {}
