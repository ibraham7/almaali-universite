// حسابات تجريبية لكل دور في النظام: أسماء مختلفة وأسماء دخول واضحة، وملف وظيفي لكل موظف.
import { MARK, pad, type Row, type Store, type Tx } from './lib.js';

const MALE = ['سامر', 'وائل', 'نزار', 'باسل', 'مازن', 'رامي', 'حسام', 'طارق', 'أنس', 'فراس', 'عمّار', 'زياد', 'مجد', 'يزن', 'غسان', 'هاني', 'بلال', 'كرم', 'عامر', 'لؤي', 'ماهر', 'نبيل', 'أيهم', 'شادي', 'عدنان', 'رائد', 'معتز', 'قصي'];
const FEMALE = ['رنا', 'هدى', 'ليلى', 'سمر', 'نور', 'ريم', 'دانا', 'هبة', 'لمى', 'رغد', 'سلمى', 'ميس', 'جمانة', 'غادة', 'رولا', 'أمل', 'لينا', 'سوسن', 'هالة', 'بشرى', 'شهد', 'تالا', 'يارا', 'آية', 'مرح', 'ندى', 'سارة', 'روان'];
const FAMILY = ['الحموي', 'القاضي', 'العلي', 'الشامي', 'الخطيب', 'النجار', 'الحسن', 'درويش', 'المصري', 'السيد', 'الأحمد', 'قدور', 'الرفاعي', 'حلاق', 'الصالح', 'منصور', 'عثمان', 'الحلبي', 'زيدان', 'بركات', 'الدالي', 'سلامة', 'النابلسي', 'عيسى', 'الكردي', 'حداد', 'الزين', 'شاهين', 'الأتاسي', 'ناصيف', 'حمدان', 'الجندي', 'مرعي', 'الطويل'];
export type Gender = 'MALE' | 'FEMALE';

export class Names {
  private readonly used = new Set<string>(); private i = 0;
  constructor(private readonly s: Pick<Store, 'pick' | 'int'>) {}
  next(gender: Gender): { first: string; father: string; family: string; full: string } {
    for (;;) {
      this.i += 1; const first = this.s.pick(gender === 'MALE' ? MALE : FEMALE); const father = this.s.pick(MALE); const family = FAMILY[(this.i * 7 + this.s.int(0, 5)) % FAMILY.length];
      // الاسم الأول والعائلة لا يتكرران معاً، حتى يسهل التمييز بين الحسابات.
      const key = `${first} ${family}`; if (this.used.has(key) && this.i < 700) continue; if (first === father || this.used.has(`${first} ${father} ${family}`)) continue;
      this.used.add(key); this.used.add(`${first} ${father} ${family}`); return { first, father, family, full: `${first} ${father} ${family}` };
    }
  }
}

export interface ProgramCtx {
  id: string; name: string; planId: string; extra: boolean; collegeId: string; collegeName: string; departmentId: string; departmentName: string;
  // قسم البرنامج كما هو في النظام (قد لا يكون مربوطاً بقسم).
  ownDepartment: { id: string; name: string } | null;
  levels: Array<{ level: number; yearId: string; semesters: Array<{ id: string; no: number; name: string; courses: CourseCtx[] }> }>;
}
export interface CourseCtx { id: string; code: string; name: string; credits: number }

export interface Person {
  username: string; name: string; short: string; gender: Gender; jobs: string[]; title: string; type: string; unit?: string; jobTitle: string; category: 'ACADEMIC' | 'ADMIN'; classification: string;
  collegeId?: string; departmentId?: string; scope?: { type: 'COLLEGE' | 'DEPARTMENT' | 'PROGRAM'; id: string }; extra?: string[]; note: string; manager?: string; basic: number;
  id: string; employee: Row; partyId: string; teacherId?: string; programs?: string[];
}
type Spec = Omit<Person, 'id' | 'employee' | 'partyId' | 'teacherId' | 'name' | 'short'> & { honorific?: string; teacher?: string };

export interface People { by: Map<string, Person>; list: Person[]; teachers: Array<Person & { teacherId: string; program: ProgramCtx }>; get(username: string): Person; job(code: string): Person }

// قائمة الموظفين: دور واحد على الأقل لكل وظيفة في النظام، وأكثر من حساب للوظائف المزدحمة.
function specs(programs: ProgramCtx[]): Spec[] {
  const staff = (username: string, gender: Gender, title: string, jobs: string[], unit: string, basic: number, note: string, o: Partial<Spec> = {}): Spec => ({ username, gender, title, jobs, unit, basic, note, type: 'EMPLOYEE', jobTitle: 'موظف', category: 'ADMIN', classification: 'إداري', ...o });
  const head = { jobTitle: 'مدير إدارة' };
  const out: Spec[] = [
    staff('admin', 'MALE', 'مدير النظام الأعلى', [], 'تقنية المعلومات', 1100, 'كل النظام عدا الشؤون المالية والرواتب', { type: 'SUPER_ADMIN', ...head }),
    staff('sysadmin', 'FEMALE', 'مدير النظام', [], 'تقنية المعلومات', 950, 'إدارة النظام والحسابات والصلاحيات', { type: 'SYSTEM_ADMIN', manager: 'admin', jobTitle: 'رئيس شعبة' }),
    staff('supervisor', 'MALE', 'مشرف النظام', [], 'تقنية المعلومات', 800, 'متابعة واطلاع فقط', { type: 'SYSTEM_SUPERVISOR', manager: 'admin' }),
    staff('support', 'MALE', 'موظف الدعم الفني', [], 'تقنية المعلومات', 620, 'الرد على تذاكر الدعم', { extra: ['oversight.support.manage'], manager: 'admin', jobTitle: 'فني حاسوب', classification: 'فني' }),
    staff('director', 'MALE', 'أمين الجامعة', [], 'الأمانة العامة', 1200, 'اعتماد طلبات الموظفين والمؤشرات العامة', { extra: ['requests.director.approve', 'requests.queue.view', 'oversight.kpi.view', 'finance.indicators.view', 'oversight.reports.view'], ...head }),
    staff('academic.head', 'MALE', 'مدير الشؤون العلمية والأكاديمية', ['ACADEMIC_AFFAIRS'], 'رئاسة الجامعة', 1000, 'الخطط والتقويم الجامعي والإعدادات الأكاديمية', { honorific: 'د. ', manager: 'director', ...head, extra: ['registration.sections.manage', 'results.scales.manage'] }),
    staff('academic.officer', 'FEMALE', 'موظفة الشؤون العلمية', ['ACADEMIC_AFFAIRS'], 'رئاسة الجامعة', 650, 'الخطط والتقويم الجامعي والإعدادات الأكاديمية', { manager: 'academic.head' }),
    staff('registrar', 'MALE', 'مسجّل الجامعة', ['REGISTRAR'], 'القبول والتسجيل', 850, 'سجلات الطلاب والتسجيل', { manager: 'director', ...head, extra: ['requests.registry.approve', 'requests.queue.view'] }),
    staff('registrar2', 'FEMALE', 'موظفة التسجيل', ['REGISTRAR'], 'القبول والتسجيل', 600, 'سجلات الطلاب والتسجيل', { manager: 'registrar' }),
    staff('affairs.head', 'FEMALE', 'مديرة شؤون الطلاب', ['AFFAIRS_STAFF'], 'شؤون الطلاب', 850, 'لوحة الشؤون وإسناد الطلبات', { manager: 'director', ...head, extra: ['requests.affairs.approve', 'requests.queue.view', 'students.services.manage', 'students.staff.manage', 'oversight.reports.view'] }),
    staff('affairs1', 'MALE', 'موظف شؤون طلاب', ['AFFAIRS_STAFF'], 'شؤون الطلاب', 580, 'معالجة طلبات الطلاب المسندة إليه', { manager: 'affairs.head' }),
    staff('affairs2', 'FEMALE', 'موظفة شؤون طلاب', ['AFFAIRS_STAFF'], 'شؤون الطلاب', 580, 'معالجة طلبات الطلاب المسندة إليها', { manager: 'affairs.head' }),
    staff('affairs3', 'MALE', 'موظف وثائق الطلاب', ['AFFAIRS_STAFF'], 'شؤون الطلاب', 560, 'وثائق القيد وكشوف العلامات', { manager: 'affairs.head' }),
    staff('exams.head', 'MALE', 'رئيس قسم الامتحانات', ['EXAMS_HEAD'], 'الامتحانات', 900, 'اعتماد النتائج ونشرها وخطابات التكليف', { honorific: 'د. ', manager: 'director', jobTitle: 'رئيس قسم', extra: ['results.exam_letters.view', 'results.exam_letters.create', 'results.exam_letters.manage', 'results.exam_tracking.view', 'results.exam_tracking.update', 'results.exam_files.manage'] }),
    staff('exams1', 'FEMALE', 'موظفة امتحانات', ['EXAMS_OFFICER'], 'الامتحانات', 600, 'كشوف العلامات وجداول الامتحانات', { manager: 'exams.head' }),
    staff('exams2', 'MALE', 'موظف امتحانات', ['EXAMS_OFFICER'], 'الامتحانات', 600, 'المتابعة وخطابات التكليف', { manager: 'exams.head' }),
    staff('finance.manager', 'MALE', 'مدير الشؤون المالية', ['FINANCE_MANAGER'], 'الشؤون المالية', 1000, 'كل الشؤون المالية والرواتب والموازنة', { manager: 'director', ...head, classification: 'مالي', extra: ['requests.finance.approve', 'requests.queue.view'] }),
    staff('finance.officer', 'FEMALE', 'موظفة مالية', ['FINANCE_OFFICER'], 'الشؤون المالية', 650, 'الدفعات والسندات وأسعار الساعات', { manager: 'finance.manager', classification: 'مالي' }),
    staff('accountant', 'MALE', 'محاسب', ['ACCOUNTANT'], 'الشؤون المالية', 680, 'السندات والمصاريف والموردون', { manager: 'finance.manager', jobTitle: 'محاسب', classification: 'مالي' }),
    staff('cashier', 'FEMALE', 'أمينة الصندوق', ['CASHIER'], 'الشؤون المالية', 600, 'القبض والصرف', { manager: 'finance.manager', classification: 'مالي' }),
    staff('fees', 'MALE', 'موظف رسوم وأقساط', ['FEES_OFFICER'], 'الشؤون المالية', 590, 'رسوم الطلاب وأقساطهم', { manager: 'finance.manager', classification: 'مالي' }),
    staff('hr.manager', 'FEMALE', 'مديرة الموارد البشرية', ['HR_MANAGER'], 'الموارد البشرية', 950, 'ملفات الموظفين والدوام والإجازات والرواتب', { manager: 'director', ...head }),
    staff('hr.officer', 'MALE', 'موظف موارد بشرية', ['HR_OFFICER'], 'الموارد البشرية', 600, 'الملفات والدوام والإجازات', { manager: 'hr.manager' }),
    staff('librarian', 'FEMALE', 'أمينة المكتبة', ['LIBRARIAN'], 'المكتبة', 600, 'الفهرس والإعارة', { manager: 'director' }),
    staff('library2', 'MALE', 'موظف المكتبة', ['LIBRARIAN'], 'المكتبة', 520, 'الفهرس والإعارة', { manager: 'librarian' }),
    staff('stores.manager', 'MALE', 'مدير المستودعات', ['STORES_MANAGER'], 'الأمانة العامة', 750, 'المواد والموافقة على الطلبات', { manager: 'director', ...head }),
    staff('storekeeper', 'MALE', 'أمين المستودع', ['STOREKEEPER'], 'الأمانة العامة', 540, 'إدخال وإخراج المواد', { manager: 'stores.manager' }),
    staff('diwan.head', 'FEMALE', 'رئيسة الديوان', ['DIWAN_HEAD'], 'الأمانة العامة', 780, 'الصادر والوارد مع السري', { manager: 'director', jobTitle: 'رئيس شعبة' }),
    staff('diwan.officer', 'MALE', 'موظف الديوان', ['DIWAN_OFFICER'], 'الأمانة العامة', 540, 'الصادر والوارد', { manager: 'diwan.head' }),
    staff('secretary', 'FEMALE', 'سكرتيرة رئاسة الجامعة', ['SECRETARIAT'], 'رئاسة الجامعة', 560, 'صفحات الموظف العامة', { manager: 'director', jobTitle: 'سكرتير' }),
    staff('quality', 'FEMALE', 'مسؤولة الجودة', ['QUALITY_OFFICER'], 'رئاسة الجامعة', 760, 'الاستبيانات ونتائجها والمؤشرات', { manager: 'director' }),
    staff('docs.manager', 'MALE', 'مسؤول التوثيق المركزي', ['DOCUMENTATION_MANAGER'], 'تقنية المعلومات', 640, 'أدلة الاستخدام', { manager: 'admin' }),
    staff('site.editor', 'FEMALE', 'محررة الموقع', ['SITE_EDITOR'], 'تقنية المعلومات', 600, 'محتوى الموقع العام', { manager: 'admin' }),
    staff('unit.manager', 'MALE', 'مدير وحدة', ['UNIT_MANAGER'], 'الأمانة العامة', 700, 'توزيع الأدوار والصلاحيات', { manager: 'director', ...head }),
    staff('employee1', 'FEMALE', 'موظفة إدارية', [], 'الأمانة العامة', 500, 'حساب موظف عادي بلا دور إضافي', { manager: 'director' }),
    staff('employee2', 'MALE', 'موظف إداري', [], 'شؤون الطلاب', 500, 'حساب موظف عادي بلا دور إضافي', { manager: 'affairs.head' }),
  ];
  const colleges = [...new Map(programs.map((p) => [p.collegeId, p])).values()];
  colleges.forEach((p, i) => out.push({ username: `dean${i + 1}`, gender: i % 2 ? 'FEMALE' : 'MALE', honorific: 'د. ', title: `عميد ${p.collegeName}`, type: 'FACULTY_STAFF', jobs: ['DEAN'], jobTitle: 'عميد', category: 'ACADEMIC', classification: 'عضو هيئة تدريسية', collegeId: p.collegeId, scope: { type: 'COLLEGE', id: p.collegeId }, extra: ['requests.dean.approve', 'requests.queue.view'], note: 'اعتماد النتائج ومتابعة كليته', manager: 'director', basic: 1300 }));
  const deanOf = (collegeId: string) => `dean${colleges.findIndex((c) => c.collegeId === collegeId) + 1}`;
  const departments = [...new Map(programs.map((p) => [p.departmentId, p])).values()];
  departments.forEach((p, i) => out.push({ username: `head${i + 1}`, gender: i % 2 ? 'MALE' : 'FEMALE', honorific: 'د. ', title: `رئيس ${/^قسم/.test(p.departmentName) ? p.departmentName : `قسم ${p.departmentName}`}`, type: 'FACULTY_STAFF', jobs: ['DEPARTMENT_HEAD'], jobTitle: 'رئيس قسم', category: 'ACADEMIC', classification: 'عضو هيئة تدريسية', collegeId: p.collegeId, departmentId: p.departmentId, // قسم أضافه الديمو غير مربوط ببرنامج الجامعة، فنطاق رئيسه البرنامج نفسه.
    scope: p.departmentId.startsWith(MARK) ? { type: 'PROGRAM', id: p.id } : { type: 'DEPARTMENT', id: p.departmentId }, note: 'اعتماد نتائج قسمه ومتابعته', manager: deanOf(p.collegeId), basic: 1150 }));
  programs.forEach((p, i) => {
    out.push({ username: `advisor${i + 1}`, gender: i % 2 ? 'MALE' : 'FEMALE', title: `مرشد أكاديمي — ${p.name}`, type: 'EMPLOYEE', jobs: ['ADVISOR'], jobTitle: 'موظف', category: 'ADMIN', classification: 'إداري', collegeId: p.collegeId, departmentId: p.departmentId, scope: { type: 'PROGRAM', id: p.id }, programs: [p.id], note: 'موافقات تسجيل طلابه ومتابعتهم', manager: deanOf(p.collegeId), basic: 700 });
    for (let k = 0; k < 4; k += 1) out.push({ username: `teacher${i * 4 + k + 1}`, gender: k % 2 ? 'FEMALE' : 'MALE', honorific: k === 3 ? 'أ. ' : 'د. ', title: `مدرّس — ${p.name}`, type: 'FACULTY_STAFF', jobs: k < 2 ? ['FACULTY_MEMBER', 'INVIGILATOR'] : ['FACULTY_MEMBER'], jobTitle: 'أستاذ مقرر', category: 'ACADEMIC', classification: k === 3 ? 'معيد' : 'مدرّس', collegeId: p.collegeId, departmentId: p.departmentId, scope: { type: 'COLLEGE', id: p.collegeId }, teacher: p.id, note: k < 2 ? 'مقرراته وحضوره وعلاماته ومراقبة الامتحانات' : 'مقرراته وحضوره وعلاماته', manager: `head${departments.findIndex((d) => d.departmentId === p.departmentId) + 1}`, basic: k === 3 ? 800 : 1000 });
  });
  // حسابات البرامج المضافة أخيراً بعد غيرها، فتبقى الأسماء السابقة كما هي.
  const late = new Set(programs.filter((p) => p.extra && !programs.some((q) => !q.extra && q.collegeId === p.collegeId)).map((p) => p.collegeId)); return [...out.filter((x) => !late.has(x.collegeId ?? '')), ...out.filter((x) => late.has(x.collegeId ?? ''))];
}

export interface Refs { roles: Map<string, string>; jobs: Map<string, string>; permissions: Map<string, string>; lookup(kind: string, name: string): string | null; lookups(kind: string): Array<{ id: string; name: string }> }

export function buildPeople(s: Store, refs: Refs, programs: ProgramCtx[], passwordHash: string, employeeNo: () => string, names: Names): People {
  const by = new Map<string, Person>(); const teachers: People['teachers'] = [];
  const active = refs.lookup('STATUS', 'على رأس عمله')!; const cities = ['دمشق', 'حلب', 'حمص', 'حماة', 'اللاذقية', 'إدلب', 'درعا']; const ranks = ['أستاذ', 'أستاذ مساعد', 'مدرّس', 'محاضر', 'معيد'];
  let n = 0;
  for (const { honorific = '', teacher, ...x } of specs(programs)) {
    n += 1; const nm = names.next(x.gender); const short = `${honorific}${nm.first} ${nm.family}`; const hired = -s.int(400, 2600);
    const phone = `09900${pad(n, 5)}`; const email = `${x.username}@staff.local`; const createdAt = s.at(-120 + (n % 20), 10);
    const user = s.add('User', { email, username: x.username, displayName: short, passwordHash, status: 'ACTIVE', roleId: refs.roles.get(x.type), phone, createdAt, lastLoginAt: s.at(-s.int(0, 6), s.int(8, 14)) });
    // دور غير موجود على هذا الموقع يُتخطى بلا خطأ.
    for (const code of x.jobs) if (refs.jobs.has(code)) s.add('RoleAssignment', { userId: user.id, jobRoleId: refs.jobs.get(code), scopeType: x.scope?.type ?? 'UNIVERSITY', scopeId: x.scope?.id ?? null, startsAt: createdAt, createdAt });
    for (const key of x.extra ?? []) if (refs.permissions.has(key)) s.add('UserPermissionOverride', { userId: user.id, permissionId: refs.permissions.get(key), effect: 'GRANT', scopeType: x.scope?.type ?? 'UNIVERSITY', scopeId: x.scope?.id ?? null, reason: 'حساب تجريبي', createdAt });
    for (const programId of x.programs ?? []) s.add('AdvisorProgramAssignment', { advisorId: user.id, programId });
    const program = programs.find((p) => p.id === teacher) ?? (x.category === 'ACADEMIC' ? programs.find((p) => (x.departmentId ? p.departmentId === x.departmentId : p.collegeId === x.collegeId)) : undefined);
    const academic = x.category === 'ACADEMIC'; const specialty = program?.name ?? programs.find((p) => p.departmentId === x.departmentId || p.collegeId === x.collegeId)?.name ?? null;
    const teacherRow = academic ? s.add('Teacher', { userId: user.id, name: short, email, phone, qualification: honorific === 'أ. ' ? 'ماجستير' : 'دكتوراه', specialization: specialty, createdAt }) : null;
    const party = s.add('FinanceParty', { kind: academic ? 'TEACHER' : 'EMPLOYEE', name: nm.full, phone, refId: user.id, createdAt });
    const rank = academic ? ranks[x.jobTitle === 'عميد' ? 0 : x.jobTitle === 'رئيس قسم' ? 1 : honorific === 'أ. ' ? 4 : 2] : null;
    const employee = s.add('HrEmployee', {
      number: employeeNo(), fullName: nm.full, fatherName: nm.father, motherName: names.next('FEMALE').first, nationalId: `9900${pad(n, 7)}`, nationality: 'سوري', gender: x.gender, maritalStatus: s.pick(['MARRIED', 'SINGLE']), birthDate: s.day(-s.int(26 * 365, 58 * 365)), birthPlace: s.pick(cities), phone, email, address: `${s.pick(cities)} — عنوان تجريبي`, emergencyContact: `قريب — 09911${pad(n, 5)}`,
      category: x.category, classificationId: refs.lookup('CLASSIFICATION', x.classification), jobTitleId: refs.lookup('JOB_TITLE', x.jobTitle), rankId: rank ? refs.lookup('RANK', rank) : null, statusId: active, collegeId: x.collegeId ?? null, departmentId: x.departmentId ?? null, unitId: x.unit ? refs.lookup('UNIT', x.unit) : null,
      managerId: x.manager ? by.get(x.manager)?.employee.id ?? null : null, hireDate: s.day(hired), startDate: s.day(hired + 5), attendanceCode: `D${pad(1000 + n, 4)}`, generalSpecialty: academic ? specialty : null, userId: user.id, teacherId: teacherRow?.id ?? null, partyId: party.id, createdAt,
    });
    const person: Person = { ...x, name: nm.full, short, id: user.id, employee, partyId: party.id, teacherId: teacherRow?.id };
    by.set(x.username, person); if (program && teacherRow) teachers.push({ ...person, teacherId: teacherRow.id, program });
  }
  const get = (u: string) => { const p = by.get(u); if (!p) throw new Error(`حساب غير معروف: ${u}`); return p; };
  return { by, list: [...by.values()], teachers, get, job: (code) => [...by.values()].find((p) => p.jobs.includes(code)) ?? get('admin') };
}

// الأشخاص من الحسابات الموجودة كما هي، للقراءة فقط: لا يُنشأ حساب ولا يُعدَّل. حساب غير موجود يحل محله حساب مكتب الجودة.
export async function peopleFromDb(tx: Tx): Promise<People> {
  const users = await tx.user.findMany({ where: { status: 'ACTIVE', role: { code: { not: 'STUDENT' } } }, select: { id: true, username: true, displayName: true, email: true } });
  const now = new Date(); const deans = new Map((await tx.roleAssignment.findMany({ where: { isActive: true, scopeType: 'COLLEGE', jobRole: { code: 'DEAN' }, OR: [{ endsAt: null }, { endsAt: { gt: now } }] }, select: { userId: true, scopeId: true } })).map((r) => [r.userId, r.scopeId]));
  const files = new Map((await tx.hrEmployee.findMany({ where: { userId: { not: null } }, select: { userId: true, collegeId: true, departmentId: true, teacherId: true } })).map((e) => [e.userId!, e]));
  const colleges = new Map((await tx.department.findMany({ select: { id: true, collegeId: true } })).map((d) => [d.id, d.collegeId]));
  const list = users.map((u) => ({ username: u.username ?? u.email, id: u.id, short: u.displayName ?? u.username ?? u.email, name: u.displayName ?? '', jobs: deans.has(u.id) ? ['DEAN'] : [], collegeId: deans.get(u.id) ?? undefined }) as unknown as Person);
  const by = new Map(list.map((p) => [p.username, p])); const office = by.get('quality'); if (!office) throw new Error('حساب «quality» غير موجود، ولم يتغير شيء.');
  const teachers = list.flatMap((p) => { const f = files.get(p.id); const collegeId = f?.collegeId ?? colleges.get(f?.departmentId ?? ''); return f?.teacherId && collegeId ? [{ ...p, teacherId: f.teacherId, program: { collegeId } as ProgramCtx }] : []; });
  return { by, list, teachers, get: (u) => by.get(u) ?? office, job: (code) => list.find((p) => p.jobs.includes(code)) ?? office };
}
