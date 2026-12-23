// تعريفات وحدة الموارد البشرية: أنواع القوائم القابلة للتغيير وأثرها، والقيم الابتدائية التي تُنشأ مرة واحدة ثم يديرها المدير.

export const CATEGORIES = { ACADEMIC: 'الكادر الأكاديمي', ADMIN: 'الكادر الإداري' } as const;
export type Category = keyof typeof CATEGORIES;

export interface MetaField { key: string; label: string; options?: Record<string, string>; number?: boolean; bool?: boolean }
export interface LookupKind { label: string; one: string; meta: MetaField[] }

// أثر الحالة الوظيفية: على رأس عمله، موقوف مؤقتاً (يبقى ضمن الكادر)، انتهت خدمته.
export const STATUS_EFFECT = { ACTIVE: 'على رأس عمله', SUSPENDED: 'منقطع مؤقتاً', ENDED: 'انتهت خدمته' };
export const CONTRACT_EFFECT = { DRAFT: 'مسودة', ACTIVE: 'ساري', CLOSED: 'منتهٍ' };
export const DECISION_EFFECT = { APPOINT: 'تعيين', START: 'مباشرة', CHANGE: 'تغيير وظيفي أو ترقية', TRANSFER: 'نقل', STATUS: 'تغيير الحالة الوظيفية', END: 'انتهاء الخدمة', NOTE: 'توثيق فقط' };
export const PAY_EFFECT = { ADD: 'إضافة', DEDUCT: 'حسم' };

export const LOOKUP_KINDS: Record<string, LookupKind> = {
  CLASSIFICATION: { label: 'التصنيفات الوظيفية', one: 'تصنيف', meta: [{ key: 'category', label: 'الفئة', options: CATEGORIES }] },
  JOB_TITLE: { label: 'المسميات الوظيفية', one: 'مسمى', meta: [] },
  RANK: { label: 'الرتب والدرجات العلمية', one: 'رتبة', meta: [{ key: 'quota', label: 'النصاب الأسبوعي (ساعة)', number: true }] },
  DEGREE: { label: 'المؤهلات العلمية', one: 'مؤهل', meta: [] },
  UNIT: { label: 'الإدارات والوحدات', one: 'إدارة', meta: [] },
  STATUS: { label: 'الحالات الوظيفية', one: 'حالة', meta: [{ key: 'effect', label: 'أثرها', options: STATUS_EFFECT }, { key: 'paid', label: 'يستحق راتباً', bool: true }] },
  DECISION: { label: 'أنواع القرارات الوظيفية', one: 'قرار', meta: [{ key: 'effect', label: 'أثره', options: DECISION_EFFECT }] },
  CONTRACT_TYPE: { label: 'أنواع العقود', one: 'نوع', meta: [] },
  CONTRACT_STATUS: { label: 'حالات العقود', one: 'حالة', meta: [{ key: 'effect', label: 'أثرها', options: CONTRACT_EFFECT }] },
  LOAD_TYPE: { label: 'أنواع التكليف التدريسي', one: 'نوع', meta: [] },
  PAY_ITEM: { label: 'البدلات والمكافآت والحسميات', one: 'بند', meta: [{ key: 'effect', label: 'أثره على الراتب', options: PAY_EFFECT }] },
};

export const RECORD_KINDS: Record<string, string> = {
  TEACHING: 'خبرة تدريسية', PROFESSIONAL: 'خبرة مهنية', RESEARCH: 'بحث أو منشور', TRAINING: 'دورة تدريبية', SKILL: 'مهارة أو كفاءة', MEMBERSHIP: 'عضوية أو لجنة',
};

type Seed = [name: string, meta?: Record<string, unknown>];
export const LOOKUP_SEEDS: Record<string, Seed[]> = {
  CLASSIFICATION: [
    ...['عضو هيئة تدريسية', 'مدرّس', 'معيد', 'محاضر', 'مشرف مخبر'].map((n): Seed => [n, { category: 'ACADEMIC' }]),
    ...['إداري', 'فني', 'مالي', 'خدمات'].map((n): Seed => [n, { category: 'ADMIN' }]),
  ],
  JOB_TITLE: ['عميد', 'نائب عميد', 'رئيس قسم', 'أستاذ مقرر', 'مدير إدارة', 'رئيس شعبة', 'موظف', 'سكرتير', 'محاسب', 'فني حاسوب'].map((n): Seed => [n]),
  RANK: [['أستاذ', { quota: 8 }], ['أستاذ مساعد', { quota: 10 }], ['مدرّس', { quota: 12 }], ['محاضر', { quota: 14 }], ['معيد', { quota: 16 }]],
  DEGREE: ['دكتوراه', 'ماجستير', 'دبلوم دراسات عليا', 'إجازة جامعية', 'معهد متوسط', 'ثانوية عامة'].map((n): Seed => [n]),
  UNIT: ['رئاسة الجامعة', 'الأمانة العامة', 'شؤون الطلاب', 'القبول والتسجيل', 'الشؤون المالية', 'الموارد البشرية', 'تقنية المعلومات', 'المكتبة', 'الامتحانات'].map((n): Seed => [n]),
  STATUS: [
    ['على رأس عمله', { effect: 'ACTIVE', paid: true }], ['تحت التجربة', { effect: 'ACTIVE', paid: true }], ['إجازة بلا راتب', { effect: 'SUSPENDED', paid: false }], ['معار أو موفد', { effect: 'SUSPENDED', paid: false }], ['موقوف عن العمل', { effect: 'SUSPENDED', paid: false }],
    ['مستقيل', { effect: 'ENDED', paid: false }], ['منتهي العقد', { effect: 'ENDED', paid: false }], ['متقاعد', { effect: 'ENDED', paid: false }],
  ],
  DECISION: [
    ['قرار تعيين', { effect: 'APPOINT' }], ['مباشرة عمل', { effect: 'START' }], ['ترقية', { effect: 'CHANGE' }], ['تغيير المسمى الوظيفي', { effect: 'CHANGE' }], ['نقل', { effect: 'TRANSFER' }],
    ['تغيير الحالة الوظيفية', { effect: 'STATUS' }], ['استقالة', { effect: 'END' }], ['انتهاء خدمة', { effect: 'END' }], ['كتاب شكر', { effect: 'NOTE' }], ['عقوبة', { effect: 'NOTE' }],
  ],
  CONTRACT_TYPE: ['دوام كامل', 'دوام جزئي', 'محاضر بالساعات', 'عقد مؤقت'].map((n): Seed => [n]),
  CONTRACT_STATUS: [['مسودة', { effect: 'DRAFT' }], ['ساري', { effect: 'ACTIVE' }], ['منتهٍ', { effect: 'CLOSED' }], ['مجدَّد بعقد جديد', { effect: 'CLOSED' }], ['مفسوخ', { effect: 'CLOSED' }]],
  LOAD_TYPE: ['نظري', 'عملي', 'إشراف على مشاريع', 'تكليف إداري', 'ساعات مكتبية'].map((n): Seed => [n]),
  PAY_ITEM: [['بدل نقل', { effect: 'ADD' }], ['بدل سكن', { effect: 'ADD' }], ['تعويض إداري', { effect: 'ADD' }], ['مكافأة', { effect: 'ADD' }], ['ساعات تدريس إضافية', { effect: 'ADD' }], ['تأمينات اجتماعية', { effect: 'DEDUCT' }], ['حسم إداري', { effect: 'DEDUCT' }]],
};

export const APPROVER_LABEL: Record<string, string> = { MANAGER: 'المدير المباشر', HR: 'الموارد البشرية', DIRECTOR: 'الإدارة' };
export const APPROVER_PERMISSION: Record<string, string> = { HR: 'hr.leaves.approve', DIRECTOR: 'requests.director.approve' };

export const LEAVE_SEEDS = [
  { nameAr: 'إجازة سنوية', annualBalance: 21, minServiceMonths: 6, maxCarryOver: 7, approvalPath: ['MANAGER', 'HR'] },
  { nameAr: 'إجازة مرضية', annualBalance: 30, requiresAttachment: true, approvalPath: ['HR'] },
  { nameAr: 'إجازة طارئة', annualBalance: 5, maxPerRequest: 2, approvalPath: ['MANAGER', 'HR'] },
  { nameAr: 'إجازة أمومة', annualBalance: 90, countHolidays: true, gender: 'FEMALE', requiresAttachment: true, approvalPath: ['HR'] },
  { nameAr: 'إجازة بلا راتب', payPercent: 0, approvalPath: ['MANAGER', 'HR', 'DIRECTOR'] },
  { nameAr: 'إذن ساعي', unit: 'HOUR', annualBalance: 24, maxPerRequest: 3, approvalPath: ['MANAGER'] },
];

export const DEFAULT_SCHEDULE = { nameAr: 'الدوام الرسمي', days: [0, 1, 2, 3, 4].map((day) => ({ day, start: '08:00', end: '15:00' })), graceMinutes: 15, isDefault: true, appliesTo: [] as string[] };

export interface PayRules { monthDays: number; absenceDayPercent: number; deductAbsence: boolean; deductUnpaidLeave: boolean; deductLate: boolean; prorate: boolean }
export const DEFAULT_PAY_RULES: PayRules = { monthDays: 30, absenceDayPercent: 100, deductAbsence: true, deductUnpaidLeave: true, deductLate: false, prorate: true };

export const LEAVE_STATUS = { SUBMITTED: 'قيد الاعتماد', RETURNED: 'مُعاد للاستكمال', APPROVED: 'معتمد', REJECTED: 'مرفوض', CANCELLED: 'ملغى' };
