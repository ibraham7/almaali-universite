// أنواع الحسابات الأساسية والأدوار الوظيفية.
// نوع الحساب (User.role) واحد من ستة فقط. ما سواه (المسجّل، الشؤون، المرشد، المالية...) دور وظيفي
// يُسند للحساب، ويفتح الصفحات المرتبطة به كما كان يفعل دور الدخول قديمًا.

export const ACCOUNT_TYPES = ['SUPER_ADMIN', 'SYSTEM_ADMIN', 'SYSTEM_SUPERVISOR', 'EMPLOYEE', 'STUDENT', 'FACULTY_STAFF'] as const;
export type AccountType = (typeof ACCOUNT_TYPES)[number];

export const ACCOUNT_TYPE_LABEL: Record<AccountType, string> = {
  SUPER_ADMIN: 'مدير النظام الأعلى',
  SYSTEM_ADMIN: 'مدير النظام',
  SYSTEM_SUPERVISOR: 'مشرف النظام',
  EMPLOYEE: 'موظف',
  STUDENT: 'طالب',
  FACULTY_STAFF: 'عضو هيئة تدريسية',
};

// أنواع حسابات الموظفين والإدارة (ما عدا الطالب).
export const STAFF_ACCOUNT_TYPES: AccountType[] = ['SUPER_ADMIN', 'SYSTEM_ADMIN', 'SYSTEM_SUPERVISOR', 'EMPLOYEE', 'FACULTY_STAFF'];
export const ADMIN_ACCOUNTS: string[] = ['SUPER_ADMIN', 'SYSTEM_ADMIN'];

// الأدوار الوظيفية الموروثة بترتيب أولويتها: الأعلى يحدد واجهة المستخدم إن جمع أكثر من دور.
export const FUNCTIONAL_ROLES = ['ACADEMIC_AFFAIRS', 'REGISTRAR', 'AFFAIRS_STAFF', 'ADVISOR', 'FINANCE_STAFF', 'HR_STAFF', 'QUALITY_OFFICE', 'LIBRARY_STAFF', 'SECRETARIAT', 'SITE_EDITOR'];

export const isAccountType = (code: string): code is AccountType => (ACCOUNT_TYPES as readonly string[]).includes(code);
export const isAdminAccount = (code: string | null | undefined) => !!code && ADMIN_ACCOUNTS.includes(code);

// الأدوار الفعلية لمستخدم: نوع حسابه + الأدوار الوظيفية المسندة إليه أو المفوَّضة له (السارية).
// مدير النظام الأعلى يُعامَل كمدير النظام في كل الصفحات، ويزيد عليه ما يخصه.
export function effectiveRoles(accountType: string, functional: Array<string | null | undefined>) {
  const set = new Set<string>([accountType]);
  if (accountType === 'SUPER_ADMIN') set.add('SYSTEM_ADMIN');
  functional.forEach((r) => { if (r) set.add(r); });
  const roles = [...set];
  // الدور الأساسي للواجهة والفحوص القديمة ذات الدور الواحد.
  const role = roles.includes('SYSTEM_ADMIN') ? 'SYSTEM_ADMIN' : FUNCTIONAL_ROLES.find((r) => set.has(r)) ?? accountType;
  return { accountType, roles, role };
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Db = any;

const activeWindow = (now: Date) => ({ startsAt: { lte: now }, OR: [{ endsAt: null }, { endsAt: { gt: now } }] });

export async function functionalRolesOf(db: Db, userId: string): Promise<string[]> {
  const now = new Date();
  const [assignments, delegations] = await Promise.all([
    db.roleAssignment.findMany({ where: { userId, isActive: true, ...activeWindow(now), jobRole: { isActive: true, legacyRole: { not: null } } }, select: { jobRole: { select: { legacyRole: true } } } }),
    db.delegation.findMany({ where: { toUserId: userId, status: 'ACTIVE', kind: 'ROLE', startsAt: { lte: now }, endsAt: { gt: now }, jobRole: { isActive: true, legacyRole: { not: null } } }, select: { jobRole: { select: { legacyRole: true } } } }),
  ]);
  return [...assignments, ...delegations].map((x: { jobRole: { legacyRole: string | null } | null }) => x.jobRole?.legacyRole).filter((r: string | null | undefined): r is string => !!r && !isAccountType(r));
}

export async function resolveRoles(db: Db, userId: string, accountType: string) {
  return effectiveRoles(accountType, await functionalRolesOf(db, userId));
}

// شرط Prisma: المستخدمون الذين يملكون أيًّا من الأدوار (نوع حساب أو دور وظيفي مسند أو مفوَّض).
export function withRoles(codes: string[]) {
  const now = new Date();
  const accounts = codes.filter(isAccountType) as string[];
  if (codes.includes('SYSTEM_ADMIN')) accounts.push('SUPER_ADMIN');
  const functional = codes.filter((c) => !isAccountType(c));
  const or: object[] = [{ role: { code: { in: [...new Set([...accounts, ...functional])] } } }];
  if (functional.length) {
    or.push({ roleAssignments: { some: { isActive: true, ...activeWindow(now), jobRole: { isActive: true, legacyRole: { in: functional } } } } });
    or.push({ delegationsReceived: { some: { status: 'ACTIVE', kind: 'ROLE', startsAt: { lte: now }, endsAt: { gt: now }, jobRole: { isActive: true, legacyRole: { in: functional } } } } });
  }
  // مغلّف بـ AND حتى لا يتعارض مع OR آخر في الاستعلام نفسه.
  return { AND: [{ OR: or }] };
}

export async function userHasRole(db: Db, userId: string, codes: string[]) {
  return (await db.user.count({ where: { id: userId, ...withRoles(codes) } })) > 0;
}
