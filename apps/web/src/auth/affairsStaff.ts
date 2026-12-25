import type { AuthUser } from '../types/auth';
import { staffPageOf } from './staffPages';

// موظف شؤون الطلاب: حساب بدور مستقل AFFAIRS_STAFF. تُفتح له لوحة الشؤون وحدها، والخادم يرفض مسارات المسجّل والأكاديمية.
export function isAffairsOnly(user: AuthUser | null | undefined) {
  if (user?.role !== 'AFFAIRS_STAFF') return false;
  // من جمع مع الشؤون دوراً وظيفياً آخر لا يُحصر بلوحة الشؤون.
  return (user.roles ?? []).every((r) => ['AFFAIRS_STAFF', 'EMPLOYEE', 'FACULTY_STAFF'].includes(r));
}

// هل تظهر لوحة «شؤون الطلاب» (لوحة الموظفين) لهذا المستخدم؟ المدير وموظف الشؤون والمسجّل. المشرف له صفحة مستقلة (/advisor/affairs).
export function canSeeAffairs(user: AuthUser | null | undefined) {
  if (!user) return false;
  return ['SYSTEM_ADMIN', 'AFFAIRS_STAFF', 'REGISTRAR'].some((r) => (user.roles ?? [user.role]).includes(r));
}

// المسارات المسموحة لموظف الشؤون: لوحة الشؤون، وحسابه الشخصي، وطباعة الوثائق الصادرة منها، وصفحة الدخول الرئيسية التي توجّهه.
export function isPathAllowedForAffairsOnly(pathname: string) {
  // صفحات الموظفين المشتركة (امتحانات، تدريس، تقويم...) تفتح له فقط إن مُنح صلاحيتها (StaffPageGate).
  return Boolean(staffPageOf(pathname)) || pathname === '/my-hr-requests' || pathname === '/notifications' || pathname === '/dashboard' || pathname === '/affairs' || pathname === '/account' || pathname === '/guide' || pathname === '/my-file' || pathname === '/security' || pathname.startsWith('/affairs/') || pathname.startsWith('/documents/');
}
