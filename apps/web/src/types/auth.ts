export interface AuthUser {
  id: string;
  email: string;
  // الدور الأساسي للواجهة (نوع الحساب أو أعلى دور وظيفي مسند).
  role: string;
  // كل أدواره: نوع الحساب + الأدوار الوظيفية المسندة (مسجّل، مشرف...).
  roles?: string[];
  accountType?: string;
  // هل تظهر له وحدة شؤون الطلاب (للمشرف: إذا أضافه المدير كموظف فعّال). للواجهة فقط؛ الخادم يفرض الصلاحية.
  affairsAccess?: boolean;
  // لغة الواجهة المحفوظة بالحساب.
  language?: string;
}

export interface LoginRequest {
  username: string;
  password: string;
  portal?: 'student' | 'staff';
}

export interface SessionResponse {
  access_token: string;
  user: AuthUser;
}

// الدخول قد ينتهي بجلسة، أو بطلب رمز المصادقة الثنائية، أو بإلزام الإعداد لأول مرة.
export type LoginResponse =
  | SessionResponse
  | { mfa_required: true; mfa_token: string }
  | { mfa_setup_required: true; mfa_token: string };
