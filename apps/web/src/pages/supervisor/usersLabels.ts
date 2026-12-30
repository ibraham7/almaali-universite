import { tc } from '../../i18n';
import { tr } from './i18n';
import type { RoleCode, SystemUser, UserStatus } from '../../api/users';

export function roleLabel(role: RoleCode): string {
  switch (role) {
    case 'SUPER_ADMIN': return tr('superAdministrator');
    case 'SYSTEM_SUPERVISOR': return tr('systemSupervisor');
    case 'EMPLOYEE': return tr('employee');
    case 'STUDENT': return tr('student2');
    case 'ADVISOR': return tr('academicAdvisor');
    case 'REGISTRAR': return tr('registered2');
    case 'SYSTEM_ADMIN': return tr('systemAdministrator');
    case 'SITE_EDITOR': return tr('websiteEditor');
    case 'AFFAIRS_STAFF': return tr('studentAffairsOfficer');
    case 'ACADEMIC_AFFAIRS': return tr('scientificAndAcademicAffairs');
    case 'FINANCE_STAFF': return tr('financeOfficer');
    case 'HR_STAFF': return tr('humanResourcesOfficer');
    case 'LIBRARY_STAFF': return tr('library');
    case 'QUALITY_OFFICE': return tr('qualityOffice');
    case 'SECRETARIAT': return tr('secretariat');
    case 'FACULTY_STAFF': return tr('facultyMember');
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
    case 'PENDING_VERIFICATION': return tr('waitingForActivation');
    case 'ACTIVE': return tr('active3');
    case 'SUSPENDED': return tr('paused');
    case 'LOCKED': return tr('locked');
    case 'DISABLED': return tr('disabled');
  }
}

export function studentName(user: SystemUser): string | null {
  if (!user.student) return null;
  return [user.student.firstName, user.student.middleName, user.student.familyName].filter(Boolean).join(' ');
}

export const userDisplayName = (user: SystemUser) => studentName(user) ?? user.displayName ?? user.username ?? user.student?.universityId ?? user.email;

export function initialsOf(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return tr('text');
  return parts.length === 1 ? parts[0].slice(0, 2) : `${parts[0][0]}${parts[1][0]}`;
}

// «منذ 3 أيام» بصياغة عربية مبسّطة.
export function timeAgo(value?: string | null, now = Date.now()): string {
  if (!value) return tr('hasNotSignedInYet');
  const minutes = Math.floor((now - new Date(value).getTime()) / 60000);
  if (minutes < 1) return tc('now');
  if (minutes < 60) return minutes === 1 ? tr('n1MinuteAgo') : minutes === 2 ? tr('n2MinutesAgo') : tr('ago', { minutes, v1: minutes <= 10 ? tr('minutes') : tr('minutes2') });
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return hours === 1 ? tr('n1HourAgo') : hours === 2 ? tr('n2HoursAgo') : tr('ago2', { hours, v1: hours <= 10 ? tr('hours4') : tr('hours5') });
  const days = Math.floor(hours / 24);
  if (days < 30) return days === 1 ? tr('n1DayAgo') : days === 2 ? tr('n2DaysAgo') : tr('ago3', { days, v1: days <= 10 ? tr('days') : tr('days2') });
  const months = Math.floor(days / 30);
  if (months < 12) return months === 1 ? tr('n1MonthAgo') : months === 2 ? tr('n2MonthsAgo') : tr('ago4', { months, v1: months <= 10 ? tr('months') : tr('months2') });
  const years = Math.floor(months / 12);
  return years === 1 ? tr('n1YearAgo') : years === 2 ? tr('n2YearsAgo') : tr('yearsAgo', { years });
}
