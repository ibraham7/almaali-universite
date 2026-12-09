import type { AuthUser } from '../types/auth';

// المسجّل اطلاع فقط على الإدارة الأكاديمية (مقررات، خطط، شعب، فصول، سنوات، فترات تسجيل): لا إضافة ولا تعديل ولا اعتماد. الخادم يفرض ذلك أيضاً (403).
export function isAcademicReadOnly(user: AuthUser | null | undefined) {
  return user?.role === 'REGISTRAR';
}
