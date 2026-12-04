// فهرس الإعدادات الأكاديمية. القيم نفسها لا تُكتب هنا: تبقى «غير محددة» حتى تعتمدها الجامعة وتُدخلها لوحة الإدارة بنسخة مؤرخة.
// الأرقام min/max حدود إدخال فقط لمنع الخطأ، وليست قيماً أكاديمية.

export type AcademicSettingType = 'int' | 'decimal' | 'boolean';
export type AcademicSettingGroupId = 'grades' | 'load' | 'attendance' | 'registration' | 'retake' | 'suspension' | 'graduation' | 'calendar';

export interface AcademicSettingDef {
  key: string;
  group: AcademicSettingGroupId;
  type: AcademicSettingType;
  label: string;
  description: string;
  unit?: string;
  // تختلف قيمته بين الفصل الأول والثاني والصيفي (يظهر حقل «الفصل» عند اقتراحه).
  termAware?: boolean;
  min?: number;
  max?: number;
}

export const ACADEMIC_GROUPS: Array<{ id: AcademicSettingGroupId; label: string; description: string }> = [
  { id: 'grades', label: 'النجاح والتقديرات', description: 'الحد الأدنى للنجاح وحدود المعدل. سلّم العلامات والتقديرات يُدار من صفحة «سلّم الدرجات».' },
  { id: 'load', label: 'العبء الدراسي', description: 'الحد الأدنى والأعلى للساعات المسجلة في الفصل وحالات الاستثناء.' },
  { id: 'attendance', label: 'الحضور والغياب', description: 'ساعات الدوام الأسبوعية ونسب الحضور والغياب المسموح بها.' },
  { id: 'registration', label: 'التسجيل والحذف والانسحاب', description: 'فترات الحذف والإضافة والانسحاب وحدودها.' },
  { id: 'retake', label: 'إعادة المقررات', description: 'شروط إعادة المقرر وأثرها على المعدل.' },
  { id: 'suspension', label: 'إيقاف القيد والانقطاع', description: 'حدود الإيقاف ومتى يُعدّ الطالب منقطعاً.' },
  { id: 'graduation', label: 'التخرج ومدة الدراسة', description: 'الساعات اللازمة للتخرج والحدود الدنيا والعليا لمدة الدراسة.' },
  { id: 'calendar', label: 'التقويم الأكاديمي', description: 'أسس بناء الفصل. مواعيد كل فصل نفسها تُدار من «الفصول والفترات».' },
];

export const ACADEMIC_SETTING_DEFS: AcademicSettingDef[] = [
  { key: 'passPercent', group: 'grades', type: 'decimal', min: 0, max: 100, unit: '%', label: 'نسبة النجاح في المقرر', description: 'الحد الأدنى للعلامة (من 100) ليُعدّ الطالب ناجحاً في المقرر.' },
  { key: 'minGpaGood', group: 'grades', type: 'decimal', min: 0, max: 5, label: 'الحد الأدنى للمعدل التراكمي', description: 'أقل معدل تراكمي مقبول لاستمرار الطالب دون إنذار.' },
  { key: 'probationGpa', group: 'grades', type: 'decimal', min: 0, max: 5, label: 'معدل الإنذار الأكاديمي', description: 'إذا نزل المعدل التراكمي عن هذا الرقم يُنذر الطالب أكاديمياً.' },
  { key: 'maxProbationSemesters', group: 'grades', type: 'int', min: 0, max: 20, unit: 'فصل', label: 'أقصى فصول إنذار متتالية', description: 'عدد الفصول المتتالية المسموحة بالإنذار قبل اتخاذ إجراء أكاديمي.' },

  { key: 'minCreditsPerSemester', group: 'load', type: 'int', termAware: true, min: 0, max: 60, unit: 'ساعة', label: 'الحد الأدنى للساعات في الفصل', description: 'أقل عدد ساعات معتمدة يسجلها الطالب في الفصل العادي.' },
  { key: 'maxCreditsPerSemester', group: 'load', type: 'int', termAware: true, min: 0, max: 60, unit: 'ساعة', label: 'الحد الأعلى للساعات في الفصل', description: 'أكبر عدد ساعات معتمدة يسجلها الطالب في الفصل العادي.' },
  { key: 'maxCreditsSummer', group: 'load', type: 'int', min: 0, max: 60, unit: 'ساعة', label: 'الحد الأعلى للساعات في الفصل الصيفي', description: 'أكبر عدد ساعات معتمدة في الفصل الصيفي.' },
  { key: 'maxCreditsProbation', group: 'load', type: 'int', termAware: true, min: 0, max: 60, unit: 'ساعة', label: 'الحد الأعلى للساعات للطالب المنذَر', description: 'أكبر عدد ساعات يسمح بتسجيلها للطالب تحت الإنذار الأكاديمي.' },
  { key: 'maxCreditsGraduating', group: 'load', type: 'int', termAware: true, min: 0, max: 60, unit: 'ساعة', label: 'الحد الأعلى للساعات للمتوقع تخرجه', description: 'استثناء العبء الأعلى للطالب في فصل تخرجه.' },

  { key: 'attendanceHoursPerWeek', group: 'attendance', type: 'int', min: 1, max: 100, unit: 'ساعة', label: 'عدد ساعات الدوام الأسبوعية', description: 'عدد ساعات الدوام المطلوبة أسبوعياً.' },
  { key: 'minAttendancePercent', group: 'attendance', type: 'decimal', min: 0, max: 100, unit: '%', label: 'نسبة الحضور المطلوبة', description: 'أقل نسبة حضور لتقديم الامتحان النهائي.' },
  { key: 'deprivationAbsencePercent', group: 'attendance', type: 'decimal', min: 0, max: 100, unit: '%', label: 'نسبة الغياب التي توجب الحرمان', description: 'إذا تجاوز غياب الطالب في المقرر هذه النسبة يُحرم من المقرر.' },
  { key: 'excusedAbsenceMaxPercent', group: 'attendance', type: 'decimal', min: 0, max: 100, unit: '%', label: 'أقصى غياب بعذر مقبول', description: 'أعلى نسبة غياب تُقبل لها الأعذار الرسمية.' },

  { key: 'addDropDays', group: 'registration', type: 'int', min: 0, max: 120, unit: 'يوم', label: 'مدة الحذف والإضافة', description: 'عدد الأيام من بدء الفصل التي يسمح فيها بالحذف والإضافة.' },
  { key: 'withdrawalLastWeek', group: 'registration', type: 'int', min: 0, max: 30, unit: 'أسبوع', label: 'آخر أسبوع للانسحاب من مقرر', description: 'رقم آخر أسبوع في الفصل يسمح فيه بالانسحاب من مقرر.' },
  { key: 'maxWithdrawalCourses', group: 'registration', type: 'int', min: 0, max: 100, unit: 'مقرر', label: 'أقصى عدد انسحابات طوال الدراسة', description: 'أكبر عدد مقررات ينسحب منها الطالب خلال دراسته.' },
  { key: 'allowFullSemesterWithdrawal', group: 'registration', type: 'boolean', label: 'السماح بالانسحاب من الفصل كاملاً', description: 'عند التفعيل يستطيع الطالب تقديم طلب انسحاب من الفصل كله.' },

  { key: 'maxRetakesPerCourse', group: 'retake', type: 'int', min: 0, max: 10, unit: 'مرة', label: 'أقصى عدد مرات إعادة المقرر', description: 'أكبر عدد مرات يعيد فيها الطالب المقرر نفسه.' },
  { key: 'retakeGradeCapPercent', group: 'retake', type: 'decimal', min: 0, max: 100, unit: '%', label: 'سقف علامة المقرر المعاد', description: 'أعلى علامة تُحتسب للمقرر المعاد.' },
  { key: 'retakeBestGradeCounts', group: 'retake', type: 'boolean', label: 'احتساب أفضل علامة عند الإعادة', description: 'عند التفعيل تُحتسب أفضل علامة في المعدل، وعند الإيقاف تُحتسب الأحدث.' },
  { key: 'allowRetakeOfPassed', group: 'retake', type: 'boolean', label: 'السماح بإعادة مقرر ناجح', description: 'عند التفعيل يعيد الطالب مقرراً نجح فيه لتحسين المعدل.' },

  { key: 'maxSuspensionSemestersEach', group: 'suspension', type: 'int', min: 0, max: 20, unit: 'فصل', label: 'أقصى مدة للإيقاف الواحد', description: 'أكبر عدد فصول في طلب إيقاف قيد واحد.' },
  { key: 'maxSuspensionSemestersTotal', group: 'suspension', type: 'int', min: 0, max: 40, unit: 'فصل', label: 'أقصى مجموع فصول الإيقاف', description: 'أكبر مجموع فصول إيقاف طوال الدراسة.' },
  { key: 'dropoutAfterSemesters', group: 'suspension', type: 'int', min: 0, max: 20, unit: 'فصل', label: 'الانقطاع بعد عدد فصول غياب', description: 'يُعدّ الطالب منقطعاً إذا غاب هذا العدد من الفصول دون إيقاف قيد معتمد.' },
  { key: 'reinstatementMaxSemesters', group: 'suspension', type: 'int', min: 0, max: 40, unit: 'فصل', label: 'مدة السماح بالعودة بعد الانقطاع', description: 'آخر مدة يمكن فيها طلب ترقين القيد أو العودة بعد الانقطاع.' },

  { key: 'requiredCreditHours', group: 'graduation', type: 'int', min: 0, max: 400, unit: 'ساعة', label: 'عدد الساعات اللازمة للتخرج', description: 'مجموع الساعات المعتمدة المطلوبة لإنهاء البرنامج. قد تختلف حسب البرنامج.' },
  { key: 'minGraduationGpa', group: 'graduation', type: 'decimal', min: 0, max: 5, label: 'الحد الأدنى للمعدل للتخرج', description: 'أقل معدل تراكمي للتخرج.' },
  { key: 'minStudyYears', group: 'graduation', type: 'decimal', min: 0, max: 20, unit: 'سنة', label: 'الحد الأدنى لمدة الدراسة', description: 'أقل مدة مسموحة لإنهاء البرنامج.' },
  { key: 'maxStudyYears', group: 'graduation', type: 'decimal', min: 0, max: 30, unit: 'سنة', label: 'الحد الأعلى لمدة الدراسة', description: 'أقصى مدة لإنهاء البرنامج، وتُحتسب مع أو دون فصول الإيقاف حسب سياسة الجامعة.' },
  { key: 'suspensionCountsInMaxYears', group: 'graduation', type: 'boolean', label: 'احتساب فصول الإيقاف ضمن الحد الأعلى', description: 'عند التفعيل تُحتسب فصول إيقاف القيد من مدة الدراسة القصوى.' },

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
  if (def.type === 'boolean') return typeof value === 'boolean' ? null : `${def.label}: القيمة يجب أن تكون نعم أو لا.`;
  if (typeof value !== 'number' || !Number.isFinite(value)) return `${def.label}: أدخل رقماً.`;
  if (def.type === 'int' && !Number.isInteger(value)) return `${def.label}: أدخل رقماً صحيحاً.`;
  const min = def.min ?? 0, max = def.max ?? 1000;
  if (value < min || value > max) return `${def.label}: القيمة يجب أن تكون بين ${min} و${max}.`;
  return null;
}

// تعارضات منطقية بين قيم الإعدادات (بعد احتساب النسخة الجديدة مع القيم السارية في النطاق نفسه).
export function crossCheck(values: Record<string, AcademicSettingValueType | null>): string | null {
  const n = (k: string) => (typeof values[k] === 'number' ? (values[k] as number) : null);
  const pairs: Array<[string, string, string]> = [
    ['minCreditsPerSemester', 'maxCreditsPerSemester', 'الحد الأدنى للساعات يجب ألا يتجاوز الحد الأعلى.'],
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
