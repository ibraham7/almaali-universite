// تعريف أنواع طلبات الطلاب وجهات الموافقة. إضافة نموذج جديد = إضافة سطر هنا.
export type Dept = 'EXAMS' | 'FINANCE' | 'DEAN' | 'AFFAIRS' | 'REGISTRY';
export type ReqType = 'SUPPLEMENTARY_EXAM' | 'PRACTICAL_RETAKE' | 'GRADUATION_CEREMONY' | 'COURSE_DROP' | 'CLEARANCE';

export const DEPT_LABEL: Record<Dept, string> = { EXAMS: 'قسم الامتحانات', FINANCE: 'الشؤون المالية', DEAN: 'العمادة', AFFAIRS: 'شؤون الطلاب', REGISTRY: 'القبول والتسجيل' };
// مفتاح الصلاحية الذي يخوّل صاحبه البتّ في بند هذه الجهة.
export const DEPT_PERMISSION: Record<Dept, string> = { EXAMS: 'requests.exams.approve', FINANCE: 'requests.finance.approve', DEAN: 'requests.dean.approve', AFFAIRS: 'requests.affairs.approve', REGISTRY: 'requests.registry.approve' };
export const VIEW_ALL_PERMISSION = 'requests.queue.view';

export type CourseSource = 'failed' | 'taken' | 'active' | null;
export interface TypeDef { label: string; steps: Dept[]; courses: CourseSource; kinds?: Array<{ value: string; label: string }>; help: string }

export const TYPES: Record<ReqType, TypeDef> = {
  SUPPLEMENTARY_EXAM: { label: 'طلب تقديم مواد على دورة تكميلية', steps: ['FINANCE', 'EXAMS'], courses: 'failed', kinds: [{ value: 'SEMESTER', label: 'دورة فصلية' }, { value: 'GRADUATE', label: 'دورة خريجين' }], help: 'اختر المواد الراسبة التي تريد التقدّم لها. يُشترط سداد الرسوم (المالية) ثم موافقة الامتحانات.' },
  PRACTICAL_RETAKE: { label: 'طلب إعادة عملي لمادة أو عدة مواد', steps: ['FINANCE', 'EXAMS'], courses: 'taken', help: 'اختر المواد التي تريد إعادة الجزء العملي فيها.' },
  GRADUATION_CEREMONY: { label: 'طلب تسجيل على حفل التخرج', steps: ['FINANCE', 'AFFAIRS'], courses: null, help: 'للخريجين: تُراجَع الذمة المالية ثم يوافق شؤون الطلاب.' },
  COURSE_DROP: { label: 'طلب تنزيل مواد', steps: ['EXAMS', 'FINANCE', 'DEAN', 'AFFAIRS'], courses: 'active', help: 'ورقة مشتركة: توقّعها الامتحانات والمالية والعمادة وشؤون الطلاب (بالتوازي). عند اكتمال الموافقات تُنزَّل المواد من تسجيلك تلقائياً.' },
  CLEARANCE: { label: 'طلب براءة ذمة', steps: ['FINANCE', 'EXAMS', 'AFFAIRS', 'REGISTRY'], courses: null, help: 'تُراجَع ذمتك المالية والامتحانية والطلابية والأكاديمية، وتُصدر عند اكتمال التوقيعات.' },
};

export const TYPE_KEYS = Object.keys(TYPES) as ReqType[];
export const REQ_STATUS_LABEL: Record<string, string> = { SUBMITTED: 'قيد الدراسة', APPROVED: 'موافَق عليه', REJECTED: 'مرفوض', CANCELLED: 'ملغى' };
