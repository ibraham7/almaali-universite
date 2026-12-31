// البيانات التجريبية الكاملة: معاينة، تطبيق، إزالة.
//   preview  يعرض ما سيُحذف وما سيُضاف دون أي تغيير.
//   apply    يحذف كل الحسابات الحالية ويضيف الحسابات والبيانات التجريبية. يلزمه DEMO_PASSWORD و CONFIRM=YES.
//   quality  يضيف بيانات مكتب الجودة فقط فوق الموجود، بلا حذف ولا تعديل على أي حساب. بلا CONFIRM=YES يعرض فقط.
//   graduates  يكمل سجل المتخرجين التجريبيين (علامات ومحاولات إعادة) فقط، بلا حذف ولا مساس بأي حساب. بلا CONFIRM=YES يعرض فقط.
//   remove   يزيل كل البيانات التجريبية. بلا CONFIRM=YES يعرض ما سيُزال فقط.
// كلمة السر لا تُكتب في المستودع أبداً، بل تُمرَّر وقت التشغيل.
import 'dotenv/config';
import { PrismaPg } from '@prisma/adapter-pg';
import argon2 from 'argon2';
import { PrismaClient } from '../../src/generated/prisma/client.js';
import { buildAcademic, loadPrograms } from './academic.js';
import { buildAffairs } from './affairs.js';
import { buildExams } from './exams.js';
import { buildFinance } from './finance.js';
import { buildHr } from './hr.js';
import { buildOffice } from './office.js';
import { buildQuality } from './quality.js';
import { demoRows, executeRemoval, MARK, planRemoval, Store, type Plan, type Tx } from './lib.js';
import { completeGraduates } from './graduates.js';
import { buildPeople, Names, peopleFromDb, type Refs } from './people.js';

const prisma = new PrismaClient({ adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL }) });
const say = (s = '') => console.log(s);
class DryRun extends Error {}
const APPLIED = 'DEMO_DATA_ADDED';

// ما لا يجوز أن يُحذف مع الحسابات: لو وصل إليه الحذف نتوقف ولا نغيّر شيئاً.
const KEEP = ['University', 'College', 'Department', 'Program', 'StudyPlan', 'AcademicYear', 'Semester', 'Course', 'StudyPlanCourse', 'StudyPlanCurriculumCourse', 'Student', 'Teacher', 'Classroom', 'TimetableBatch', 'TimetableEntry', 'CourseSection', 'UniversityTerm', 'CalendarEvent', 'HelpGuide', 'HelpGuideVersion', 'SiteNews', 'SiteEntry', 'SiteContentItem', 'SiteMedia', 'SiteSetting', 'JobRole', 'Role', 'Permission', 'HrLookup', 'HrLeaveType', 'GradeScale', 'CourseResult'];
const LABEL: Record<string, string> = { User: 'حسابات', QaCycle: 'دورات تقييم الجودة', QaAssessment: 'تقييمات الوحدات', QaDocument: 'وثائق الجودة', QaFinding: 'ملاحظات الجودة', QaAction: 'إجراءات التحسين', QaComplaint: 'شكاوى ومقترحات', HrEmployee: 'ملفات وظيفية', FinanceParty: 'أطراف مالية للموظفين', Student: 'طلاب', Teacher: 'مدرسون', CourseSection: 'شعب', StudentEnrollment: 'تسجيلات', CourseResult: 'نتائج', Lecture: 'محاضرات', LectureMark: 'سجلات حضور', ExamSession: 'جلسات امتحان', GradeSheet: 'كشوف علامات', StudentRequest: 'طلبات طلاب', FinanceVoucher: 'سندات مالية', StudentPayment: 'دفعات طلاب', HrAttendance: 'سجلات دوام', HrLeaveRequest: 'إجازات', LibraryLoan: 'إعارات', StoreVoucher: 'مذكرات مستودع', Letter: 'كتب صادر ووارد', SurveyResponse: 'إجابات استبيان', SupportTicket: 'تذاكر دعم', ExamLetter: 'خطابات تكليف', Expense: 'مصاريف', TimetableEntry: 'محاضرات البرنامج الأسبوعي' };
const label = (t: string) => (LABEL[t] ? `${LABEL[t]} (${t})` : t);
const show = (plan: Plan) => { for (const [t, ids] of [...plan.rows].sort((a, b) => b[1].size - a[1].size)) if (ids.size) say(`  - ${label(t)}: ${ids.size}`); };

const STATE: Record<string, string> = { CONFIRMED: 'مسجّل بالفصل الحالي', APPROVED: 'وافق المرشد وبقي تأكيده', PENDING: 'بانتظار المرشد', REJECTED: 'أعاده المرشد للتعديل', NONE: 'لم يسجّل بعد', GRADUATED: 'متخرج', PENDING_REGISTRATION: 'قيد استكمال التسجيل', DEFERRED: 'مؤجل', WITHDRAWN: 'منسحب', DISMISSED: 'مفصول', DEREGISTERED: 'ترقين قيد' };
async function accountSeeds(tx: Tx) {
  const users = await tx.user.findMany({ select: { id: true } }); // الملف الوظيفي بلا حساب دخول (كملفات المدرّسين) لا يُحذف.
  const employees = await tx.hrEmployee.findMany({ where: { userId: { not: null } }, select: { id: true, partyId: true } });
  const ids = users.map((u) => u.id); const parties = await tx.financeParty.findMany({ where: { OR: [{ refId: { in: ids } }, { id: { in: employees.map((e) => e.partyId).filter((x): x is string => !!x) } }] }, select: { id: true } });
  return { User: ids, HrEmployee: employees.map((e) => e.id), FinanceParty: parties.map((p) => p.id) };
}

async function seed(tx: Tx, passwordHash: string) {
  const s = new Store(tx); await s.init(); const names = new Names(s);
  const [roles, jobs, permissions, lookups] = await Promise.all([tx.role.findMany(), tx.jobRole.findMany({ where: { isActive: true } }), tx.permission.findMany({ where: { isActive: true } }), tx.hrLookup.findMany({ where: { isActive: true }, orderBy: { position: 'asc' } })]);
  const refs: Refs = { roles: new Map(roles.map((r) => [r.code, r.id])), jobs: new Map(jobs.map((j) => [j.code, j.id])), permissions: new Map(permissions.map((p) => [p.key, p.id])), lookup: (kind, name) => { const own = lookups.filter((l) => l.kind === kind); return (own.find((l) => l.nameAr === name) ?? own[0])?.id ?? null; }, lookups: (kind) => lookups.filter((l) => l.kind === kind).map((l) => ({ id: l.id, name: l.nameAr })) };
  const programs = await loadPrograms(s, tx); if (!programs.length) throw new Error('لا توجد خطة دراسية معتمدة فيها مقررات كافية، فلا يمكن بناء البيانات التجريبية.');
  const employeeNo = await s.numbers('HrEmployee', 'E', 4); const people = buildPeople(s, refs, programs, passwordHash, employeeNo, names);
  const academic = await buildAcademic(s, tx, programs, people, passwordHash, refs.roles.get('STUDENT')!);
  await buildExams(s, tx, academic, people); await buildAffairs(s, tx, academic, people); const { madeYears } = await buildFinance(s, tx, academic, people); await buildHr(s, tx, academic, people, refs, names, employeeNo); await buildOffice(s, tx, academic, people, refs); await buildQuality(s, tx, people, refs);
  await s.flush(); await completeGraduates(s, tx); await s.flush();
  await tx.auditLog.create({ data: { action: APPLIED, entity: 'System', details: JSON.stringify({ summary: 'إضافة البيانات التجريبية واستبدال الحسابات', budgetYears: madeYears }) } });
  return { s, people, academic, programs };
}

async function run(mode: string) {
  const confirmed = process.env.CONFIRM === 'YES';
  if (mode === 'preview' || mode === 'apply') {
    // بعد الإزالة قد يبقى حساب admin وحده، وهو لا يمنع إعادة التطبيق.
    if ((await prisma.user.count({ where: { id: { startsWith: MARK } } })) > 1) throw new Error('البيانات التجريبية موجودة أصلاً. أزلها أولاً ثم أعد التطبيق.');
    const password = process.env.DEMO_PASSWORD ?? ''; if (mode === 'apply' && (!confirmed || password.length < 12)) throw new Error('التطبيق يلزمه CONFIRM=YES و DEMO_PASSWORD من 12 حرفاً على الأقل.');
    const hash = await argon2.hash(password || 'preview-only-password');
    await prisma.$transaction(async (tx) => {
      const plan = await planRemoval(tx, await accountSeeds(tx)); const blocked = KEEP.filter((t) => plan.rows.get(t)?.size); say('سيُحذف مع الحسابات الحالية:'); show(plan);
      const kept = await Promise.all((['student', 'teacher', 'course', 'studyPlan', 'timetableEntry'] as const).map((m) => (tx[m] as unknown as { count(): Promise<number> }).count())); say(`يبقى كما هو: ${kept[0]} طالب، ${kept[1]} مدرّس، ${kept[2]} مقرر، ${kept[3]} خطة، ${kept[4]} محاضرة في البرنامج.`);
      if (blocked.length) throw new Error(`توقّف: الحذف يصل إلى بيانات يجب أن تبقى (${blocked.map(label).join('، ')}). لم يتغير شيء.`);
      await executeRemoval(tx, plan); const { s, people, academic, programs } = await seed(tx, hash);
      say(); say('سيُضاف:'); for (const [t, n] of [...s.totals].filter(([t]) => LABEL[t]).sort((a, b) => b[1] - a[1])) say(`  - ${label(t)}: ${n}`); say(`  المجموع: ${[...s.totals.values()].reduce((a, b) => a + b, 0)} سجل في ${s.totals.size} جدولاً.`);
      if (mode === 'preview') throw new DryRun();
      say(); say('الحسابات (كلمة السر واحدة للجميع):'); for (const p of people.list) say(`${p.username.padEnd(18)} ${p.short} — ${p.title}`);
      say(); say('حسابات الطلاب (الدخول بالرقم الجامعي من بوابة الطالب):');
      for (const p of programs) for (const x of academic.students.filter((y) => y.program === p)) say(`${x.no}  ${x.name} — ${p.name}، السنة ${x.level} — ${STATE[x.status === 'CONTINUING' ? x.enrollmentStatus ?? 'NONE' : x.status] ?? x.status}`);
    }, { timeout: 900_000, maxWait: 20_000 });
    say(); say('تم التطبيق.');
  } else if (mode === 'quality') {
    await prisma.$transaction(async (tx) => {
      if (await tx.qaCycle.count({ where: { id: { startsWith: MARK } } })) throw new Error('بيانات الجودة التجريبية موجودة أصلاً، ولم يتغير شيء.');
      const s = new Store(tx); await s.init(); await s.resume('AuditLog');
      // بلا أدوار: لا يُمنح أي حساب دوراً جديداً في هذا الوضع.
      const refs: Refs = { roles: new Map(), jobs: new Map(), permissions: new Map(), lookup: () => null, lookups: () => [] };
      await buildQuality(s, tx, await peopleFromDb(tx), refs); if (s.has('User', 'RoleAssignment', 'UserPermissionOverride', 'HrEmployee')) throw new Error('توقّف: الإضافة تصل إلى الحسابات. لم يتغير شيء.');
      await s.flush(); say('سيُضاف:'); for (const [t, n] of [...s.totals].sort((a, b) => b[1] - a[1])) if (LABEL[t]) say(`  - ${label(t)}: ${n}`);
      say('لا حذف، ولا تعديل على أي حساب أو دور.'); if (!confirmed) throw new DryRun();
    }, { timeout: 300_000, maxWait: 20_000 });
    say(); say('تمت إضافة بيانات الجودة.');
  } else if (mode === 'graduates') {
    await prisma.$transaction(async (tx) => {
      const s = new Store(tx); await s.init(); await s.resume('StudentEnrollment', 'EnrollmentItem', 'CourseSection', 'CourseResult');
      const done = await completeGraduates(s, tx); if (!done.length) throw new Error('سجلات المتخرجين التجريبيين مكتملة أصلاً، ولم يتغير شيء.');
      if (s.has('User', 'Student', 'RoleAssignment', 'UserPermissionOverride')) throw new Error('توقّف: الإضافة تصل إلى الحسابات. لم يتغير شيء.');
      await s.flush(); say('علامات تُضاف لكل متخرج تجريبي:'); for (const x of done) say(`  - ${x.no}: ${x.added}`);
      say('لا حذف، ولا تعديل على أي حساب أو طالب حقيقي.'); if (!confirmed) throw new DryRun();
    }, { timeout: 300_000, maxWait: 20_000 });
    say(); say('تمت إضافة سجلات المتخرجين.');
  } else if (mode === 'remove') {
    await prisma.$transaction(async (tx) => {
      const rows = await demoRows(tx); if (!rows.User?.length) { say('لا توجد بيانات تجريبية.'); return; }
      // إن لم يوجد مدير نظام حقيقي يبقى حساب admin التجريبي حتى لا يُقفل النظام.
      const real = await tx.user.count({ where: { id: { not: { startsWith: MARK } }, status: 'ACTIVE', role: { code: 'SUPER_ADMIN' } } }); const admin = real ? null : await tx.user.findFirst({ where: { id: { startsWith: MARK }, role: { code: 'SUPER_ADMIN' } } });
      const settings = rows.AcademicSettingValue ?? []; delete rows.AcademicSettingValue; if (admin) rows.User = rows.User.filter((i) => i !== admin.id);
      const plan = await planRemoval(tx, rows); say('سيُزال:'); show(plan);
      const linked = [...plan.rows].map(([t, ids]) => [t, [...ids].filter((i) => !i.startsWith(MARK) && !i.includes('#')).length] as const).filter(([, n]) => n); if (linked.length) { say(); say('منها سجلات أُضيفت بعد التطبيق ومربوطة ببيانات تجريبية:'); for (const [t, n] of linked) say(`  - ${label(t)}: ${n}`); }
      if (admin) say(`يبقى حساب «${admin.username}» وحده لأنه لا يوجد مدير نظام حقيقي بعد. أنشئ حسابك ثم أعد الإزالة.`);
      if (!confirmed) throw new DryRun();
      await executeRemoval(tx, plan);
      // معرّفات البيانات التجريبية تتكرر عند إعادة التطبيق، فتُزال علامات تذكيراتها حتى تُرسل من جديد.
      await tx.qaReminder.deleteMany({ where: { key: { contains: `:${MARK}` } } });
      if (settings.length) { await tx.$executeRaw`ALTER TABLE "AcademicSettingValue" DISABLE TRIGGER immutable_academic_setting`; await tx.$executeRaw`DELETE FROM "AcademicSettingValue" WHERE id = ANY(${settings}::text[])`; await tx.$executeRaw`ALTER TABLE "AcademicSettingValue" ENABLE TRIGGER immutable_academic_setting`; }
      const log = await tx.auditLog.findFirst({ where: { action: APPLIED }, orderBy: { createdAt: 'desc' } }); const years = (JSON.parse(log?.details ?? '{}') as { budgetYears?: number[] }).budgetYears ?? [];
      for (const year of years) if (!(await tx.budgetLine.count({ where: { year } }))) await tx.budgetYear.deleteMany({ where: { year } });
      await tx.auditLog.create({ data: { action: 'DEMO_DATA_REMOVED', entity: 'System', details: JSON.stringify({ summary: 'إزالة البيانات التجريبية' }) } }); say(); say('تمت الإزالة.');
    }, { timeout: 900_000, maxWait: 20_000 });
  } else throw new Error('الاستعمال: demo.ts preview | apply | quality | graduates | remove');
}

run(process.argv[2] ?? '').catch((e: unknown) => { if (e instanceof DryRun) { say(); say('هذه معاينة فقط، لم يتغير شيء.'); return; } console.error(e instanceof Error ? e.message : e); process.exitCode = 1; }).finally(() => prisma.$disconnect());
