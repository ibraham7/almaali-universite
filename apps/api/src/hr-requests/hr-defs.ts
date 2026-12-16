// تعريف نماذج طلبات الموظفين: حقولها وتسلسل موافقاتها. نموذج جديد = إضافة سطر هنا.
export type HrDept = 'HR' | 'DIRECTOR' | 'FINANCE';
export type HrType = 'PAPER_MISSION' | 'LEAVE' | 'OVERTIME' | 'SECONDARY_WORK';

export const HR_DEPT_LABEL: Record<HrDept, string> = { HR: 'الموارد البشرية', DIRECTOR: 'الإدارة', FINANCE: 'الشؤون المالية' };
export const HR_DEPT_PERMISSION: Record<HrDept, string> = { HR: 'requests.hr.approve', DIRECTOR: 'requests.director.approve', FINANCE: 'requests.finance.approve' };

export interface Field { key: string; label: string; type: 'date' | 'time' | 'number' | 'select' | 'text'; required?: boolean; options?: Array<{ value: string; label: string }> }
export interface HrTypeDef { label: string; steps: HrDept[]; fields: Field[]; amount?: { label: string; category: string }; help: string }

export const HR_TYPES: Record<HrType, HrTypeDef> = {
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
    label: 'طلب عمل إضافي (مقطوع) وأمر صرف', steps: ['HR', 'DIRECTOR', 'FINANCE'], amount: { label: 'المبلغ المقطوع المطلوب', category: 'عمل إضافي' }, help: 'تُراجَع بالتسلسل: الموارد البشرية ثم الإدارة ثم المالية. بعد الاعتماد يصدر أمر صرف ويُسجَّل مستحقاً لك.',
    fields: [
      { key: 'date', label: 'تاريخ العمل', type: 'date', required: true },
      { key: 'hours', label: 'عدد الساعات (اختياري)', type: 'number' },
      { key: 'description', label: 'وصف العمل الإضافي', type: 'text', required: true },
    ],
  },
  SECONDARY_WORK: {
    label: 'طلب عمل ثانوي/خاص (مقطوع) وأمر صرف', steps: ['HR', 'DIRECTOR', 'FINANCE'], amount: { label: 'المبلغ المقطوع المطلوب', category: 'عمل ثانوي' }, help: 'أعمال خاصة خارج مهامك الأساسية. نفس تسلسل العمل الإضافي.',
    fields: [
      { key: 'date', label: 'تاريخ العمل', type: 'date', required: true },
      { key: 'description', label: 'وصف العمل', type: 'text', required: true },
      { key: 'beneficiary', label: 'الجهة المستفيدة (اختياري)', type: 'text' },
    ],
  },
};
export const HR_TYPE_KEYS = Object.keys(HR_TYPES) as HrType[];
