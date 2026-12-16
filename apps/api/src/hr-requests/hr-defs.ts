// تعريف نماذج طلبات الموظفين: حقولها وتسلسل موافقاتها. نموذج جديد = إضافة سطر هنا.
export type HrDept = 'HR' | 'DIRECTOR' | 'FINANCE';
export type HrType = 'PAPER_MISSION' | 'LEAVE' | 'OVERTIME' | 'SECONDARY_WORK' | 'PURCHASE_ASSET' | 'EXPENSE_REQUEST' | 'MONTHLY_ADVANCE' | 'LOAN' | 'CUSTODY_SETTLEMENT';

export const HR_DEPT_LABEL: Record<HrDept, string> = { HR: 'الموارد البشرية', DIRECTOR: 'الإدارة', FINANCE: 'الشؤون المالية' };
export const HR_DEPT_PERMISSION: Record<HrDept, string> = { HR: 'requests.hr.approve', DIRECTOR: 'requests.director.approve', FINANCE: 'requests.finance.approve' };

export interface Field { key: string; label: string; type: 'date' | 'time' | 'number' | 'money' | 'select' | 'text'; required?: boolean; zero?: boolean; options?: Array<{ value: string; label: string }> }
export interface HrTypeDef { label: string; steps: HrDept[]; fields: Field[]; amount?: { label: string; category: string; apply: 'DUE' | 'ADVANCE' | 'NONE' }; help: string }

const HR_BASE = {
  PAPER_MISSION: {
    label: 'طلب مهمة ورقية (عدم بصم)', steps: ['HR'], help: 'عند عدم البصم على جهاز البصمة: اذكر اليوم والسبب ليُعتمد حضورك.',
    fields: [
      { key: 'date', label: 'تاريخ اليوم', type: 'date', required: true },
      { key: 'kind', label: 'الحالة', type: 'select', required: true, options: [{ value: 'FORGOT_IN', label: 'نسيت بصمة الدخول' }, { value: 'FORGOT_OUT', label: 'نسيت بصمة الخروج' }, { value: 'FIELD', label: 'مهمة خارج الجامعة' }, { value: 'DEVICE', label: 'عطل بجهاز البصمة' }] },
      { key: 'timeIn', label: 'وقت الدخول', type: 'time' },
      { key: 'timeOut', label: 'وقت الخروج', type: 'time' },
      { key: 'reason', label: 'السبب/تفاصيل المهمة', type: 'text', required: true },
    ],
  },
  LEAVE: {
    label: 'طلب إجازة موظف', steps: ['HR', 'DIRECTOR'], help: 'تُراجَع من الموارد البشرية ثم تعتمدها الإدارة.',
    fields: [
      { key: 'leaveType', label: 'نوع الإجازة', type: 'select', required: true, options: [{ value: 'ANNUAL', label: 'سنوية' }, { value: 'SICK', label: 'مرضية' }, { value: 'EMERGENCY', label: 'طارئة' }, { value: 'UNPAID', label: 'بدون راتب' }, { value: 'MATERNITY', label: 'أمومة' }, { value: 'OTHER', label: 'أخرى' }] },
      { key: 'from', label: 'من تاريخ', type: 'date', required: true },
      { key: 'to', label: 'إلى تاريخ (آخر يوم)', type: 'date', required: true },
      { key: 'reason', label: 'السبب', type: 'text' },
    ],
  },
  OVERTIME: {
    label: 'طلب عمل إضافي (مقطوع) وأمر صرف', steps: ['HR', 'DIRECTOR', 'FINANCE'], amount: { label: 'المبلغ المقطوع المطلوب', category: 'عمل إضافي', apply: 'DUE' }, help: 'تُراجَع بالتسلسل: الموارد البشرية ثم الإدارة ثم المالية. بعد الاعتماد يصدر أمر صرف ويُسجَّل مستحقاً لك.',
    fields: [
      { key: 'date', label: 'تاريخ العمل', type: 'date', required: true },
      { key: 'hours', label: 'عدد الساعات (اختياري)', type: 'number' },
      { key: 'description', label: 'وصف العمل الإضافي', type: 'text', required: true },
    ],
  },
  SECONDARY_WORK: {
    label: 'طلب عمل ثانوي/خاص (مقطوع) وأمر صرف', steps: ['HR', 'DIRECTOR', 'FINANCE'], amount: { label: 'المبلغ المقطوع المطلوب', category: 'عمل ثانوي', apply: 'DUE' }, help: 'أعمال خاصة خارج مهامك الأساسية. نفس تسلسل العمل الإضافي.',
    fields: [
      { key: 'date', label: 'تاريخ العمل', type: 'date', required: true },
      { key: 'description', label: 'وصف العمل', type: 'text', required: true },
      { key: 'beneficiary', label: 'الجهة المستفيدة (اختياري)', type: 'text' },
    ],
  },
} satisfies Record<string, HrTypeDef>;
const EXPENSE_KINDS = [{ value: 'TRAVEL', label: 'سفر' }, { value: 'MISSION', label: 'مهمة' }, { value: 'MEAL', label: 'غداء على سفر' }, { value: 'FUEL', label: 'وقود سيارة' }, { value: 'OTHER', label: 'أخرى' }];
const MORE = {
  PURCHASE_ASSET: {
    label: 'طلب شراء (أصول الجامعة)', steps: ['DIRECTOR', 'FINANCE'], amount: { label: 'التكلفة التقديرية', category: 'شراء أصول', apply: 'NONE' }, help: 'اذكر المادة والكمية والمبرر. تعتمدها الإدارة ثم المالية، والتنفيذ والإدخال في سجل الأصول لاحقاً.',
    fields: [
      { key: 'item', label: 'المادة/الأصل المطلوب', type: 'text', required: true },
      { key: 'quantity', label: 'الكمية', type: 'number', required: true },
      { key: 'reason', label: 'مبرر الشراء', type: 'text', required: true },
      { key: 'supplier', label: 'المورّد المقترح (اختياري)', type: 'text' },
    ],
  },
  EXPENSE_REQUEST: {
    label: 'طلب صرف مبلغ كمصروف (سفر، مهمة، وقود...)', steps: ['DIRECTOR', 'FINANCE'], amount: { label: 'المبلغ المطلوب', category: 'مصروف', apply: 'DUE' }, help: 'بعد اعتماد الإدارة والمالية يُسجَّل مستحقاً لك وتصرفه المالية بسند دفع.',
    fields: [
      { key: 'expenseKind', label: 'نوع المصروف', type: 'select', required: true, options: EXPENSE_KINDS },
      { key: 'date', label: 'التاريخ', type: 'date', required: true },
      { key: 'description', label: 'التفاصيل (الوجهة/الغرض)', type: 'text', required: true },
    ],
  },
  MONTHLY_ADVANCE: {
    label: 'طلب سلفة شهرية', steps: ['HR', 'DIRECTOR', 'FINANCE'], amount: { label: 'مبلغ السلفة', category: 'سلفة شهرية', apply: 'ADVANCE' }, help: 'تُراجَع بالتسلسل. عند الاعتماد تُسجَّل سلفة عليك تُسدَّد من الراتب.',
    fields: [
      { key: 'forMonth', label: 'عن شهر (مثال 2027-03)', type: 'text', required: true },
      { key: 'reason', label: 'السبب', type: 'text' },
    ],
  },
  LOAN: {
    label: 'طلب قرض مالي', steps: ['HR', 'DIRECTOR', 'FINANCE'], amount: { label: 'مبلغ القرض', category: 'قرض', apply: 'ADVANCE' }, help: 'اذكر عدد الأشهر المطلوبة للسداد. عند الاعتماد يُسجَّل القرض عليك.',
    fields: [
      { key: 'months', label: 'عدد أشهر السداد', type: 'number', required: true },
      { key: 'reason', label: 'السبب', type: 'text', required: true },
    ],
  },
  CUSTODY_SETTLEMENT: {
    label: 'تفنيد عهدة مالية', steps: ['FINANCE'], help: 'لمن استلم عهدة مالية: اذكر المبلغ المستلم والمصروف والمُرجَع. المحاسب يعتمد التفنيد، والفرق يُسجَّل تلقائياً.',
    fields: [
      { key: 'custodyDate', label: 'تاريخ استلام العهدة', type: 'date', required: true },
      { key: 'custodyAmount', label: 'مبلغ العهدة المستلمة', type: 'money', required: true },
      { key: 'spentAmount', label: 'المبلغ المصروف فعلاً', type: 'money', required: true, zero: true },
      { key: 'returnedAmount', label: 'المبلغ المُرجَع للصندوق', type: 'money', required: true, zero: true },
      { key: 'details', label: 'تفصيل المصروفات (بنود وفواتير)', type: 'text', required: true },
    ],
  },
} satisfies Record<string, HrTypeDef>;
export const HR_TYPES = { ...HR_BASE, ...MORE } as Record<HrType, HrTypeDef>;
export const HR_TYPE_KEYS = Object.keys(HR_TYPES) as HrType[];
