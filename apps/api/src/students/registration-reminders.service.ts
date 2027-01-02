import { Injectable, Logger, type OnModuleDestroy, type OnModuleInit } from '@nestjs/common';
import { AcademicSettingsService } from '../academic-settings/academic-settings.service.js';
import { defOf } from '../academic-settings/academic-settings.defs.js';
import { groupByAdvisor } from '../advisors/advisor-scope.js';
import type { Prisma } from '../generated/prisma/client.js';
import { trLater } from '../i18n/index.js';
import { LINKS, notifyOnce, studentLabel } from '../notifications/notify.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { sameTermSemesters, studentGroupWhere } from '../registration-periods/student-group.js';

const SWEEP_MS = 30 * 60 * 1000;
const DAY_MS = 86_400_000;
const NAMES_SHOWN = 5;
export const REMINDER_KEYS = ['registrationReminderFirst', 'registrationReminderSecond', 'registrationReminderLast'];

// التذكير المستحق الآن: أقرب موعد دخلنا فيه. من فاته موعد (توقف الخادم أو فترة قصيرة) يصله الأقرب وحده لا كلها. صفر يوقف التذكير.
export function dueReminder(end: Date, now: Date, days: number[]): number | null {
  const left = (end.getTime() - now.getTime()) / DAY_MS;
  if (left <= 0) return null;
  const reached = days.filter((day) => day > 0 && left <= day);
  return reached.length ? Math.min(...reached) : null;
}

const studentSelect = { id: true, userId: true, advisorId: true, programId: true, collegeId: true, universityId: true, fullName: true, firstName: true, middleName: true, familyName: true } satisfies Prisma.StudentSelect;
type Student = Prisma.StudentGetPayload<{ select: typeof studentSelect }>;
interface Batch { end: Date; day: number; students: Map<string, { student: Student; waiting: boolean }> }

// تذكير قبل نهاية التسجيل لمن لم يُثبَّت تسجيله ولمشرفه الأكاديمي. كل تذكير يصل مرة واحدة.
@Injectable()
export class RegistrationRemindersService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger('RegistrationReminders');
  private timer?: ReturnType<typeof setInterval>;
  private running = false;

  constructor(private readonly prisma: PrismaService) {}

  onModuleInit() {
    const run = () => this.sweep().catch((error: unknown) => this.logger.error(`Registration reminders failed: ${error instanceof Error ? error.message : String(error)}`));
    setTimeout(run, 25_000).unref();
    this.timer = setInterval(run, SWEEP_MS);
    this.timer.unref();
  }

  onModuleDestroy() {
    if (this.timer) clearInterval(this.timer);
  }

  async sweep(now = new Date()): Promise<number> {
    if (this.running) return 0;
    this.running = true;
    try {
      let sent = 0;
      for (const batch of await this.batches(now)) sent += await this.send(batch, now);
      return sent;
    } finally { this.running = false; }
  }

  // فترات تنتهي في اليوم نفسه تُجمع، فيصل المشرف إشعار واحد عن كل طلابه.
  private async batches(now: Date): Promise<Batch[]> {
    const open = await this.prisma.registrationPeriod.findMany({ where: { startDateTime: { lte: now }, endDateTime: { gt: now } }, select: { semesterId: true, endDateTime: true, studentGroup: true } });
    if (!open.length) return [];
    const semesters = new Map((await this.prisma.semester.findMany({
      where: { id: { in: open.map((period) => period.semesterId) } },
      select: { id: true, semesterNumber: true, academicYear: { select: { levelNumber: true, studyPlan: { select: { programId: true, program: { select: { collegeId: true, department: { select: { collegeId: true } } } } } } } } },
    })).map((semester) => [semester.id, semester]));
    const periods = open.flatMap((period) => { const semester = semesters.get(period.semesterId); return semester ? [{ ...period, semester }] : []; });
    const programs = periods.map(({ semester: { academicYear: { studyPlan } } }) => ({ programId: studyPlan.programId, collegeId: studyPlan.program.collegeId ?? studyPlan.program.department?.collegeId ?? null }));
    const settings = await new AcademicSettingsService(this.prisma).resolveMany<number>(REMINDER_KEYS, programs);
    const batches = new Map<string, Batch>();
    for (const [index, period] of periods.entries()) {
      const day = dueReminder(period.endDateTime, now, REMINDER_KEYS.map((key) => Number(settings[index][key] ?? defOf(key)!.whenUnset)));
      if (day === null) continue;
      const firstSemester = period.semester.academicYear.levelNumber === 1 && period.semester.semesterNumber === 1;
      const group = period.studentGroup === 'NEW' || period.studentGroup === 'CONTINUING' ? studentGroupWhere(period.studentGroup, await sameTermSemesters(this.prisma, period.semesterId)) : {};
      const rows = await this.prisma.student.findMany({
        where: {
          AND: [
            group,
            { status: { in: ['CONTINUING', 'PENDING_REGISTRATION'] } },
            // المستجد الذي لم يُربط بخطة بعد يتبع الفصل الأول من برنامجه.
            { OR: [{ semesterId: period.semesterId }, ...(firstSemester ? [{ status: 'PENDING_REGISTRATION' as const, studyPlanId: null, programId: programs[index].programId }] : [])] },
            { enrollments: { none: { semesterId: period.semesterId, status: 'CONFIRMED' } } },
          ],
        },
        select: { ...studentSelect, enrollments: { where: { semesterId: period.semesterId, status: 'PENDING' }, select: { id: true } } },
      });
      if (!rows.length) continue;
      const key = `${period.endDateTime.toISOString()}:${day}`;
      const batch = batches.get(key) ?? { end: period.endDateTime, day, students: new Map() };
      for (const { enrollments, ...student } of rows) batch.students.set(student.id, { student, waiting: enrollments.length > 0 });
      batches.set(key, batch);
    }
    return [...batches.values()];
  }

  private async send(batch: Batch, now: Date): Promise<number> {
    const dedupeKey = `registration-reminder:${batch.end.toISOString()}:${batch.day}`;
    const date = batch.end.toLocaleDateString('en-CA', { timeZone: 'Asia/Damascus' });
    const days = Math.ceil((batch.end.getTime() - now.getTime()) / DAY_MS);
    const entries = [...batch.students.values()];
    // من أرسل تسجيله وينتظر موافقة المشرف أنهى ما عليه: يُذكَّر مشرفه فقط.
    const students = entries.filter((entry) => !entry.waiting).map((entry) => entry.student.userId).filter((id): id is string => Boolean(id));
    let sent = await notifyOnce(this.prisma, students, { kind: 'REGISTRATION_REMINDER', title: trLater('students:registrationEndsSoonTitle', { days }), body: trLater('students:registrationEndsSoonBody', { date }), link: LINKS.studentRegistration, dedupeKey });
    for (const [advisorId, mine] of await groupByAdvisor(this.prisma, entries.map((entry) => entry.student))) {
      const names = mine.slice(0, NAMES_SHOWN).map((student) => studentLabel(student));
      const params = { date, count: mine.length, names };
      sent += await notifyOnce(this.prisma, [advisorId], {
        kind: 'REGISTRATION_REMINDER',
        title: trLater('students:registrationEndsSoonTitle', { days }),
        body: mine.length > NAMES_SHOWN ? trLater('students:unconfirmedStudentsMore', { ...params, more: mine.length - NAMES_SHOWN }) : trLater('students:unconfirmedStudents', params),
        link: '/advisor/student-registration', dedupeKey,
      });
    }
    return sent;
  }
}
