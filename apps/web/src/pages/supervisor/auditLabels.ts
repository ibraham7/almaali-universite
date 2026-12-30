import { joinList } from '../../i18n';
import { ACCESS_ACTION_LABELS } from '../../api/access';
import { CALENDAR_ACTIONS } from '../../api/calendar';
import { humanizeCode, type CodeNames } from '../../api/codeNames';
// تعريب سجل العمليات لقارئ غير تقني: اسم العملية، العنصر المتأثر، ووصف مختصر من التفاصيل.
const EXACT: Record<string, string> = {
  ...Object.fromEntries(Object.entries(ACCESS_ACTION_LABELS).map(([k, v]) => [k, v.label])),
  ...CALENDAR_ACTIONS,
  CREATE_REGISTRATION: 'إنشاء تسجيل', ADD_COURSE: 'إضافة مقرر', DROP_COURSE: 'إسقاط مقرر', CONFIRM_REGISTRATION: 'تأكيد التسجيل', REOPEN_REGISTRATION: 'إعادة فتح التسجيل',
  ADVISOR_ADD_REGISTRATION_COURSE: 'إضافة مقرر من المرشد', ADVISOR_REMOVE_REGISTRATION_COURSE: 'إسقاط مقرر من المرشد', ADVISOR_CANCEL_REGISTRATION: 'إلغاء التسجيل من المرشد',
  ADVISOR_APPROVE_REGISTRATION: 'موافقة المرشد', ADVISOR_REJECT_REGISTRATION: 'رفض المرشد',
  STUDENT_CREATED: 'إضافة طالب', STUDENT_UPDATED: 'تعديل بيانات طالب', STUDENT_STATUS_CHANGED: 'تغيير حالة طالب', STUDENT_COLLEGE_TRANSFER: 'نقل طالب بين الكليات',
  STUDENT_SIGNUP: 'إنشاء حساب طالب', STUDENT_SIGNUP_RESET: 'إعادة تهيئة تسجيل طالب', STUDENT_DEFERRAL_ENDED: 'انتهاء تأجيل طالب وعودته', STUDENT_ADVISOR_AUTO_ASSIGNED: 'تعيين مرشد تلقائيًا لطالب',
  STUDENTS_IMPORTED: 'استيراد طلاب', STUDENTS_REGISTRATION_APPROVED: 'اعتماد تسجيل طلاب', STUDENTS_REGISTRATION_APPROVED_AUTO: 'اعتماد تسجيل طلاب تلقائيًا',
  COURSES_IMPORTED: 'استيراد مقررات', COURSE_RESULTS_IMPORTED: 'استيراد نتائج مقررات', SECTIONS_BULK_CREATED: 'إنشاء شعب دراسية دفعة واحدة',
  STAFF_USER_CREATED: 'إنشاء حساب موظف', USER_ROLE_UPDATED: 'تغيير صلاحية مستخدم', USER_STATUS_UPDATED: 'تغيير حالة حساب مستخدم', USER_NAME_UPDATED: 'تعديل اسم صاحب حساب', USER_DELETED: 'حذف حساب مستخدم',
  REGISTRATION_PERIOD_UPDATED: 'تعديل فترة التسجيل', UNIVERSITY_SETTINGS_UPDATED: 'تعديل إعدادات الجامعة', STUDY_PLAN_VERSION_CREATED: 'إنشاء نسخة جديدة من خطة دراسية',
  ADVISOR_COLLEGE_ASSIGNMENTS_UPDATED: 'تعديل كليات المرشد', ADVISOR_PROGRAM_ASSIGNMENTS_UPDATED: 'تعديل برامج المرشد',
  AFFAIRS_REQUEST_CREATED: 'تقديم طلب خدمة طلابية', AFFAIRS_REQUEST_ASSIGNED: 'إسناد طلب لموظف', AFFAIRS_REQUEST_REASSIGNED: 'تحويل طلب لموظف آخر', AFFAIRS_REQUEST_STATUS_CHANGED: 'تغيير حالة طلب',
  AFFAIRS_REQUEST_COMMENTED: 'إضافة ملاحظة على طلب', AFFAIRS_REQUEST_DELAY_NOTED: 'تسجيل تأخر طلب', AFFAIRS_ATTACHMENT_ADDED: 'إرفاق ملف بطلب', AFFAIRS_ATTACHMENT_ARCHIVED: 'أرشفة مرفق طلب',
  AFFAIRS_DOCUMENT_ISSUED: 'إصدار وثيقة', AFFAIRS_DOCUMENT_REVOKED: 'إلغاء وثيقة', AFFAIRS_TEMPLATE_UPLOADED: 'رفع قالب وثيقة', AFFAIRS_TEMPLATE_LINKED: 'ربط خانات قالب وثيقة', AFFAIRS_TEMPLATE_ACTIVATED: 'اعتماد قالب وثيقة', AFFAIRS_TEMPLATE_STOPPED: 'إيقاف قالب وثيقة', AFFAIRS_DOCUMENT_TYPE_CREATED: 'إنشاء نوع وثيقة', AFFAIRS_DOCUMENT_TYPE_UPDATED: 'تعديل نوع وثيقة',
  AFFAIRS_REFERRAL_CREATED: 'إحالة معاملة', AFFAIRS_REFERRAL_ANSWERED: 'رد على إحالة', AFFAIRS_REFERRAL_ANSWERED_BY_ADVISOR: 'رد المرشد على إحالة', AFFAIRS_REFERRAL_CANCELLED: 'إلغاء إحالة',
  AFFAIRS_SERVICE_CREATED: 'إنشاء خدمة طلابية', AFFAIRS_SERVICE_UPDATED: 'تعديل خدمة طلابية', AFFAIRS_SETTINGS_UPDATED: 'تعديل إعدادات شؤون الطلاب',
  AFFAIRS_STAFF_CREATED: 'إضافة موظف لشؤون الطلاب', AFFAIRS_STAFF_UPDATED: 'تعديل بيانات موظف شؤون',
  ACADEMIC_SETTING_PROPOSED: 'اقتراح تعديل إعداد أكاديمي', ACADEMIC_SETTING_APPROVED: 'اعتماد تعديل إعداد أكاديمي', ACADEMIC_SETTING_REJECTED: 'رفض اقتراح إعداد أكاديمي', ACADEMIC_SETTING_REFERRED: 'إحالة قرار إعداد أكاديمي للجهة المختصة', ACADEMIC_APPROVAL_RULE_SET: 'تعديل جهة اعتماد فئة إعدادات',
  // مكتب ضمان الجودة
  QA_UNIT_CREATED: 'إضافة وحدة للتقييم', QA_UNIT_UPDATED: 'تعديل وحدة أو مسؤوليها', QA_STANDARD_CREATED: 'إضافة إلى معايير الجودة', QA_STANDARD_UPDATED: 'تعديل معايير الجودة',
  QA_STANDARD_ENABLED: 'تفعيل بند من المعايير', QA_STANDARD_DISABLED: 'إيقاف بند من المعايير', QA_STANDARD_DELETED: 'حذف بند من المعايير', QA_GOAL_CREATED: 'إضافة هدف',
  QA_GOAL_UPDATED: 'تعديل هدف', QA_GOAL_DELETED: 'حذف هدف', QA_KPI_CREATED: 'إضافة مؤشر أداء', QA_KPI_UPDATED: 'تعديل مؤشر أداء',
  QA_KPI_READING: 'تسجيل قياس مؤشر', QA_KPI_DELETED: 'حذف مؤشر أداء', QA_CYCLE_CREATED: 'إنشاء دورة تقييم', QA_CYCLE_UPDATED: 'تعديل دورة تقييم',
  QA_CYCLE_DELETED: 'حذف مسودة دورة تقييم', QA_CYCLE_LAUNCHED: 'إطلاق دورة تقييم', QA_CYCLE_CLOSED: 'إغلاق دورة تقييم', QA_ANSWERS_SAVED: 'حفظ استجابات التقييم',
  QA_SENT_TO_MANAGER: 'إرسال التقييم إلى مدير الوحدة', QA_MANAGER_RETURNED: 'إعادة التقييم من مدير الوحدة', QA_SUBMITTED: 'إرسال التقييم إلى مكتب الجودة', QA_RATED: 'تقدير متطلبات التقييم',
  QA_RETURNED: 'إعادة التقييم لاستكمال النواقص', QA_REVIEWED: 'إنهاء مراجعة التقييم', QA_REVIEW_REOPENED: 'إعادة التقييم إلى المراجعة', QA_APPROVED: 'اعتماد التقييم',
  QA_EXTENDED: 'تمديد موعد وحدة', QA_DOCUMENT_ADDED: 'رفع وثيقة جودة', QA_DOCUMENT_VERSION: 'إصدار جديد من وثيقة', QA_DOCUMENT_REVIEWED: 'مراجعة وثيقة',
  QA_DOCUMENT_APPROVED: 'اعتماد وثيقة', QA_DOCUMENT_REJECTED: 'رفض وثيقة', QA_DOCUMENT_DELETED: 'حذف وثيقة جودة', QA_FINDING_CREATED: 'تسجيل ملاحظة جودة',
  QA_FINDING_UPDATED: 'تعديل ملاحظة جودة', QA_FINDING_CLOSED: 'إغلاق ملاحظة جودة', QA_ACTION_CREATED: 'إضافة إجراء تحسين', QA_ACTION_UPDATED: 'تعديل إجراء تحسين',
  QA_ACTION_PROGRESS: 'تحديث إنجاز إجراء تحسين', QA_ACTION_DONE: 'إنجاز إجراء تحسين', QA_ACTION_VERIFIED: 'التحقق من فاعلية إجراء', QA_ACTION_DELETED: 'حذف إجراء تحسين',
  QA_COMPLAINT_SENT: 'تقديم شكوى أو مقترح', QA_COMPLAINT_CLASSIFIED: 'تصنيف شكوى', QA_COMPLAINT_NOTE: 'ملاحظة داخلية على شكوى', QA_COMPLAINT_MESSAGE: 'رسالة لصاحب شكوى',
  QA_COMPLAINT_REFERRED: 'إحالة شكوى إلى وحدة', QA_COMPLAINT_UNIT_REPLY: 'رد وحدة على شكوى', QA_COMPLAINT_ANSWERED: 'الرد على شكوى', QA_COMPLAINT_CLOSED: 'إغلاق شكوى',
  // الموارد البشرية
  HR_ABSENCE_MARKED: 'تسجيل غياب جماعي', HR_ACCOUNT_LINKED: 'ربط موظف بحساب دخول', HR_ACCOUNT_UNLINKED: 'فك ربط موظف عن حسابه', HR_ATTENDANCE_IMPORTED: 'استيراد الدوام',
  HR_ATTENDANCE_UPDATED: 'تعديل الدوام', HR_BALANCES_CARRIED: 'ترحيل أرصدة الإجازات', HR_BALANCE_UPDATED: 'تعديل رصيد إجازة', HR_CONTRACT_CREATED: 'إضافة عقد موظف',
  HR_CONTRACT_RENEWED: 'تجديد عقد موظف', HR_CONTRACT_UPDATED: 'تعديل عقد موظف', HR_DECISION_APPLIED: 'تطبيق قرار وظيفي', HR_DECISION_CANCELLED: 'إلغاء قرار وظيفي',
  HR_DECISION_CREATED: 'تسجيل قرار وظيفي', HR_EMPLOYEES_IMPORTED: 'إنشاء ملفات وظيفية', HR_EMPLOYEE_CREATED: 'إضافة ملف وظيفي', HR_EMPLOYEE_UPDATED: 'تعديل ملف وظيفي',
  HR_FILE_ADDED: 'إرفاق ملف وظيفي', HR_FILE_DELETED: 'حذف مرفق وظيفي', HR_HOLIDAY_CREATED: 'إضافة عطلة رسمية', HR_HOLIDAY_DELETED: 'حذف عطلة رسمية',
  HR_LEAVE_CANCELLED: 'إلغاء إجازة', HR_LEAVE_CREATED: 'تقديم طلب إجازة', HR_LEAVE_APPROVED: 'الموافقة على إجازة', HR_LEAVE_REJECTED: 'رفض إجازة', HR_LEAVE_RETURNED: 'إعادة طلب إجازة للاستكمال', HR_LEAVE_TYPE_CREATED: 'إضافة نوع إجازة', HR_LEAVE_TYPE_UPDATED: 'تعديل نوع إجازة',
  HR_LIST_CREATED: 'إضافة إلى قوائم الموارد البشرية', HR_LIST_DELETED: 'حذف من قوائم الموارد البشرية', HR_LIST_UPDATED: 'تعديل قوائم الموارد البشرية', HR_LOAD_CREATED: 'إضافة تكليف تدريسي',
  HR_LOAD_DELETED: 'حذف تكليف تدريسي', HR_LOAD_IMPORTED: 'نقل العبء من البرنامج الأسبوعي', HR_LOAD_UPDATED: 'تعديل العبء التدريسي', HR_PAY_ITEM_CREATED: 'إضافة بدل أو حسم',
  HR_PAY_ITEM_DELETED: 'حذف بدل أو حسم', HR_PAY_ITEM_ENDED: 'إيقاف بدل أو حسم', HR_PAY_RULES_UPDATED: 'تعديل قواعد احتساب الرواتب', HR_QUALIFICATION_CREATED: 'إضافة مؤهل',
  HR_QUALIFICATION_DELETED: 'حذف مؤهل', HR_QUALIFICATION_UPDATED: 'تعديل مؤهل', HR_RECORD_CREATED: 'إضافة خبرة أو نشاط', HR_RECORD_DELETED: 'حذف خبرة أو نشاط',
  HR_RECORD_UPDATED: 'تعديل خبرة أو نشاط', HR_SALARY_UPDATED: 'تعديل راتب', HR_SCHEDULE_CREATED: 'إضافة نظام دوام', HR_SCHEDULE_UPDATED: 'تعديل نظام دوام',
  HR_TEACHER_LINKED: 'ربط موظف بسجل مدرّس',
  LOGIN: 'تسجيل دخول', CENTRAL_EXPORT: 'تصدير تقرير مركزي', AUDIT_LOG_EXPORTED: 'تصدير سجل التدقيق', BACKUP_REQUESTED: 'طلب نسخة احتياطية', BACKUP_TEST_REQUESTED: 'طلب اختبار استعادة نسخة',
  EXAM_LETTER_TEMPLATE_UPLOADED: 'رفع قالب خطاب التكليف', EXAM_LETTERS_ISSUED: 'إصدار خطابات تكليف', EXAM_LETTERS_SEND: 'إرسال خطابات تكليف للعمادة', EXAM_LETTERS_SEND_PAPER: 'إرسال خطابات تكليف ورقياً', EXAM_LETTERS_RECEIVE: 'استلام خطابات تكليف', EXAM_LETTERS_CANCEL: 'إلغاء خطاب تكليف',
  EXAM_TRACKS_ADDED: 'إضافة مواد إلى سجل المتابعة الامتحانية', EXAM_TRACK_UPDATED: 'تحديث سجل المتابعة الامتحانية', EXAM_TRACK_REMOVED: 'حذف مادة من سجل المتابعة الامتحانية', EXAM_FILE_ADDED: 'رفع وثيقة امتحانية', EXAM_FILE_DOWNLOADED: 'تنزيل وثيقة امتحانية', EXAM_FILE_REMOVED: 'حذف وثيقة امتحانية',
  LIBRARY_ITEM_CREATED: 'إضافة مادة للمكتبة', LIBRARY_ITEM_UPDATED: 'تعديل مادة بالمكتبة', LIBRARY_ITEM_DELETED: 'حذف مادة من المكتبة', LIBRARY_COPIES_ADDED: 'إضافة نسخ لكتاب', LIBRARY_COPY_UPDATED: 'تعديل نسخة كتاب', LIBRARY_CATEGORY_SAVED: 'حفظ تصنيف بالمكتبة', LIBRARY_CATEGORY_DELETED: 'حذف تصنيف من المكتبة', LIBRARY_TERM_SAVED: 'تعديل قائمة بفهرس المكتبة',
  LIBRARY_LOANED: 'إعارة كتاب', LIBRARY_RETURNED: 'إرجاع كتاب', LIBRARY_LOST: 'تسجيل فقدان كتاب', LIBRARY_REQUEST_ACCEPTED: 'قبول طلب بالمكتبة', LIBRARY_REQUEST_REJECTED: 'رفض طلب بالمكتبة', LIBRARY_MEMBER_BLOCKED: 'إيقاف مستفيد عن الاستعارة', LIBRARY_MEMBER_UNBLOCKED: 'رفع إيقاف مستفيد', LIBRARY_FINE_PAID: 'تسديد غرامة مكتبة', LIBRARY_FINE_WAIVED: 'إعفاء من غرامة مكتبة',
  LIBRARY_STOCKTAKE_STARTED: 'بدء جرد المكتبة', LIBRARY_STOCKTAKE_CLOSED: 'إغلاق جرد المكتبة', LIBRARY_NOTICE_SAVED: 'حفظ إعلان للمكتبة', LIBRARY_NOTICE_DELETED: 'حذف إعلان للمكتبة', LIBRARY_POLICY_UPDATED: 'تعديل سياسة الإعارة',
  HELP_CATEGORY_CREATED: 'إضافة تصنيف أدلة', HELP_CATEGORY_UPDATED: 'تعديل تصنيف أدلة', HELP_CATEGORY_DELETED: 'حذف تصنيف أدلة', HELP_GUIDE_CREATED: 'إضافة دليل استخدام', HELP_GUIDE_UPDATED: 'تعديل دليل استخدام', HELP_GUIDE_DELETED: 'حذف دليل استخدام', HELP_GUIDE_PUBLISHED: 'نشر دليل استخدام',
  HELP_GUIDE_ARCHIVED: 'أرشفة دليل استخدام', HELP_GUIDE_RESTORED: 'إلغاء أرشفة دليل استخدام', HELP_VERSION_RESTORED: 'استعادة إصدار من دليل استخدام', HELP_TOPIC_CREATED: 'إضافة موضوع إلى دليل', HELP_TOPIC_UPDATED: 'تعديل موضوع في دليل', HELP_TOPIC_DELETED: 'حذف موضوع من دليل',
  HELP_MEDIA_UPLOADED: 'رفع صورة إلى الأدلة', HELP_MEDIA_DELETED: 'حذف صورة من الأدلة', HELP_PANEL_UPDATED: 'تعديل حالة توثيق لوحة', HELP_REQUEST_HANDLED: 'معالجة طلب تحديث دليل',
  DEMO_DATA_ADDED: 'إضافة البيانات التجريبية', DEMO_DATA_REMOVED: 'إزالة البيانات التجريبية',
  SITE_MESSAGE_REPLY: 'رد على رسالة تواصل', SITE_MESSAGE_STATUS: 'تغيير حالة رسالة تواصل',
};

// للعمليات غير المعرّفة أعلاه: نبني الاسم من كلماته (الفعل أولًا ثم الموضوع).
const VERBS: Record<string, string> = {
  CREATED: 'إنشاء', UPDATED: 'تعديل', DELETED: 'حذف', ARCHIVED: 'أرشفة', ISSUED: 'إصدار', REVOKED: 'إلغاء', ASSIGNED: 'إسناد', REASSIGNED: 'إعادة إسناد', UNASSIGNED: 'إلغاء إسناد',
  IMPORTED: 'استيراد', DISABLED: 'تعطيل', ENABLED: 'تفعيل', CHANGED: 'تغيير', ANSWERED: 'رد على', CANCELLED: 'إلغاء', COMMENTED: 'ملاحظة على', ADDED: 'إضافة', UPLOADED: 'رفع',
  APPROVED: 'اعتماد', REJECTED: 'رفض', CONFIRMED: 'تأكيد', REOPENED: 'إعادة فتح', STATUS: 'تغيير حالة', REPLY: 'رد على', REMOVED: 'إزالة',
};
const NOUNS: Record<string, string> = {
  SITE: 'الموقع', ITEM: 'عنصر محتوى', ENTRY: 'مدخل', NEWS: 'خبر', MESSAGE: 'رسالة', TESTIMONIAL: 'شهادة', PROFILE: 'ملف تعريف', MEDIA: 'وسائط', SETTINGS: 'إعدادات', COLLEGE: 'كلية',
  DEPARTMENT: 'قسم', PROGRAM: 'برنامج', COURSE: 'مقرر', STUDENT: 'طالب', REQUEST: 'طلب', DOCUMENT: 'وثيقة', TYPE: 'نوع', GRADE: 'درجات', SCALE: 'سلّم', STUDY: 'خطة', PLAN: 'دراسية',
  SECTION: 'شعبة', SECTIONS: 'شعب', ATTACHMENT: 'مرفق', REFERRAL: 'إحالة', SERVICE: 'خدمة', STAFF: 'موظف', USER: 'مستخدم', AFFAIRS: 'شؤون الطلاب', ADVISOR: 'مرشد', UNIVERSITY: 'الجامعة',
};

export function actionLabel(action: string) {
  if (EXACT[action]) return EXACT[action];
  const words = action.split('_');
  const verbIndex = words.findIndex((word) => VERBS[word]);
  if (verbIndex === -1) return 'عملية أخرى';
  const subject = words.filter((_, index) => index !== verbIndex).map((word) => NOUNS[word]).filter(Boolean).join(' ');
  return `${VERBS[words[verbIndex]]}${subject ? ' ' + subject : ''}`;
}

const ENTITY: Record<string, string> = {
  QaCycle: 'دورة تقييم', QaAssessment: 'تقييم وحدة', QaDocument: 'وثيقة جودة', QaFinding: 'ملاحظة جودة', QaAction: 'إجراء تحسين', QaStandard: 'معايير الجودة', QaGoal: 'هدف', QaKpi: 'مؤشر أداء', QaUnit: 'وحدة', QaComplaint: 'شكوى أو مقترح',
  CentralReport: 'تقرير مركزي', BackupRun: 'نسخة احتياطية', AuditLog: 'سجل التدقيق',
  ExamLetter: 'خطاب تكليف', ExamTrack: 'سجل متابعة امتحانية',
  StudentEnrollment: 'تسجيل طالب', EnrollmentItem: 'مقرر مسجل', AdvisorApproval: 'موافقة مرشد', Student: 'طالب', College: 'كلية', Department: 'قسم', Program: 'برنامج', Course: 'مقرر',
  User: 'مستخدم', StudentRequest: 'طلب خدمة طلابية', DocumentType: 'نوع وثيقة', IssuedDocument: 'وثيقة', AffairsStaff: 'موظف شؤون', AffairsSetting: 'إعدادات شؤون الطلاب', AffairsService: 'خدمة طلابية',
  GradeScale: 'سلّم الدرجات', RegistrationPeriod: 'فترة التسجيل', UniversityTerm: 'فصل أكاديمي', CalendarEvent: 'موعد في التقويم', CalendarEventPolicy: 'صلاحيات المواعيد', CalendarNotificationRule: 'قاعدة إشعار', Semester: 'فصل دراسي', StudyPlan: 'خطة دراسية', StudyPlanCourse: 'مقرر ضمن خطة', SiteMedia: 'ملف وسائط بالموقع',
  HelpGuide: 'دليل استخدام', HelpTopic: 'موضوع في دليل', HelpCategory: 'تصنيف أدلة', HelpMedia: 'صورة في الأدلة', HelpPanel: 'لوحة في مركز التوثيق', HelpUpdateRequest: 'طلب تحديث دليل',
  SiteContentItem: 'عنصر محتوى بالموقع', SiteEntry: 'مدخل بالموقع', SiteNews: 'خبر أو إعلان بالموقع', SiteTestimonial: 'شهادة بالموقع', SiteContactMessage: 'رسالة تواصل', SiteSetting: 'إعدادات الموقع',
  LibraryItem: 'مادة بالمكتبة', LibraryCategory: 'تصنيف بالمكتبة', LibraryTerm: 'قائمة بالمكتبة', LibraryBlock: 'استعارة مستفيد', LibraryFine: 'غرامة مكتبة', LibraryStocktake: 'جرد المكتبة', LibraryNotice: 'إعلان المكتبة', LibraryPolicy: 'سياسة المكتبة',
  HrEmployee: 'ملف وظيفي', HrEmployees: 'ملفات وظيفية', HrContract: 'عقد موظف', HrAttendance: 'دوام الموظفين', HrLeaveRequest: 'طلب إجازة', HrLeaveBalance: 'رصيد إجازة', HrLeaveType: 'نوع إجازة', HrLookup: 'قوائم الموارد البشرية', HrPay: 'رواتب العاملين', HrHoliday: 'عطلة رسمية', HrWorkSchedule: 'نظام دوام', HrSetting: 'إعدادات الموارد البشرية', HrSettings: 'إعدادات الموارد البشرية',
};
export const entityLabel = (entity: string) => ENTITY[entity] ?? 'عنصر في النظام';

const KEY: Record<string, string> = {
  summary: 'التفاصيل',
  from: 'الحالة السابقة', to: 'الحالة الجديدة', status: 'الحالة', title: 'العنوان', nameAr: 'الاسم', name: 'الاسم', number: 'الرقم', universityId: 'الرقم الجامعي', kind: 'النوع', note: 'ملاحظة', reason: 'السبب',
};
// مفتاح غير معروف لا يُعرض (يكون اسماً تقنياً إنجليزياً).
export const detailKey = (key: string) => KEY[key] ?? (/[\u0600-\u06FF]/.test(key) ? key : '');

export function parseDetails(details: string | null): Record<string, unknown> | string | null {
  if (!details) return null;
  try {
    const value: unknown = JSON.parse(details);
    if (value && typeof value === 'object' && !Array.isArray(value)) return value as Record<string, unknown>;
  } catch { /* سجلات قديمة نص عادي */ }
  return details;
}
// قيم الحالات الشائعة بالتفاصيل (من/إلى) بالعربية.
const VALUE: Record<string, string> = {
  NEW: 'جديد', ASSIGNED: 'مُسند', IN_PROGRESS: 'قيد المعالجة', WAITING_COMPLETION: 'بانتظار استكمال', REFERRED: 'محال', ACCEPTED: 'مقبول', COMPLETED: 'مكتمل', REJECTED: 'مرفوض', CANCELLED: 'ملغى',
  PUBLISHED: 'منشور', DRAFT: 'مسودة', ARCHIVED: 'مؤرشف', ACTIVE: 'نشط', REVOKED: 'ملغاة', READ: 'مقروءة', REPLIED: 'تمت المعالجة',
  CONTINUING: 'مستمر', DEFERRED: 'مؤجل', WITHDRAWN: 'منسحب', DISMISSED: 'مفصول', GRADUATED: 'متخرج', DEREGISTERED: 'مشطوب', PENDING_REGISTRATION: 'بانتظار التسجيل',
};
export const detailValue = (value: unknown) => (value !== null && typeof value === 'object' ? '' : (typeof value === 'string' && VALUE[value]) || String(value).replace(/^(\d{4})-(\d{2})-(\d{2})$/, (_, y, m, d) => `${Number(d)}/${Number(m)}/${y}`));

// قيمة مقروءة لعرضها: قوائم بأسمائها، منطقي نعم/لا، وتواريخ مهيّأة، ورموز داخلية بأسمائها أو تُخفى.
export function readable(value: unknown, names: CodeNames): string {
  if (value == null || value === '') return '';
  if (Array.isArray(value)) return joinList(value.map((x) => readable(x, names)).filter(Boolean));
  if (typeof value === 'object') return '';
  if (typeof value === 'boolean') return value ? 'نعم' : 'لا';
  const text = String(value);
  return VALUE[text] ?? humanizeCode(text, names) ?? '';
}

// اسم العنصر المتأثر من التفاصيل إن وُجد (عنوان/اسم/رقم) بدل المعرّف الداخلي.
export function subjectOf(details: string | null) {
  const parsed = parseDetails(details);
  if (!parsed || typeof parsed === 'string') return '';
  for (const key of ['title', 'nameAr', 'name', 'number', 'universityId']) {
    const value = parsed[key];
    if (typeof value === 'string' && value.trim()) return value.trim();
  }
  return '';
}

// وصف مختصر: العملية، ثم الاسم، ثم الانتقال بين حالتين إن وُجد.
export function summaryOf(action: string, details: string | null) {
  const parsed = parseDetails(details);
  const subject = subjectOf(details);
  const change = parsed && typeof parsed === 'object' && parsed.from !== undefined && parsed.to !== undefined ? ` (من «${detailValue(parsed.from)}» إلى «${detailValue(parsed.to)}»)` : '';
  return `${actionLabel(action)}${subject ? `: ${subject}` : ''}${change}`;
}
