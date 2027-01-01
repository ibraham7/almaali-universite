import { tr, trTerm } from '../i18n/index.js';
// فهرس الإعدادات الأكاديمية. القيم نفسها لا تُكتب هنا: تبقى «غير محددة» حتى تعتمدها الجامعة وتُدخلها لوحة الإدارة بنسخة مؤرخة.
// الأرقام min/max حدود إدخال فقط لمنع الخطأ، وليست قيماً أكاديمية.

export type AcademicSettingType = 'int' | 'decimal' | 'boolean';
export type AcademicSettingGroupId = 'grades' | 'load' | 'attendance' | 'registration' | 'retake' | 'promotion' | 'suspension' | 'graduation' | 'calendar' | 'planDistribution';

export interface AcademicSettingDef {
  key: string;
  group: AcademicSettingGroupId;
  type: AcademicSettingType;
  label: string;
  description: string;
  unit?: string;
  // تختلف قيمته بين الفصل الأول والثاني والصيفي (يظهر حقل «الفصل» عند اقتراحه).
  termAware?: boolean;
  // نوع الفصل الذي ينتمي إليه الإعداد في فئة العبء الدراسي: إلزامي (الأول والثاني) أو اختياري (الصيفي).
  termType?: 'MANDATORY' | 'OPTIONAL';
  // الفصول المسموحة عند termAware (الافتراضي: كل الفصول وأول وثاني وصيفي).
  terms?: Array<'ALL' | 'FIRST' | 'SECOND' | 'SUMMER'>;
  min?: number;
  max?: number;
  // سلوك النظام قبل أن تُعتمد قيمة للإعداد. الرقم الذي لا قيمة افتراضية له يبقى «غير محدد».
  whenUnset?: boolean | number;
  // القيمة الافتراضية تسري على الخطط التي عدد سنواتها هذا الرقم فقط.
  whenUnsetYears?: number;
}

export const ACADEMIC_GROUPS: Array<{ id: AcademicSettingGroupId; label: string; description: string }> = [
  { id: 'grades', label: 'النجاح والتقديرات', description: 'الحد الأدنى للنجاح وحدود المعدل. سلّم العلامات والتقديرات يُدار من صفحة «سلّم الدرجات».' },
  { id: 'load', label: 'العبء الدراسي', description: 'الحد الأدنى والأعلى للساعات المسجلة في الفصل الإلزامي (الأول والثاني) والفصل الاختياري (الصيفي) وحالات الاستثناء.' },
  { id: 'attendance', label: 'الحضور والغياب', description: 'ساعات الدوام الأسبوعية ونسب الحضور والغياب المسموح بها.' },
  { id: 'registration', label: 'التسجيل والحذف والانسحاب', description: 'فترات الحذف والإضافة والانسحاب وحدودها.' },
  { id: 'retake', label: 'إعادة المقررات', description: 'شروط إعادة المقرر وأثرها على المعدل.' },
  { id: 'promotion', label: 'الترفيع بين السنوات', description: 'ساعات النجاح التراكمية المطلوبة للانتقال إلى كل سنة. القيم الافتراضية تسري على الخطط التي مدتها أربع سنوات فقط، وما تعتمده يحل محلها. لكلية عدد سنواتها مختلف حدّد قيماً خاصة بها من «النطاق»، وقبلها لا يُرفَّع طلابها.' },
  { id: 'suspension', label: 'إيقاف القيد والانقطاع', description: 'حدود الإيقاف ومتى يُعدّ الطالب منقطعاً. الفصول تُحتسب بالإلزامية فقط (الأول والثاني) والصيفي الاختياري مستثنى، ولا يُشترط تتابع فصول الانقطاع.' },
  { id: 'graduation', label: 'التخرج ومدة الدراسة', description: 'الساعات اللازمة للتخرج والحدود الدنيا والعليا لمدة الدراسة.' },
  { id: 'planDistribution', label: 'ضوابط توزيع الساعات المعتمدة', description: 'نسب متطلبات الجامعة والكلية والتخصص من مجموع ساعات الخطة الدراسية. نسبة التخصص تُحسب من الباقي. المخالفة تظهر تحذيراً عند إنشاء الخطة أو تعديلها.' },
  { id: 'calendar', label: 'التقويم الأكاديمي', description: 'أسس بناء الفصل. مواعيد كل فصل نفسها تُدار من «الفصول والفترات».' },
];

export const ACADEMIC_SETTING_DEFS: AcademicSettingDef[] = [
  { key: 'passPercent', group: 'grades', type: 'decimal', min: 0, max: 100, unit: '%', label: 'نسبة النجاح في المقرر', description: 'الحد الأدنى للعلامة (من 100) ليُعدّ الطالب ناجحاً في المقرر. يختلف بتصنيف الكلية: النظرية 50% والتطبيقية 60%، فيُحدَّد بنطاق «تصنيف الكلية» بدل قيمة موحدة للجامعة.' },
  { key: 'minGpaGood', group: 'grades', type: 'decimal', min: 0, max: 5, label: 'الحد الأدنى للمعدل التراكمي', description: 'أقل معدل تراكمي مقبول لاستمرار الطالب دون إنذار.' },
  { key: 'probationGpa', group: 'grades', type: 'decimal', min: 0, max: 5, label: 'معدل الإنذار الأكاديمي', description: 'إذا نزل المعدل التراكمي عن هذا الرقم يُنذر الطالب أكاديمياً.' },
  { key: 'maxProbationSemesters', group: 'grades', type: 'int', min: 0, max: 20, unit: 'فصل', label: 'أقصى فصول إنذار متتالية', description: 'عدد الفصول المتتالية المسموحة بالإنذار قبل اتخاذ إجراء أكاديمي.' },

  { key: 'minCreditsPerSemester', group: 'load', termType: 'MANDATORY', type: 'int', termAware: true, terms: ['FIRST', 'SECOND'], min: 0, max: 60, unit: 'ساعة', label: 'الحد الأدنى للساعات في الفصل الإلزامي', description: 'أقل عدد ساعات معتمدة في الفصل الإلزامي (الأول والثاني). تُحدَّد غالباً حسب تصنيف الكلية (نظرية أو تطبيقية).' },
  { key: 'maxCreditsPerSemester', group: 'load', termType: 'MANDATORY', type: 'int', termAware: true, terms: ['FIRST', 'SECOND'], min: 0, max: 60, unit: 'ساعة', label: 'الحد الأعلى للساعات في الفصل الإلزامي', description: 'أكبر عدد ساعات معتمدة في الفصل الإلزامي. للكليات النظرية والتطبيقية قيم مختلفة تُحدَّد بتصنيف الكلية، وتُخصَّص كلية بعينها إن لزم (مثل الكليات الطبية).' },
  { key: 'maxCreditsSummer', group: 'load', termType: 'OPTIONAL', type: 'int', min: 0, max: 60, unit: 'ساعة', label: 'الحد الأعلى للساعات في الفصل الاختياري (الصيفي)', description: 'أكبر عدد ساعات معتمدة في الفصل الاختياري (الصيفي).' },
  { key: 'maxCreditsSummerGraduating', group: 'load', termType: 'OPTIONAL', type: 'int', min: 0, max: 60, unit: 'ساعة', label: 'الحد الأعلى للساعات في الفصل الاختياري (الصيفي) عند ضرورة التخرج', description: 'أكبر عدد ساعات في الفصل الاختياري (الصيفي) للطالب الذي يحتاجه ليتخرج. لا يوجد حد أدنى في هذه الحالة.' },
  { key: 'maxCreditsProbation', group: 'load', termType: 'MANDATORY', type: 'int', min: 0, max: 60, unit: 'ساعة', label: 'الحد الأعلى للساعات للطالب المنذَر', description: 'أكبر عدد ساعات يسمح بتسجيلها للطالب تحت الإنذار الأكاديمي في الفصل الإلزامي.' },
  { key: 'maxCreditsGraduating', group: 'load', termType: 'MANDATORY', type: 'int', min: 0, max: 60, unit: 'ساعة', label: 'الحد الأعلى للساعات للمتوقع تخرجه', description: 'استثناء العبء الأعلى للطالب في فصل تخرجه الإلزامي (يختلف للكليات الطبية فيُحدَّد على مستوى الكلية).' },
  { key: 'honorsExtraCredits', group: 'load', termType: 'MANDATORY', type: 'int', min: 0, max: 12, unit: 'ساعة', label: 'الساعات الإضافية المسموحة للطالب المتفوق', description: 'عدد الساعات التي تُضاف إلى الحد الأعلى للطالب المتفوق إذا تحققت شروطه.' },
  { key: 'honorsMinAverage', group: 'load', termType: 'MANDATORY', type: 'decimal', min: 0, max: 100, unit: '%', label: 'الحد الأدنى لمعدل الطالب المتفوق', description: 'أقل معدل (من 100) يستفيد به الطالب من الساعات الإضافية. يرتبط بنسبة النجاح: مثلاً 75 عندما النجاح 60، و70 عندما النجاح 50.' },

  { key: 'attendanceHoursPerWeek', group: 'attendance', type: 'int', min: 1, max: 100, unit: 'ساعة', label: 'عدد ساعات الدوام الأسبوعية', description: 'عدد ساعات الدوام المطلوبة أسبوعياً.' },
  { key: 'minAttendancePercent', group: 'attendance', type: 'decimal', min: 0, max: 100, unit: '%', label: 'نسبة الحضور المطلوبة', description: 'أقل نسبة حضور لتقديم الامتحان النهائي.' },
  { key: 'deprivationAbsencePercent', group: 'attendance', type: 'decimal', min: 0, max: 100, unit: '%', label: 'نسبة الغياب التي توجب الحرمان', description: 'إذا تجاوز غياب الطالب في المقرر هذه النسبة يُحرم من المقرر.' },
  { key: 'excusedAbsenceMaxPercent', group: 'attendance', type: 'decimal', min: 0, max: 100, unit: '%', label: 'أقصى غياب بعذر مقبول', description: 'أعلى نسبة غياب تُقبل لها الأعذار الرسمية.' },

  { key: 'addDropDays', group: 'registration', type: 'int', termAware: true, min: 0, max: 120, unit: 'يوم', label: 'مدة الحذف والإضافة', description: 'عدد الأيام من بدء كل فصل دراسي التي يسمح فيها بالحذف والإضافة والاستبدال (أسبوعان = 14 يوماً حسب المادة 16 من القرار).' },
  { key: 'withdrawalLastWeek', group: 'registration', type: 'int', termAware: true, min: 0, max: 30, unit: 'أسبوع', label: 'آخر أسبوع للانسحاب من مقرر', description: 'نهاية الأسبوع الذي يسمح حتى آخره بالانسحاب من مقرر، وتختلف حسب الفصل: الأسبوع 13 في الفصلين الأول والثاني، والأسبوع 6 في الفصل الصيفي (المادة 17).' },
  { key: 'maxWithdrawalCourses', group: 'registration', type: 'int', min: 0, max: 100, unit: 'مقرر', label: 'أقصى عدد انسحابات طوال الدراسة', description: 'أكبر عدد مقررات ينسحب منها الطالب خلال دراسته.' },
  { key: 'allowFullSemesterWithdrawal', group: 'registration', type: 'boolean', label: 'السماح بالانسحاب من الفصل كاملاً', description: 'عند التفعيل يستطيع الطالب تقديم طلب انسحاب من الفصل كله.' },

  { key: 'retakeBestGradeCounts', group: 'retake', type: 'boolean', label: 'احتساب أفضل علامة عند الإعادة', description: 'عند التفعيل تُحتسب أفضل علامة في المعدل، وعند الإيقاف تُحتسب الأحدث.' },
  { key: 'registrationReminderFirst', group: 'registration', type: 'int', whenUnset: 7, min: 0, max: 60, unit: 'يوم', label: 'التذكير الأول قبل نهاية التسجيل', description: 'عدد الأيام قبل نهاية التسجيل التي يُذكَّر فيها الطالب الذي لم يُثبَّت تسجيله ومشرفه. الصفر يوقف هذا التذكير.' },
  { key: 'registrationReminderSecond', group: 'registration', type: 'int', whenUnset: 3, min: 0, max: 60, unit: 'يوم', label: 'التذكير الثاني قبل نهاية التسجيل', description: 'عدد الأيام قبل نهاية التسجيل للتذكير الثاني. الصفر يوقف هذا التذكير.' },
  { key: 'registrationReminderLast', group: 'registration', type: 'int', whenUnset: 1, min: 0, max: 60, unit: 'يوم', label: 'التذكير الأخير قبل نهاية التسجيل', description: 'عدد الأيام قبل نهاية التسجيل للتذكير الأخير. الصفر يوقف هذا التذكير.' },

  { key: 'allowRetakeOfPassed', group: 'retake', type: 'boolean', label: 'السماح بإعادة مقرر ناجح', description: 'عند التفعيل يعيد الطالب مقرراً نجح فيه لتحسين المعدل.' },

  { key: 'automaticPromotion', group: 'promotion', type: 'boolean', whenUnset: true, label: 'الترفيع التلقائي', description: 'يُرفَّع الطالب المستمر وحده إلى السنة التي حقق ساعاتها بعد صدور علامات مقرراته، ويصله إشعار. عند إيقافه يرفّع الموظف الطلاب من صفحة «ترفيع الطلاب».' },
  { key: 'promotionHoursYear2', group: 'promotion', type: 'int', whenUnset: 24, whenUnsetYears: 4, min: 1, max: 400, unit: 'ساعة', label: 'ساعات الترفيع إلى السنة الثانية', description: 'مجموع ساعات المقررات التي نجح فيها الطالب منذ بداية دراسته حتى ينتقل إلى السنة الثانية.' },
  { key: 'promotionHoursYear3', group: 'promotion', type: 'int', whenUnset: 56, whenUnsetYears: 4, min: 1, max: 400, unit: 'ساعة', label: 'ساعات الترفيع إلى السنة الثالثة', description: 'مجموع ساعات المقررات التي نجح فيها الطالب منذ بداية دراسته حتى ينتقل إلى السنة الثالثة.' },
  { key: 'promotionHoursYear4', group: 'promotion', type: 'int', whenUnset: 88, whenUnsetYears: 4, min: 1, max: 400, unit: 'ساعة', label: 'ساعات الترفيع إلى السنة الرابعة', description: 'مجموع ساعات المقررات التي نجح فيها الطالب منذ بداية دراسته حتى ينتقل إلى السنة الرابعة.' },
  { key: 'promotionHoursYear5', group: 'promotion', type: 'int', min: 1, max: 400, unit: 'ساعة', label: 'ساعات الترفيع إلى السنة الخامسة', description: 'مجموع ساعات المقررات التي نجح فيها الطالب منذ بداية دراسته حتى ينتقل إلى السنة الخامسة.' },
  { key: 'promotionHoursYear6', group: 'promotion', type: 'int', min: 1, max: 400, unit: 'ساعة', label: 'ساعات الترفيع إلى السنة السادسة', description: 'مجموع ساعات المقررات التي نجح فيها الطالب منذ بداية دراسته حتى ينتقل إلى السنة السادسة.' },

  { key: 'maxSuspensionSemestersEach', group: 'suspension', type: 'int', min: 0, max: 20, unit: 'فصل', label: 'أقصى مدة للإيقاف الواحد', description: 'أكبر عدد فصول في طلب إيقاف قيد واحد. يُحتسب بالفصول الإلزامية فقط (الأول والثاني) سواء كانت متصلة أو متقطعة، ويُستثنى الفصل الاختياري (الصيفي) تلقائياً.' },
  { key: 'maxSuspensionSemestersTotal', group: 'suspension', type: 'int', min: 0, max: 40, unit: 'فصل', label: 'أقصى مجموع فصول الإيقاف', description: 'أكبر مجموع فصول إيقاف طوال الدراسة. يُحتسب بالفصول الإلزامية فقط (الأول والثاني)، ويُستثنى الفصل الاختياري (الصيفي) تلقائياً.' },
  { key: 'dropoutAfterSemesters', group: 'suspension', type: 'int', min: 0, max: 20, unit: 'فصل', label: 'الانقطاع بعد عدد فصول غياب', description: 'يُعدّ الطالب منقطعاً إذا غاب هذا العدد من الفصول الإلزامية (الأول والثاني) دون إيقاف قيد معتمد. لا يُشترط أن تكون الفصول متتالية، ويُستثنى الفصل الاختياري (الصيفي).' },
  { key: 'reinstatementMaxSemesters', group: 'suspension', type: 'int', min: 0, max: 40, unit: 'فصل', label: 'مدة السماح بالعودة بعد الانقطاع', description: 'آخر مدة (بالفصول الإلزامية: الأول والثاني) يمكن فيها طلب ترقين القيد أو العودة بعد الانقطاع، ويُستثنى الفصل الاختياري (الصيفي).' },

  { key: 'minGraduationCreditHours', group: 'graduation', type: 'int', min: 0, max: 400, unit: 'ساعة', label: 'الحد الأدنى للساعات المعتمدة اللازمة للتخرج', description: 'أقل مجموع ساعات معتمدة لإنهاء البرنامج. يُحدَّد حسب الكلية أو البرنامج.' },
  { key: 'maxGraduationCreditHours', group: 'graduation', type: 'int', min: 0, max: 400, unit: 'ساعة', label: 'الحد الأعلى للساعات المعتمدة اللازمة للتخرج', description: 'أكبر مجموع ساعات معتمدة يُقبل لإنهاء البرنامج. يُحدَّد حسب الكلية أو البرنامج.' },
  { key: 'minGraduationGpa', group: 'graduation', type: 'decimal', min: 0, max: 5, label: 'الحد الأدنى للمعدل للتخرج', description: 'أقل معدل تراكمي للتخرج.' },
  { key: 'minStudyYears', group: 'graduation', type: 'decimal', min: 0, max: 20, unit: 'سنة', label: 'الحد الأدنى لمدة الدراسة', description: 'أقل مدة مسموحة لإنهاء البرنامج.' },
  { key: 'maxStudyYears', group: 'graduation', type: 'decimal', min: 0, max: 30, unit: 'سنة', label: 'الحد الأعلى لمدة الدراسة', description: 'أقصى مدة لإنهاء البرنامج، وتُحتسب مع أو دون فصول الإيقاف حسب سياسة الجامعة.' },
  { key: 'suspensionCountsInMaxYears', group: 'graduation', type: 'boolean', label: 'احتساب فصول الإيقاف ضمن الحد الأعلى', description: 'عند التفعيل تُحتسب فصول إيقاف القيد من مدة الدراسة القصوى.' },

  { key: 'maxUniversityRequirementsPercent', group: 'planDistribution', type: 'decimal', min: 0, max: 100, unit: '%', label: 'الحد الأعلى لنسبة متطلبات الجامعة', description: 'أكبر نسبة من مجموع ساعات الخطة يجوز أن تشغلها متطلبات الجامعة. يُحدَّد حسب الكلية أو البرنامج.' },
  { key: 'minCollegeRequirementsPercent', group: 'planDistribution', type: 'decimal', min: 0, max: 100, unit: '%', label: 'الحد الأدنى لنسبة متطلبات الكلية', description: 'أقل نسبة من مجموع ساعات الخطة لمتطلبات الكلية.' },
  { key: 'maxCollegeRequirementsPercent', group: 'planDistribution', type: 'decimal', min: 0, max: 100, unit: '%', label: 'الحد الأعلى لنسبة متطلبات الكلية', description: 'أكبر نسبة من مجموع ساعات الخطة لمتطلبات الكلية.' },

  { key: 'semesterWeeks', group: 'calendar', type: 'int', min: 1, max: 30, unit: 'أسبوع', label: 'عدد أسابيع الفصل الدراسي', description: 'عدد أسابيع التدريس في الفصل العادي.' },
  { key: 'summerSemesterWeeks', group: 'calendar', type: 'int', min: 1, max: 30, unit: 'أسبوع', label: 'عدد أسابيع الفصل الصيفي', description: 'عدد أسابيع التدريس في الفصل الصيفي.' },
  { key: 'finalExamWeeks', group: 'calendar', type: 'int', min: 0, max: 10, unit: 'أسبوع', label: 'مدة الامتحانات النهائية', description: 'عدد أسابيع الامتحانات النهائية في آخر الفصل.' },
];

export type AcademicSettingValueType = number | boolean;

export function defOf(key: string) {
  return ACADEMIC_SETTING_DEFS.find((d) => d.key === key);
}

// يعيد رسالة خطأ بالعربية إن كانت القيمة غير صالحة للإعداد، وإلا null.
export function validateAcademicValue(def: AcademicSettingDef, value: unknown): string | null {
  if (def.type === 'boolean') return typeof value === 'boolean' ? null : tr('academic:labelTheValueMustBeYesOr', { label: trTerm(def.label) });
  if (typeof value !== 'number' || !Number.isFinite(value)) return tr('academic:labelEnterANumber', { label: trTerm(def.label) });
  if (def.type === 'int' && !Number.isInteger(value)) return tr('academic:labelEnterAWholeNumber', { label: trTerm(def.label) });
  const min = def.min ?? 0, max = def.max ?? 1000;
  if (value < min || value > max) return tr('academic:labelTheValueMustBeBetweenMin', { label: trTerm(def.label), min, max });
  return null;
}

// تعارضات منطقية بين قيم الإعدادات (بعد احتساب النسخة الجديدة مع القيم السارية في النطاق نفسه).
export function crossCheck(values: Record<string, AcademicSettingValueType | null>): string | null {
  const n = (k: string) => (typeof values[k] === 'number' ? (values[k] as number) : null);
  const pairs: Array<[string, string, string]> = [
    ['minCreditsPerSemester', 'maxCreditsPerSemester', 'الحد الأدنى للساعات يجب ألا يتجاوز الحد الأعلى.'],
    ['maxCreditsSummer', 'maxCreditsSummerGraduating', 'الحد الأعلى للصيفي يجب ألا يتجاوز حد الصيفي عند ضرورة التخرج.'],
    ['minCollegeRequirementsPercent', 'maxCollegeRequirementsPercent', 'الحد الأدنى لنسبة متطلبات الكلية يجب ألا يتجاوز الحد الأعلى.'],
    ['minGraduationCreditHours', 'maxGraduationCreditHours', 'الحد الأدنى لساعات التخرج يجب ألا يتجاوز الحد الأعلى.'],
    ['promotionHoursYear2', 'promotionHoursYear3', 'ساعات الترفيع إلى كل سنة يجب ألا تتجاوز ساعات السنة التي بعدها.'],
    ['promotionHoursYear3', 'promotionHoursYear4', 'ساعات الترفيع إلى كل سنة يجب ألا تتجاوز ساعات السنة التي بعدها.'],
    ['promotionHoursYear4', 'promotionHoursYear5', 'ساعات الترفيع إلى كل سنة يجب ألا تتجاوز ساعات السنة التي بعدها.'],
    ['promotionHoursYear5', 'promotionHoursYear6', 'ساعات الترفيع إلى كل سنة يجب ألا تتجاوز ساعات السنة التي بعدها.'],
    ['probationGpa', 'minGpaGood', 'معدل الإنذار يجب ألا يتجاوز الحد الأدنى للمعدل التراكمي.'],
    ['excusedAbsenceMaxPercent', 'deprivationAbsencePercent', 'الغياب بعذر المقبول يجب ألا يتجاوز نسبة الحرمان.'],
    ['minStudyYears', 'maxStudyYears', 'الحد الأدنى لمدة الدراسة يجب ألا يتجاوز الحد الأعلى.'],
    ['maxSuspensionSemestersEach', 'maxSuspensionSemestersTotal', 'مدة الإيقاف الواحد يجب ألا تتجاوز المجموع المسموح.'],
  ];
  for (const [low, high, message] of pairs) {
    const a = n(low), b = n(high);
    if (a !== null && b !== null && a > b) return message;
  }
  return null;
}
