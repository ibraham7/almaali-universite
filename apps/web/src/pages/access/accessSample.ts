// بيانات تجريبية لتصميم شاشتي «الأدوار والصلاحيات» و«ملف صلاحيات المستخدم». لا ربط بالخادم بعد.
export interface SampleRole { id: string; name: string; description: string; scope: string; users: number; active: boolean }
export const SAMPLE_ROLES: SampleRole[] = [
  { id: 'r1', name: 'موظف التسجيل', description: 'مسؤول عن استقبال طلبات التسجيل ومتابعتها.', scope: 'الكلية', users: 8, active: true },
  { id: 'r2', name: 'مسؤول شؤون الطلاب', description: 'متابعة طلبات الطلاب وخدمات الشؤون.', scope: 'الكلية', users: 6, active: true },
  { id: 'r3', name: 'مسؤول الامتحانات', description: 'إدارة الجداول الامتحانية وإدخال الدرجات.', scope: 'الكلية', users: 5, active: true },
  { id: 'r4', name: 'أمين مكتب', description: 'أعمال المكتب الإداري واعتماد المراسلات.', scope: 'الجامعة', users: 3, active: true },
  { id: 'r5', name: 'مشرف أكاديمي', description: 'متابعة الإرشاد والخطط الدراسية.', scope: 'الكلية', users: 4, active: false },
];

export interface SamplePermissionGroup { module: string; items: Array<{ key: string; name: string; sensitive?: boolean }> }
export const SAMPLE_PERMISSION_GROUPS: SamplePermissionGroup[] = [
  { module: 'القبول والتسجيل', items: [
    { key: 'registration.enrollments.view', name: 'عرض تسجيلات الطلاب' },
    { key: 'registration.enrollments.approve', name: 'اعتماد التسجيل' },
    { key: 'registration.periods.manage', name: 'إدارة فترات التسجيل' },
  ] },
  { module: 'شؤون الطلاب', items: [
    { key: 'students.records.view', name: 'عرض سجلات الطلاب' },
    { key: 'students.requests.update', name: 'معالجة طلبات الطلاب' },
  ] },
  { module: 'التقارير والإحصاءات', items: [
    { key: 'oversight.reports.view', name: 'عرض التقارير' },
    { key: 'oversight.reports.export', name: 'تصدير التقارير' },
  ] },
  { module: 'النتائج والدرجات', items: [
    { key: 'results.grades.view', name: 'عرض الدرجات', sensitive: true },
    { key: 'results.grades.create', name: 'إدخال الدرجات', sensitive: true },
    { key: 'results.grades.approve', name: 'اعتماد الدرجات', sensitive: true },
  ] },
  { module: 'الإعدادات', items: [
    { key: 'settings.academic.view', name: 'عرض الإعدادات الأكاديمية' },
    { key: 'settings.academic.approve', name: 'اعتماد الإعدادات الأكاديمية', sensitive: true },
  ] },
];
export const SAMPLE_SELECTED = ['registration.enrollments.view', 'registration.enrollments.approve', 'students.records.view', 'students.requests.update', 'oversight.reports.view'];

export const SAMPLE_DELEGATIONS = [
  { who: 'سارة أحمد', what: 'اعتماد طلبات التسجيل', scope: 'كلية الآداب', period: '01/12/2026 – 12/12/2026', state: 'سارية' },
  { who: 'محمد خالد', what: 'إدارة الامتحانات', scope: 'كلية العلوم', period: '15/12/2026 – 01/01/2027', state: 'سارية' },
  { who: 'علي حسن', what: 'إصدار التقارير', scope: 'الكلية', period: '10/11/2026 – 20/11/2026', state: 'منتهية' },
];

export const SAMPLE_LOG = [
  { action: 'إسناد دور', actionTone: 'green', note: 'إسناد دور «موظف التسجيل» لأحمد محمد', by: 'بشرى عمر', at: '10/12/2026 – 11:24' },
  { action: 'تعديل صلاحيات', actionTone: 'blue', note: 'تعديل صلاحيات دور «مسؤول الامتحانات»', by: 'بشرى عمر', at: '10/12/2026 – 10:48' },
  { action: 'تفويض', actionTone: 'gold', note: 'تفويض «اعتماد طلبات التسجيل» لسارة أحمد', by: 'محمد أحمد', at: '09/12/2026 – 16:30' },
  { action: 'إلغاء تفويض', actionTone: 'navy', note: 'إلغاء تفويض مؤقت لخالد محمد', by: 'بشرى عمر', at: '09/12/2026 – 13:15' },
];
