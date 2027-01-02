import { Injectable, Logger, type OnModuleDestroy, type OnModuleInit } from '@nestjs/common';
import type { Actor } from '../access-control/access-control.service.js';
import { getAdvisorAllowedProgramIds, groupByAdvisor } from '../advisors/advisor-scope.js';
import type { Prisma } from '../generated/prisma/client.js';
import { trLater, type StoredTexts } from '../i18n/index.js';
import { notifyOnce, studentLabel } from '../notifications/notify.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { StudentsService } from '../students/students.service.js';
import { firstInstallment, missingRequiredInstallments } from './finance-gate.js';

const SWEEP_MS = 60 * 60 * 1000;
const KIND = 'FIRST_PAYMENT_UNPAID';
const NAMES_SHOWN = 5;
const LIST_LIMIT = 300;
const studentSelect = { id: true, universityId: true, fullName: true, firstName: true, middleName: true, familyName: true, status: true, advisorId: true, programId: true, collegeId: true, studyPlanId: true, semesterId: true } satisfies Prisma.StudentSelect;
type Student = Prisma.StudentGetPayload<{ select: typeof studentSelect }>;
type Unpaid = Student & { unpaidSemesterId: string; number: number; dueDate: Date; exception: 'PENDING' | 'APPROVED' | 'REJECTED' | null };

// المشرف يعرف من من طلابه لم يسدّد الدفعة الأولى دون أن يبحث عنهم: قائمة في صفحته، وإشعار مجمّع عن كل طالب مرة واحدة في الفصل.
@Injectable()
export class FirstPaymentAlertsService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger('FirstPaymentAlerts');
  private timer?: ReturnType<typeof setInterval>;
  private running = false;

  constructor(private readonly prisma: PrismaService, private readonly students: StudentsService) {}

  onModuleInit() {
    const run = () => this.sweep().catch((error: unknown) => this.logger.error(`First payment alerts failed: ${error instanceof Error ? error.message : String(error)}`));
    setTimeout(run, 40_000).unref();
    this.timer = setInterval(run, SWEEP_MS);
    this.timer.unref();
  }

  onModuleDestroy() {
    if (this.timer) clearInterval(this.timer);
  }

  // طلاب المشرف الذين لم يسدّدوا الدفعة الأولى ولم يُستثنوا، الأقدم موعداً أولاً.
  async mine(actor: Actor, today = new Date()) {
    const programs = await getAdvisorAllowedProgramIds(this.prisma, actor.id);
    const colleges = await this.prisma.advisorCollegeAssignment.findMany({ where: { advisorId: actor.id }, select: { collegeId: true } });
    const unpaid = await this.unpaid({ OR: [{ advisorId: actor.id }, { programId: { in: programs } }, { collegeId: { in: colleges.map((row) => row.collegeId) } }] });
    const rows = (await groupByAdvisor(this.prisma, unpaid)).get(actor.id) ?? [];
    rows.sort((a, b) => a.dueDate.getTime() - b.dueDate.getTime() || a.universityId.localeCompare(b.universityId));
    const day = new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate()));
    return {
      total: rows.length,
      rows: rows.slice(0, LIST_LIMIT).map((row) => ({
        universityId: row.universityId, name: row.fullName?.trim() || [row.firstName, row.middleName, row.familyName].filter(Boolean).join(' '),
        status: row.status, number: row.number, dueDate: row.dueDate, overdue: row.dueDate < day, exception: row.exception,
      })),
    };
  }

  // إشعار واحد في اليوم على الأكثر، ولا يصل إلا إذا وُجد طالب لم يُبلَّغ عنه المشرف في هذا الفصل.
  async sweep(now = new Date()): Promise<number> {
    if (this.running) return 0;
    this.running = true;
    try {
      const groups = await groupByAdvisor(this.prisma, (await this.unpaid({})).filter((row) => row.exception !== 'PENDING'));
      const told = await this.alreadyTold([...groups.keys()]);
      const date = now.toLocaleDateString('en-CA', { timeZone: 'Asia/Damascus' });
      let sent = 0;
      for (const [advisorId, all] of groups) {
        const fresh = all.filter((row) => !told.get(advisorId)?.has(keyOf(row)));
        if (!fresh.length) continue;
        const params = { count: fresh.length, names: fresh.slice(0, NAMES_SHOWN).map((row) => studentLabel(row)), keys: fresh.map(keyOf) };
        sent += await notifyOnce(this.prisma, [advisorId], {
          kind: KIND, title: trLater('finance:firstPaymentUnpaidTitle'),
          body: fresh.length > NAMES_SHOWN ? trLater('finance:firstPaymentUnpaidBodyMore', { ...params, more: fresh.length - NAMES_SHOWN }) : trLater('finance:firstPaymentUnpaidBody', params),
          link: '/advisor/student-registration', dedupeKey: `first-payment-unpaid:${date}`,
        });
      }
      return sent;
    } finally { this.running = false; }
  }

  // من أُبلغ عنهم كل مشرف سابقاً، محفوظون مع قيم الإشعار نفسه.
  private async alreadyTold(advisorIds: string[]): Promise<Map<string, Set<string>>> {
    const rows = await this.prisma.affairsNotification.findMany({ where: { userId: { in: advisorIds }, kind: KIND }, select: { userId: true, i18n: true } });
    const out = new Map<string, Set<string>>();
    for (const row of rows) {
      const keys = (row.i18n as unknown as StoredTexts | null)?.body?.params?.keys;
      const known = out.get(row.userId) ?? new Set<string>();
      if (Array.isArray(keys)) for (const key of keys) known.add(String(key));
      out.set(row.userId, known);
    }
    return out;
  }

  private async unpaid(where: Prisma.StudentWhereInput): Promise<Unpaid[]> {
    const students = await this.prisma.student.findMany({ where: { AND: [where, { status: { in: ['CONTINUING', 'PENDING_REGISTRATION'] } }] }, select: studentSelect });
    // المستجد بلا خطة يتبع الفصل الأول من الخطة التي سيُربط بها.
    const unlinked = students.filter((student) => !student.studyPlanId).map((student) => student.id);
    const preview = unlinked.length ? await this.students.approveRegistrationAuto({ studentIds: unlinked, dryRun: true }, '', true) : { rows: [] };
    const planned = new Map(preview.rows.map((row) => [row.studentId, row.semesterId ?? null]));
    const bySemester = new Map<string, Student[]>();
    for (const student of students) {
      const semesterId = student.studyPlanId ? student.semesterId : planned.get(student.id);
      if (semesterId) bySemester.set(semesterId, [...(bySemester.get(semesterId) ?? []), student]);
    }
    const plans = await this.prisma.semesterInstallment.findMany({ where: { semesterId: { in: [...bySemester.keys()] } }, select: { semesterId: true, number: true, dueDate: true } });
    const out: Unpaid[] = [];
    for (const [semesterId, group] of bySemester) {
      const plan = plans.filter((row) => row.semesterId === semesterId);
      const first = plan.find((row) => row.number === firstInstallment(plan));
      if (!first) continue;
      const missing = await missingRequiredInstallments(this.prisma, group.map((student) => student.id), semesterId);
      for (const student of group) if (missing.get(student.id)?.includes(first.number)) out.push({ ...student, unpaidSemesterId: semesterId, number: first.number, dueDate: first.dueDate, exception: null });
    }
    const exceptions = await this.prisma.studentPaymentException.findMany({ where: { studentId: { in: out.map((row) => row.id) } }, orderBy: { createdAt: 'asc' }, select: { studentId: true, status: true } });
    // طلب قائم أو مستخدم أهم من طلب مرفوض.
    const latest = new Map<string, Unpaid['exception']>();
    for (const row of exceptions) if (row.status !== 'REJECTED' || !latest.has(row.studentId)) latest.set(row.studentId, row.status);
    return out.map((row) => ({ ...row, exception: latest.get(row.id) ?? null }));
  }
}

const keyOf = (row: Unpaid) => `${row.id}:${row.unpaidSemesterId}`;
