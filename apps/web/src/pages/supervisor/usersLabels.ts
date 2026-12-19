import type { RoleCode, SystemUser, UserStatus } from '../../api/users';

export function roleLabel(role: RoleCode): string {
  switch (role) {
    case 'SUPER_ADMIN': return 'مدير النظام الأعلى';
    case 'SYSTEM_SUPERVISOR': return 'مشرف النظام';
    case 'EMPLOYEE': return 'موظف';
    case 'STUDENT': return 'طالب';
    case 'ADVISOR': return 'مرشد أكاديمي';
    case 'REGISTRAR': return 'مسجل';
    case 'SYSTEM_ADMIN': return 'مدير النظام';
    case 'SITE_EDITOR': return 'محرر الموقع';
    case 'AFFAIRS_STAFF': return 'موظف شؤون الطلاب';
    case 'ACADEMIC_AFFAIRS': return 'الشؤون العلمية والأكاديمية';
    case 'FINANCE_STAFF': return 'موظف مالية';
    case 'HR_STAFF': return 'موارد بشرية';
    case 'LIBRARY_STAFF': return 'المكتبة';
    case 'QUALITY_OFFICE': return 'مكتب الجودة';
    case 'SECRETARIAT': return 'السكرتاريا';
    case 'FACULTY_STAFF': return 'عضو هيئة تدريسية';
  }
}

// نوع الحساب مع أدواره الوظيفية: «موظف · مسجّل».
export function accountLabel(user: SystemUser): string {
  const jobs = (user.jobRoles ?? []).map((j) => j.nameAr);
  return [roleLabel(user.role.code), ...jobs].join(' · ');
}

export const isAdvisorUser = (user: SystemUser) => user.role.code === 'ADVISOR' || Boolean(user.jobRoles?.some((j) => j.legacyRole === 'ADVISOR'));

export function statusLabel(status: UserStatus): string {
  switch (status) {
    case 'PENDING_VERIFICATION': return 'بانتظار التفعيل';
    case 'ACTIVE': return 'نشط';
    case 'SUSPENDED': return 'موقوف';
    case 'LOCKED': return 'مقفل';
    case 'DISABLED': return 'معطل';
  }
}

export function studentName(user: SystemUser): string | null {
  if (!user.student) return null;
  return [user.student.firstName, user.student.middleName, user.student.familyName].filter(Boolean).join(' ');
}

export const userDisplayName = (user: SystemUser) => studentName(user) ?? user.displayName ?? user.username ?? user.student?.universityId ?? user.email;

export function initialsOf(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return '؟';
  return parts.length === 1 ? parts[0].slice(0, 2) : `${parts[0][0]}${parts[1][0]}`;
}

// «منذ 3 أيام» بصياغة عربية مبسّطة.
export function timeAgo(value?: string | null, now = Date.now()): string {
  if (!value) return 'لم يسجل دخولًا بعد';
  const minutes = Math.floor((now - new Date(value).getTime()) / 60000);
  if (minutes < 1) return 'الآن';
  if (minutes < 60) return minutes === 1 ? 'منذ دقيقة' : minutes === 2 ? 'منذ دقيقتين' : `منذ ${minutes} ${minutes <= 10 ? 'دقائق' : 'دقيقة'}`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return hours === 1 ? 'منذ ساعة' : hours === 2 ? 'منذ ساعتين' : `منذ ${hours} ${hours <= 10 ? 'ساعات' : 'ساعة'}`;
  const days = Math.floor(hours / 24);
  if (days < 30) return days === 1 ? 'منذ يوم' : days === 2 ? 'منذ يومين' : `منذ ${days} ${days <= 10 ? 'أيام' : 'يومًا'}`;
  const months = Math.floor(days / 30);
  if (months < 12) return months === 1 ? 'منذ شهر' : months === 2 ? 'منذ شهرين' : `منذ ${months} ${months <= 10 ? 'أشهر' : 'شهرًا'}`;
  const years = Math.floor(months / 12);
  return years === 1 ? 'منذ سنة' : years === 2 ? 'منذ سنتين' : `منذ ${years} سنوات`;
}
