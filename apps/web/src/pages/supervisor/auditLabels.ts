import { tr } from './i18n';
import { joinList, tc } from '../../i18n';
import { ACCESS_ACTION_LABELS } from '../../api/access';
import { CALENDAR_ACTIONS } from '../../api/calendar';
import { humanizeCode, type CodeNames } from '../../api/codeNames';
// تعريب سجل العمليات لقارئ غير تقني: اسم العملية، العنصر المتأثر، ووصف مختصر من التفاصيل.
const EXACT: Record<string, string> = {
  ...Object.fromEntries(Object.entries(ACCESS_ACTION_LABELS).map(([k, v]) => [k, v.label])),
  ...CALENDAR_ACTIONS,
  CREATE_REGISTRATION: tr('createRegistration'), ADD_COURSE: tr('addACourse'), DROP_COURSE: tr('dropACourse'), CONFIRM_REGISTRATION: tr('confirmTheRegistration'), REOPEN_REGISTRATION: tr('reopenRegistration'),
  ADVISOR_ADD_REGISTRATION_COURSE: tr('courseAddedByTheAdvisor'), ADVISOR_REMOVE_REGISTRATION_COURSE: tr('courseDroppedByTheAdvisor'), ADVISOR_CANCEL_REGISTRATION: tr('registrationCancelledByTheAdvisor'),
  ADVISOR_APPROVE_REGISTRATION: tr('advisorApproval'), ADVISOR_REJECT_REGISTRATION: tr('advisorRejection'),
  STUDENT_CREATED: tr('addAStudent'), STUDENT_UPDATED: tr('editAStudentsData'), STUDENT_STATUS_CHANGED: tr('changeAStudentsStatus'), STUDENT_COLLEGE_TRANSFER: tr('transferAStudentBetweenColleges'),
  STUDENT_SIGNUP: tr('createAStudentAccount'), STUDENT_SIGNUP_RESET: tr('resetAStudentsRegistration'), STUDENT_DEFERRAL_ENDED: tr('studentDeferralEndedAndStudentReturned'), STUDENT_ADVISOR_AUTO_ASSIGNED: tr('assignAnAdvisorToAStudent'),
  STUDENT_ACTIVATED_BY_PAYMENT: tr('activateStudentAfterPayment'), PAYMENT_EXCEPTION_REQUESTED: tr('requestPaymentException'), PAYMENT_EXCEPTION_APPROVED: tr('approvePaymentException'), PAYMENT_EXCEPTION_REJECTED: tr('rejectPaymentException'),
  STUDENTS_PROMOTED: tr('promoteStudents'), STUDENTS_PROMOTED_AUTO: tr('promoteStudentsAutomatically'), STUDENTS_LEVEL_CORRECTED: tr('correctStudentYears'),
  STUDENTS_IMPORTED: tr('importStudents'), STUDENTS_REGISTRATION_APPROVED: tr('approveStudentRegistration'), STUDENTS_REGISTRATION_APPROVED_AUTO: tr('approveStudentRegistrationAutomatically'),
  COURSES_IMPORTED: tr('importCourses'), COURSE_RESULTS_IMPORTED: tr('importCourseResults'), SECTIONS_BULK_CREATED: tr('createCourseSectionsInBulk'),
  STAFF_USER_CREATED: tr('createAnEmployeeAccount'), USER_ROLE_UPDATED: tr('changeAUsersPermission'), USER_STATUS_UPDATED: tr('changeAUserAccountStatus'), USER_NAME_UPDATED: tr('editAnAccountOwnersName'), USER_DELETED: tr('deleteAUserAccount'),
  REGISTRATION_PERIOD_UPDATED: tr('editTheRegistrationPeriod'), UNIVERSITY_SETTINGS_UPDATED: tr('editTheUniversitySettings'), STUDY_PLAN_VERSION_CREATED: tr('createANewVersionOfA'),
  ADVISOR_COLLEGE_ASSIGNMENTS_UPDATED: tr('editTheAdvisorsColleges'), ADVISOR_PROGRAM_ASSIGNMENTS_UPDATED: tr('editTheAdvisorsPrograms'),
  AFFAIRS_REQUEST_CREATED: tr('submitAStudentServiceRequest'), AFFAIRS_REQUEST_ASSIGNED: tr('assignARequestToAnEmployee'), AFFAIRS_REQUEST_REASSIGNED: tr('moveARequestToAnotherEmployee'), AFFAIRS_REQUEST_STATUS_CHANGED: tr('changeARequestStatus'),
  AFFAIRS_REQUEST_COMMENTED: tr('addANoteToARequest'), AFFAIRS_REQUEST_DELAY_NOTED: tr('recordARequestDelay'), AFFAIRS_ATTACHMENT_ADDED: tr('attachAFileToARequest'), AFFAIRS_ATTACHMENT_ARCHIVED: tr('archiveARequestAttachment'),
  AFFAIRS_DOCUMENT_ISSUED: tr('issueADocument'), AFFAIRS_DOCUMENT_REVOKED: tr('cancelADocument'), AFFAIRS_TEMPLATE_UPLOADED: tr('uploadADocumentTemplate'), AFFAIRS_TEMPLATE_LINKED: tr('linkTheFieldsOfADocument'), AFFAIRS_TEMPLATE_ACTIVATED: tr('approveADocumentTemplate'), AFFAIRS_TEMPLATE_STOPPED: tr('stopADocumentTemplate'), AFFAIRS_DOCUMENT_TYPE_CREATED: tr('createADocumentType'), AFFAIRS_DOCUMENT_TYPE_UPDATED: tr('editADocumentType'),
  AFFAIRS_REFERRAL_CREATED: tr('referATransaction'), AFFAIRS_REFERRAL_ANSWERED: tr('replyToAReferral'), AFFAIRS_REFERRAL_ANSWERED_BY_ADVISOR: tr('advisorsReplyToAReferral'), AFFAIRS_REFERRAL_CANCELLED: tr('cancelAReferral'),
  AFFAIRS_SERVICE_CREATED: tr('createAStudentService'), AFFAIRS_SERVICE_UPDATED: tr('editAStudentService'), AFFAIRS_SETTINGS_UPDATED: tr('editTheStudentAffairsSettings'),
  AFFAIRS_STAFF_CREATED: tr('addAStudentAffairsEmployee'), AFFAIRS_STAFF_UPDATED: tr('editAStudentAffairsEmployeesDetails'),
  ACADEMIC_SETTING_PROPOSED: tr('proposeAnAcademicSettingChange'), ACADEMIC_SETTING_APPROVED: tr('approveAnAcademicSettingChange'), ACADEMIC_SETTING_REJECTED: tr('rejectAnAcademicSettingProposal'), ACADEMIC_SETTING_REFERRED: tr('referAnAcademicSettingDecisionTo'), ACADEMIC_APPROVAL_RULE_SET: tr('editTheApprovingPartyOfA'),
  // مكتب ضمان الجودة
  QA_UNIT_CREATED: tr('addAUnitForEvaluation'), QA_UNIT_UPDATED: tr('editAUnitOrItsPeople'), QA_STANDARD_CREATED: tr('addToTheQualityStandards'), QA_STANDARD_UPDATED: tr('editTheQualityStandards'),
  QA_STANDARD_ENABLED: tr('activateAStandardsItem'), QA_STANDARD_DISABLED: tr('stopAStandardsItem'), QA_STANDARD_DELETED: tr('deleteAStandardsItem'), QA_GOAL_CREATED: tr('addAGoal'),
  QA_GOAL_UPDATED: tr('editAGoal'), QA_GOAL_DELETED: tr('deleteAGoal'), QA_KPI_CREATED: tr('addAPerformanceIndicator'), QA_KPI_UPDATED: tr('editAPerformanceIndicator'),
  QA_KPI_READING: tr('recordAnIndicatorReading'), QA_KPI_DELETED: tr('deleteAPerformanceIndicator'), QA_CYCLE_CREATED: tr('createAnEvaluationCycle'), QA_CYCLE_UPDATED: tr('editAnEvaluationCycle'),
  QA_CYCLE_DELETED: tr('deleteADraftEvaluationCycle'), QA_CYCLE_LAUNCHED: tr('launchAnEvaluationCycle'), QA_CYCLE_CLOSED: tr('closeAnEvaluationCycle'), QA_ANSWERS_SAVED: tr('saveTheEvaluationAnswers'),
  QA_SENT_TO_MANAGER: tr('sendTheEvaluationToTheUnit'), QA_MANAGER_RETURNED: tr('evaluationReturnedByTheUnitManager'), QA_SUBMITTED: tr('sendTheEvaluationToTheQuality'), QA_RATED: tr('rateTheEvaluationRequirements'),
  QA_RETURNED: tr('returnTheEvaluationToCompleteWhat'), QA_REVIEWED: tr('finishTheEvaluationReview'), QA_REVIEW_REOPENED: tr('returnTheEvaluationToReview'), QA_APPROVED: tr('approveTheEvaluation'),
  QA_EXTENDED: tr('extendAUnitsDeadline'), QA_DOCUMENT_ADDED: tr('uploadAQualityDocument'), QA_DOCUMENT_VERSION: tr('newVersionOfADocument'), QA_DOCUMENT_REVIEWED: tr('reviewADocument'),
  QA_DOCUMENT_APPROVED: tr('approveADocument'), QA_DOCUMENT_REJECTED: tr('rejectADocument'), QA_DOCUMENT_DELETED: tr('deleteAQualityDocument'), QA_FINDING_CREATED: tr('recordAQualityFinding'),
  QA_FINDING_UPDATED: tr('editAQualityFinding'), QA_FINDING_CLOSED: tr('closeAQualityFinding'), QA_ACTION_CREATED: tr('addAnImprovementAction'), QA_ACTION_UPDATED: tr('editAnImprovementAction'),
  QA_ACTION_PROGRESS: tr('updateTheProgressOfAnImprovement'), QA_ACTION_DONE: tr('completeAnImprovementAction'), QA_ACTION_VERIFIED: tr('checkTheEffectivenessOfAnAction'), QA_ACTION_DELETED: tr('deleteAnImprovementAction'),
  QA_COMPLAINT_SENT: tr('submitAComplaintOrSuggestion'), QA_COMPLAINT_CLASSIFIED: tr('classifyAComplaint'), QA_COMPLAINT_NOTE: tr('internalNoteOnAComplaint'), QA_COMPLAINT_MESSAGE: tr('messageToThePersonWhoComplained'),
  QA_COMPLAINT_REFERRED: tr('referAComplaintToAUnit'), QA_COMPLAINT_UNIT_REPLY: tr('unitsReplyToAComplaint'), QA_COMPLAINT_ANSWERED: tr('replyToAComplaint'), QA_COMPLAINT_CLOSED: tr('closeAComplaint'),
  // الموارد البشرية
  HR_ABSENCE_MARKED: tr('recordGroupAbsence'), HR_ACCOUNT_LINKED: tr('linkAnEmployeeToALogin'), HR_ACCOUNT_UNLINKED: tr('unlinkAnEmployeeFromTheirAccount'), HR_ATTENDANCE_IMPORTED: tr('importAttendance'),
  HR_ATTENDANCE_UPDATED: tr('editAttendance'), HR_BALANCES_CARRIED: tr('carryOverLeaveBalances'), HR_BALANCE_UPDATED: tr('editALeaveBalance'), HR_CONTRACT_CREATED: tr('addAnEmployeeContract'),
  HR_CONTRACT_RENEWED: tr('renewAnEmployeeContract'), HR_CONTRACT_UPDATED: tr('editAnEmployeeContract'), HR_DECISION_APPLIED: tr('applyAJobDecision'), HR_DECISION_CANCELLED: tr('cancelAJobDecision'),
  HR_DECISION_CREATED: tr('recordAJobDecision'), HR_EMPLOYEES_IMPORTED: tr('createEmployeeFiles'), HR_EMPLOYEE_CREATED: tr('addAnEmployeeFile'), HR_EMPLOYEE_UPDATED: tr('editAnEmployeeFile'),
  HR_FILE_ADDED: tr('attachAnEmployeeDocument'), HR_FILE_DELETED: tr('deleteAnEmployeeAttachment'), HR_HOLIDAY_CREATED: tr('addAPublicHoliday'), HR_HOLIDAY_DELETED: tr('deleteAPublicHoliday'),
  HR_LEAVE_CANCELLED: tr('cancelALeave'), HR_LEAVE_CREATED: tr('submitALeaveRequest'), HR_LEAVE_APPROVED: tr('approveALeave'), HR_LEAVE_REJECTED: tr('rejectALeave'), HR_LEAVE_RETURNED: tr('returnALeaveRequestForCompletion'), HR_LEAVE_TYPE_CREATED: tr('addALeaveType'), HR_LEAVE_TYPE_UPDATED: tr('editALeaveType'),
  HR_LIST_CREATED: tr('addToTheHumanResourcesLists'), HR_LIST_DELETED: tr('deleteFromTheHumanResourcesLists'), HR_LIST_UPDATED: tr('editTheHumanResourcesLists'), HR_LOAD_CREATED: tr('addATeachingAssignment'),
  HR_LOAD_DELETED: tr('deleteATeachingAssignment'), HR_LOAD_IMPORTED: tr('bringTheLoadFromTheWeekly'), HR_LOAD_UPDATED: tr('editTheTeachingLoad'), HR_PAY_ITEM_CREATED: tr('addAnAllowanceOrDeduction'),
  HR_PAY_ITEM_DELETED: tr('deleteAnAllowanceOrDeduction'), HR_PAY_ITEM_ENDED: tr('stopAnAllowanceOrDeduction'), HR_PAY_RULES_UPDATED: tr('editThePayrollCalculationRules'), HR_QUALIFICATION_CREATED: tr('addAQualification'),
  HR_QUALIFICATION_DELETED: tr('deleteAQualification'), HR_QUALIFICATION_UPDATED: tr('editAQualification'), HR_RECORD_CREATED: tr('addAnExperienceOrActivity'), HR_RECORD_DELETED: tr('deleteAnExperienceOrActivity'),
  HR_RECORD_UPDATED: tr('editAnExperienceOrActivity'), HR_SALARY_UPDATED: tr('editASalary'), HR_SCHEDULE_CREATED: tr('addAWorkSchedule'), HR_SCHEDULE_UPDATED: tr('editAWorkSchedule'),
  HR_TEACHER_LINKED: tr('linkAnEmployeeToAnInstructor'),
  LOGIN: tr('signIn'), CENTRAL_EXPORT: tr('exportACentralReport'), AUDIT_LOG_EXPORTED: tr('exportTheAuditLog'), BACKUP_REQUESTED: tr('requestABackup'), BACKUP_TEST_REQUESTED: tr('requestABackupRestoreTest'),
  EXAM_LETTER_TEMPLATE_UPLOADED: tr('uploadTheAssignmentLetterTemplate'), EXAM_LETTERS_ISSUED: tr('issueAssignmentLetters'), EXAM_LETTERS_SEND: tr('sendAssignmentLettersToTheDeans'), EXAM_LETTERS_SEND_PAPER: tr('sendAssignmentLettersOnPaper'), EXAM_LETTERS_RECEIVE: tr('receiveAssignmentLetters'), EXAM_LETTERS_CANCEL: tr('cancelAnAssignmentLetter'),
  EXAM_TRACKS_ADDED: tr('addCoursesToTheExamFollow'), EXAM_TRACK_UPDATED: tr('updateTheExamFollowUpLog'), EXAM_TRACK_REMOVED: tr('deleteACourseFromTheExam'), EXAM_FILE_ADDED: tr('uploadAnExamDocument'), EXAM_FILE_DOWNLOADED: tr('downloadAnExamDocument'), EXAM_FILE_REMOVED: tr('deleteAnExamDocument'),
  LIBRARY_ITEM_CREATED: tr('addALibraryItem'), LIBRARY_ITEM_UPDATED: tr('editALibraryItem'), LIBRARY_ITEM_DELETED: tr('deleteALibraryItem'), LIBRARY_COPIES_ADDED: tr('addCopiesOfABook'), LIBRARY_COPY_UPDATED: tr('editABookCopy'), LIBRARY_CATEGORY_SAVED: tr('saveALibraryCategory'), LIBRARY_CATEGORY_DELETED: tr('deleteALibraryCategory'), LIBRARY_TERM_SAVED: tr('editALibraryCatalogueList'),
  LIBRARY_LOANED: tr('loanABook'), LIBRARY_RETURNED: tr('returnABook'), LIBRARY_LOST: tr('recordALostBook'), LIBRARY_REQUEST_ACCEPTED: tr('acceptALibraryRequest'), LIBRARY_REQUEST_REJECTED: tr('rejectALibraryRequest'), LIBRARY_MEMBER_BLOCKED: tr('blockABorrower'), LIBRARY_MEMBER_UNBLOCKED: tr('unblockABorrower'), LIBRARY_FINE_PAID: tr('payALibraryFine'), LIBRARY_FINE_WAIVED: tr('waiveALibraryFine'),
  LIBRARY_STOCKTAKE_STARTED: tr('startALibraryStocktake'), LIBRARY_STOCKTAKE_CLOSED: tr('closeALibraryStocktake'), LIBRARY_NOTICE_SAVED: tr('saveALibraryNotice'), LIBRARY_NOTICE_DELETED: tr('deleteALibraryNotice'), LIBRARY_POLICY_UPDATED: tr('editTheLoanPolicy'),
  HELP_CATEGORY_CREATED: tr('addAGuideCategory'), HELP_CATEGORY_UPDATED: tr('editAGuideCategory'), HELP_CATEGORY_DELETED: tr('deleteAGuideCategory'), HELP_GUIDE_CREATED: tr('addAUserGuide'), HELP_GUIDE_UPDATED: tr('editAUserGuide'), HELP_GUIDE_DELETED: tr('deleteAUserGuide'), HELP_GUIDE_PUBLISHED: tr('publishAUserGuide'),
  HELP_GUIDE_ARCHIVED: tr('archiveAUserGuide'), HELP_GUIDE_RESTORED: tr('unarchiveAUserGuide'), HELP_VERSION_RESTORED: tr('restoreAVersionOfAUser'), HELP_TOPIC_CREATED: tr('addATopicToAGuide'), HELP_TOPIC_UPDATED: tr('editAGuideTopic'), HELP_TOPIC_DELETED: tr('deleteAGuideTopic'),
  HELP_MEDIA_UPLOADED: tr('uploadAnImageToTheGuides'), HELP_MEDIA_DELETED: tr('deleteAnImageFromTheGuides'), HELP_PANEL_UPDATED: tr('editTheDocumentationStatusOfA'), HELP_REQUEST_HANDLED: tr('handleAGuideUpdateRequest'),
  DEMO_DATA_ADDED: tr('addTheDemoData'), DEMO_DATA_REMOVED: tr('removeTheDemoData'),
  SITE_MESSAGE_REPLY: tr('replyToAContactMessage'), SITE_MESSAGE_STATUS: tr('changeAContactMessageStatus'),
};

// للعمليات غير المعرّفة أعلاه: نبني الاسم من كلماته (الفعل أولًا ثم الموضوع).
const VERBS: Record<string, string> = {
  CREATED: tr('create'), UPDATED: tr('edit'), DELETED: tc('delete'), ARCHIVED: tr('archive'), ISSUED: tr('issue'), REVOKED: tc('cancel'), ASSIGNED: tr('assign'), REASSIGNED: tr('reassign'), UNASSIGNED: tr('unassign'),
  IMPORTED: tr('import'), DISABLED: tr('deactivate'), ENABLED: tr('activate'), CHANGED: tr('change'), ANSWERED: tr('replyTo'), CANCELLED: tc('cancel'), COMMENTED: tr('commentOn'), ADDED: tr('add'), UPLOADED: tr('upload'),
  APPROVED: tr('approve'), REJECTED: tr('reject'), CONFIRMED: tc('confirm'), REOPENED: tr('reopen'), STATUS: tr('changeStatusOf'), REPLY: tr('replyTo'), REMOVED: tr('remove'),
};
const NOUNS: Record<string, string> = {
  SITE: tr('website'), ITEM: tr('contentItem'), ENTRY: tr('entry'), NEWS: tr('newsItem'), MESSAGE: tr('message'), TESTIMONIAL: tr('testimonial'), PROFILE: tr('profile'), MEDIA: tr('media'), SETTINGS: tr('settings'), COLLEGE: tc('college'),
  DEPARTMENT: tc('department'), PROGRAM: tc('program'), COURSE: tr('course5'), STUDENT: tr('student2'), REQUEST: tr('request'), DOCUMENT: tr('document'), TYPE: tr('type'), GRADE: tr('grading'), SCALE: tr('scale'), STUDY: tr('study'), PLAN: tr('plan2'),
  SECTION: tr('section3'), SECTIONS: tr('sections2'), ATTACHMENT: tr('attachment'), REFERRAL: tr('refer'), SERVICE: tr('service'), STAFF: tr('employee'), USER: tr('user3'), AFFAIRS: tr('studentAffairs'), ADVISOR: tr('advisor'), UNIVERSITY: tc('university'),
};

export function actionLabel(action: string) {
  if (EXACT[action]) return EXACT[action];
  const words = action.split('_');
  const verbIndex = words.findIndex((word) => VERBS[word]);
  if (verbIndex === -1) return tr('otherOperation');
  const subject = words.filter((_, index) => index !== verbIndex).map((word) => NOUNS[word]).filter(Boolean).join(' ');
  return `${VERBS[words[verbIndex]]}${subject ? ' ' + subject : ''}`;
}

const ENTITY: Record<string, string> = {
  QaCycle: tr('evaluationCycle'), QaAssessment: tr('unitEvaluation'), QaDocument: tr('qualityDocument'), QaFinding: tr('qualityFinding'), QaAction: tr('improvementAction'), QaStandard: tr('qualityStandards'), QaGoal: tr('goal'), QaKpi: tr('performanceIndicator'), QaUnit: tr('unit2'), QaComplaint: tr('complaintOrSuggestion'),
  CentralReport: tr('centralReport'), BackupRun: tr('backup'), AuditLog: tr('auditLog'),
  ExamLetter: tr('assignmentLetter'), ExamTrack: tr('examFollowUpLog'),
  StudentEnrollment: tr('studentRegistration'), EnrollmentItem: tr('registeredCourse'), AdvisorApproval: tr('advisorApproval2'), Student: tr('student2'), College: tc('college'), Department: tc('department'), Program: tc('program'), Course: tr('course5'),
  User: tr('user3'), StudentRequest: tr('studentServiceRequest'), DocumentType: tr('documentType'), IssuedDocument: tr('document'), AffairsStaff: tr('studentAffairsEmployee'), AffairsSetting: tr('studentAffairsSettings'), AffairsService: tr('studentService'),
  GradeScale: tr('gradingScale2'), RegistrationPeriod: tr('registrationPeriod'), UniversityTerm: tr('academicTerm'), CalendarEvent: tr('calendarDate'), CalendarEventPolicy: tr('datePermissions'), CalendarNotificationRule: tr('notificationRule'), Semester: tr('semester6'), StudyPlan: tr('studyPlan3'), StudyPlanCourse: tr('courseInAPlan'), SiteMedia: tr('websiteMediaFile'),
  HelpGuide: tr('userGuide'), HelpTopic: tr('guideTopic'), HelpCategory: tr('guideCategory'), HelpMedia: tr('guideImage'), HelpPanel: tr('documentationCenterPanel'), HelpUpdateRequest: tr('guideUpdateRequest'),
  SiteContentItem: tr('websiteContentItem'), SiteEntry: tr('websiteEntry'), SiteNews: tr('websiteNewsOrAnnouncement'), SiteTestimonial: tr('websiteTestimonial'), SiteContactMessage: tr('contactMessage'), SiteSetting: tr('websiteSettings'),
  LibraryItem: tr('libraryItem'), LibraryCategory: tr('libraryCategory'), LibraryTerm: tr('libraryList'), LibraryBlock: tr('borrowersLoans'), LibraryFine: tr('libraryFine'), LibraryStocktake: tr('libraryStocktake'), LibraryNotice: tr('libraryNotice'), LibraryPolicy: tr('libraryPolicy'),
  HrEmployee: tr('employeeFile'), HrEmployees: tr('employeeFiles'), HrContract: tr('employeeContract'), HrAttendance: tr('employeeAttendance'), HrLeaveRequest: tr('leaveRequest'), HrLeaveBalance: tr('leaveBalance'), HrLeaveType: tr('leaveType'), HrLookup: tr('humanResourcesLists'), HrPay: tr('employeeSalaries'), HrHoliday: tr('publicHoliday'), HrWorkSchedule: tr('workSchedule'), HrSetting: tr('humanResourcesSettings'), HrSettings: tr('humanResourcesSettings'),
};
export const entityLabel = (entity: string) => ENTITY[entity] ?? tr('systemItem');

const KEY: Record<string, string> = {
  summary: tr('details2'),
  from: tr('previousStatus'), to: tr('newStatus'), status: tr('status'), title: tr('title'), nameAr: tr('name'), name: tr('name'), number: tr('number'), universityId: tr('universityId'), kind: tr('type2'), note: tr('note'), reason: tr('reason'),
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
  NEW: tr('new'), ASSIGNED: tr('assigned'), IN_PROGRESS: tr('inProgress'), WAITING_COMPLETION: tr('waitingForCompletion'), REFERRED: tr('referred'), ACCEPTED: tr('accepted'), COMPLETED: tr('completed'), REJECTED: tr('rejected'), CANCELLED: tr('cancelled'),
  PUBLISHED: tr('published'), DRAFT: tr('draft'), ARCHIVED: tr('archived'), ACTIVE: tr('active3'), REVOKED: tr('cancelled2'), READ: tr('read'), REPLIED: tr('handled'),
  CONTINUING: tr('continuing'), DEFERRED: tr('deferred'), WITHDRAWN: tr('withdrawn'), DISMISSED: tr('dismissed'), GRADUATED: tr('graduated'), DEREGISTERED: tr('deregistered'), PENDING_REGISTRATION: tr('waitingForRegistration'),
};
export const detailValue = (value: unknown) => (value !== null && typeof value === 'object' ? '' : (typeof value === 'string' && VALUE[value]) || String(value).replace(/^(\d{4})-(\d{2})-(\d{2})$/, (_, y, m, d) => `${Number(d)}/${Number(m)}/${y}`));

// قيمة مقروءة لعرضها: قوائم بأسمائها، منطقي نعم/لا، وتواريخ مهيّأة، ورموز داخلية بأسمائها أو تُخفى.
export function readable(value: unknown, names: CodeNames): string {
  if (value == null || value === '') return '';
  if (Array.isArray(value)) return joinList(value.map((x) => readable(x, names)).filter(Boolean));
  if (typeof value === 'object') return '';
  if (typeof value === 'boolean') return value ? tr('yes') : tr('no');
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
  const change = parsed && typeof parsed === 'object' && parsed.from !== undefined && parsed.to !== undefined ? ` ${tr('fromTo2', { from: detailValue(parsed.from), to: detailValue(parsed.to) })}` : '';
  return `${actionLabel(action)}${subject ? `: ${subject}` : ''}${change}`;
}
