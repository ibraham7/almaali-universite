import { ForbiddenException, Injectable } from '@nestjs/common';
import { Prisma } from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { AccessControlService, type Actor } from '../access-control/access-control.service.js';

export interface DeletionCheck { id: string; name: string; blockers: string[] }
interface Column { t: string; c: string; kind: string }

// ما يخص الحساب وحده (أدواره وصلاحياته ونطاق إرشاده وإشعاراته): لا يمنع الحذف. ما يُحذف منها مع الحساب في remove()، والباقي سجل إرسال يبقى كما هو.
const OWN = new Set(['RoleAssignment.userId', 'UserPermissionOverride.userId', 'AdvisorProgramAssignment.advisorId', 'AdvisorCollegeAssignment.advisorId', 'AffairsStaff.userId', 'AffairsStaffService.staffId', 'AffairsNotification.userId', 'CalendarNotificationLog.userId']);
// سجل العمليات يُفحص وحده: ما سُجّل على الحساب نفسه لا يُعدّ ارتباطاً.
const SKIP_TABLES = new Set(['AuditLog']);

// أول نمط يطابق «الجدول.العمود» يحدد وصف الارتباط للمستخدم.
const LABELS: Array<[RegExp, string]> = [
  [/^Student\.userId$/, 'ملف طالب'], [/^Student\.advisorId$/, 'طلاب يرشدهم'], [/^Teacher\.userId$|^TeacherAvailability/, 'سجل مدرّس'], [/^HrEmployee\.userId$/, 'ملف وظيفي'],
  [/^Delegation/, 'تفويضات صلاحيات'], [/^(RoleAssignment|UserPermissionOverride)/, 'صلاحيات منحها لغيره'],
  [/^Hr|^SalaryProfile|^PayrollLine/, 'معاملات موارد بشرية'], [/^Library/, 'المكتبة'], [/^(Store|Custody|Asset)/, 'المستودعات والعهد'], [/^Letter/, 'مراسلات'], [/^Survey/, 'استبيانات'],
  [/^(Expense|Finance|Financial|Payment|Credit|StudentCharge|StudentPayment|Supplier|Budget)/, 'معاملات مالية'], [/^(Exam|Grade|CourseResult|StudentFinancialHold)/, 'امتحانات وعلامات'],
  [/^(StudentRequest|RequestReferral|StudentForm|StudentDataChange|IssuedDocument|Affairs)/, 'طلبات وشؤون الطلاب'], [/^Help/, 'أدلة الاستخدام'], [/^SupportTicket/, 'تذاكر الدعم'], [/^(Enrollment|AdvisorApproval)/, 'تسجيل المقررات'],
  [/^(Calendar|UniversityTerm)/, 'التقويم الجامعي'], [/^(Timetable|Scheduling|Lecture)/, 'الجداول والمحاضرات'], [/^StudyPlan/, 'الخطط الدراسية'], [/^Site/, 'محتوى الموقع'], [/^Academic/, 'الإعدادات الأكاديمية'], [/^Student/, 'بيانات الطلاب'], [/^Attachment/, 'مرفقات'],
];
export const linkLabel = (t: string, c: string) => LABELS.find(([re]) => re.test(`${t}.${c}`))?.[1] ?? 'سجلات أخرى في النظام';

@Injectable()
export class UserDeletionService {
  constructor(private readonly prisma: PrismaService, private readonly access: AccessControlService) {}

  // الارتباطات تُستخرج من بنية القاعدة نفسها، فأي جدول يُضاف لاحقاً يدخل في الفحص تلقائياً.
  private async links(db: Prisma.TransactionClient, ids: string[]) {
    const out = new Map<string, Set<string>>(ids.map((id) => [id, new Set<string>()]));
    // عضوية شؤون الطلاب لها رقم مستقل تُسنَد إليه الطلبات: نبحث عنه أيضاً ونرده لصاحبه.
    const owner = new Map(ids.map((id) => [id, id]));
    for (const s of await db.affairsStaff.findMany({ where: { userId: { in: ids } }, select: { id: true, userId: true } })) owner.set(s.id, s.userId);
    const columns = await db.$queryRaw<Column[]>`
      SELECT c.table_name::text AS t, c.column_name::text AS c, c.data_type::text AS kind FROM information_schema.columns c JOIN information_schema.tables b USING (table_schema, table_name)
      WHERE c.table_schema = 'public' AND b.table_type = 'BASE TABLE' AND ((c.data_type = 'text' AND c.column_name ~ '(Id|By)$') OR (c.data_type = 'ARRAY' AND c.udt_name = '_text') OR c.data_type = 'jsonb')`;
    const q = (name: string) => Prisma.raw(`"${name.replaceAll('"', '""')}"`);
    const wanted = Prisma.sql`unnest(${[...owner.keys()]}::text[]) AS u(id)`;
    const parts = columns.filter((x) => x.t !== 'User' && !SKIP_TABLES.has(x.t) && !OWN.has(`${x.t}.${x.c}`)).map((x) => {
      const col = Prisma.sql`x.${q(x.c)}`;
      const match = x.kind === 'text' ? Prisma.sql`${col} = u.id` : x.kind === 'ARRAY' ? Prisma.sql`${col} && ARRAY[u.id, 'USER:' || u.id]` : Prisma.sql`strpos(${col}::text, u.id) > 0`;
      return Prisma.sql`SELECT u.id, ${x.t}::text AS t, ${x.c}::text AS c FROM ${wanted} WHERE EXISTS (SELECT 1 FROM ${q(x.t)} x WHERE ${match})`;
    });
    for (let i = 0; i < parts.length; i += 60) {
      for (const r of await db.$queryRaw<Array<{ id: string; t: string; c: string }>>(Prisma.join(parts.slice(i, i + 60), ' UNION ALL '))) out.get(owner.get(r.id) ?? '')?.add(linkLabel(r.t, r.c));
    }
    const acted = await db.auditLog.groupBy({ by: ['userId', 'entity', 'entityId'], where: { userId: { in: ids } } });
    for (const a of acted) if (a.userId && !(a.entity === 'User' && a.entityId === a.userId)) out.get(a.userId)?.add('عمليات مسجّلة باسمه في سجل العمليات');
    return out;
  }

  async check(ids: string[], actor: Actor, db: Prisma.TransactionClient = this.prisma): Promise<DeletionCheck[]> {
    const users = await db.user.findMany({ where: { id: { in: [...new Set(ids)] } }, select: { id: true, displayName: true, username: true, email: true }, orderBy: { createdAt: 'desc' } });
    if (!users.length) return [];
    const links = await this.links(db, users.map((u) => u.id));
    return Promise.all(users.map(async (u) => {
      const blockers = [...(links.get(u.id) ?? [])];
      if (u.id === actor.id) blockers.unshift('هذا حسابك الحالي');
      else await this.access.assertCanTouchUser(actor, u.id).catch((e: unknown) => { if (!(e instanceof ForbiddenException)) throw e; blockers.unshift(e.message); });
      return { id: u.id, name: u.displayName || u.username || u.email, blockers };
    }));
  }

  // يحذف غير المرتبط فقط ويتخطى الباقي مع سببه. الفحص يُعاد داخل العملية نفسها قبل الحذف.
  async remove(ids: string[], actor: Actor) {
    return this.prisma.$transaction(async (tx) => {
      const rows = await this.check(ids, actor, tx);
      const free = rows.filter((r) => !r.blockers.length);
      const inIds = { in: free.map((r) => r.id) };
      if (free.length) {
        const accounts = await tx.user.findMany({ where: { id: inIds }, select: { id: true, username: true, email: true, role: { select: { code: true } } } });
        await tx.$executeRaw`SELECT set_config('app.allow_hard_delete', 'on', true)`;
        await tx.affairsNotification.deleteMany({ where: { userId: inIds } });
        await tx.affairsStaffService.deleteMany({ where: { staff: { userId: inIds } } });
        await tx.affairsStaff.deleteMany({ where: { userId: inIds } });
        await tx.roleAssignment.deleteMany({ where: { userId: inIds } });
        await tx.userPermissionOverride.deleteMany({ where: { userId: inIds } });
        await tx.user.deleteMany({ where: { id: inIds } });
        await tx.auditLog.createMany({ data: accounts.map((u) => ({ action: 'USER_DELETED', entity: 'User', entityId: u.id, userId: actor.id, details: JSON.stringify({ name: free.find((r) => r.id === u.id)?.name, username: u.username ?? u.email, role: u.role.code }) })) });
      }
      return { deleted: free.map((r) => r.name), skipped: rows.filter((r) => r.blockers.length) };
    }, { timeout: 30_000 });
  }
}
