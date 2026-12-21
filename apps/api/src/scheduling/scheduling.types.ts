// محرك الجدولة المشترك (محاضرات + امتحانات). كل شيء هنا صرف (بلا قاعدة بيانات) لسهولة الاختبار.
export interface Slot {
  id: string;        // مثل "sat-1" أو "2027-01-10-am"
  dayKey: string;    // اليوم/التاريخ (لتجميع الفترات وحساب الفراغات)
  order: number;     // ترتيب الفترة داخل اليوم (متتالية 0،1،2…)
  label?: string;
  start?: string;    // HH:MM (للعرض والنشر)
  end?: string;
  offHours?: boolean; // خارج أيام/ساعات الدوام المعتمدة: لا يُستخدم أبداً
}

export interface Room {
  name?: string;      // للعرض
  id: string;
  capacity: number;
  type?: string;          // قاعة، مخبر، حاسوب…
  features?: string[];    // بروجكتور، حواسيب…
  shared?: boolean;       // قاعة افتراضية (عن بعد/أونلاين): لا يُعدّ اجتماع محاضرتين فيها تعارضاً، ولا تُختار إلا لمحاضرة تطلب نوعها
}

export interface SchedEvent {
  id: string;
  title: string;
  audience: string[];       // شعب/طلاب: أي تقاطع بين حدثين = تعارض
  teachers?: string[];      // محاضرون/مراقبون: تقاطع = تعارض
  size: number;             // عدد الطلاب (للسعة)
  duration?: number;        // عدد الفترات المتتالية (افتراضي 1)
  roomType?: string;        // نوع القاعة المطلوب
  features?: string[];      // تجهيزات مطلوبة
  allowSplitRooms?: boolean; // الامتحانات: توزيع الطلاب على أكثر من قاعة
  meta?: Record<string, unknown>; // بيانات يحملها الحدث للنشر (كلية/سنة/مقرر…)
  fixed?: { slotId: string; roomIds?: string[] }; // تثبيت مسبق
}

export interface Rules {
  // أدنى فاصل (بعدد الفترات) بين حدثين لنفس الجمهور في اليوم نفسه؛ 0 = لا شرط. للامتحانات غالباً يوم كامل عبر maxPerDay.
  minGapSlots?: number;
  maxPerDayAudience?: number;      // أقصى عدد أحداث لنفس الجمهور في اليوم
  minDaysBetweenAudience?: number; // الامتحانات: أيام فاصلة بين امتحانَي الجمهور نفسه (يتطلب dayOrder)
  dayOrder?: string[];             // ترتيب أيام الأسبوع/التواريخ
  unavailable?: Record<string, string[]>; // محاضر → فترات غير متاحة
  preferredDays?: Record<string, string[]>; // محاضر → أيام دوام مفضلة (تفضيل ناعم)
  preferredSlots?: Record<string, string[]>; // محاضر → فترات مفضلة (تفضيل ناعم)
  // وضع كل قيد قابل للتضحية: hard = إلزامي، soft = يمكن كسره بعقوبة (للقيد الأهم)، off = معطّل.
  modes?: Partial<Record<RelaxableKind, ConstraintMode>>;
  weights?: Partial<Weights>;
}

export type ConstraintMode = 'hard' | 'soft' | 'off';
export type RelaxableKind = 'DAY_LIMIT' | 'GAP' | 'DAYS_BETWEEN' | 'UNAVAILABLE';
export const RELAXABLE: RelaxableKind[] = ['DAY_LIMIT', 'GAP', 'DAYS_BETWEEN', 'UNAVAILABLE'];

export interface Weights {
  relaxed: number;     // عقوبة كل قيد مرن تم كسره
  preference: number;  // عقوبة وضع محاضر في يوم غير مفضل
  gaps: number;        // الفراغات داخل يوم الجمهور
  balance: number;     // عدم توازن توزيع الأيام
  roomWaste: number;   // هدر السعة
  teacherLoad: number; // تكدّس المحاضر في يوم واحد
  spread: number;      // قرب الحدثين من نفس الجمهور (امتحانات)
}

export const DEFAULT_WEIGHTS: Weights = { relaxed: 6, preference: 5, gaps: 3, balance: 2, roomWaste: 0.5, teacherLoad: 1, spread: 2 };

export interface Problem {
  slots: Slot[];
  rooms: Room[];
  events: SchedEvent[];
  rules?: Rules;
  // رمز جمهور عام (مثل كلية|سنة) → الرموز الذرية التي يشملها (قسم|سنة|مسار). يُستعمل لكشف التعارض الحقيقي بين محاضرات مشتركة.
  audienceCovers?: Record<string, string[]>;
}

export interface Placement { eventId: string; slotId: string; roomIds: string[] }

export type ViolationKind = 'AUDIENCE' | 'TEACHER' | 'ROOM' | 'CAPACITY' | 'ROOM_TYPE' | 'FEATURES' | 'UNAVAILABLE' | 'WORKDAY' | 'DAY_LIMIT' | 'GAP' | 'DAYS_BETWEEN' | 'DURATION' | 'UNKNOWN';
export interface Violation { kind: ViolationKind; eventIds: string[]; message: string; shared?: string[] }

export interface QualityReport {
  hard: Violation[];
  relaxed: Violation[];   // قيود مرنة تم كسرها عمداً (للتضحية بها لصالح قيد أهم)
  unplaced: Array<{ eventId: string; reason: string }>;
  metrics: { gaps: number; maxDayImbalance: number; roomWaste: number; teacherPeak: number; spreadPenalty: number };
  penalties?: { hard: number; unplaced: number; gaps: number; balance: number; roomWaste: number; teacherLoad: number; spread: number; preference: number; relaxed: number }; // تفصيل الخصم من 100
  adherence?: { workdayViolations: number; availabilityViolations: number; prefDaysMet: number; prefDaysTotal: number; prefSlotsMet: number; prefSlotsTotal: number };
  criteria?: Criterion[]; // جدول معايير التقييم: إلزامية (صلاحية) وجودة
  score: number;       // 0..100 (100 أفضل)
  cost: number;
}

export interface SolveResult { placements: Placement[]; report: QualityReport; seed: number }

export interface Criterion {
  key: string;
  label: string;
  group: 'MANDATORY' | 'QUALITY';
  weight: string;    // وصف الوزن/العقوبة (مثل «15 لكل تعارض»)
  value: number;     // القيمة المقيسة (عدد/مقياس)
  deduction: number; // الخصم من 100
  note: string;      // شرح بالعربية
}
