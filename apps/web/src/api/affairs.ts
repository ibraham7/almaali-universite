import { apiClient } from './client';

export type RequestStatus = 'NEW' | 'ASSIGNED' | 'IN_PROGRESS' | 'WAITING_COMPLETION' | 'REFERRED' | 'ACCEPTED' | 'COMPLETED' | 'REJECTED' | 'CANCELLED';
export type RequestChannel = 'ONLINE' | 'IN_PERSON';
export type ServiceChannel = 'ONLINE' | 'IN_PERSON' | 'BOTH';
export type ServiceOutcome = 'NONE' | 'DOCUMENT' | 'ACTION' | 'BOTH';
export type ReferralTarget = 'ACADEMIC_AFFAIRS' | 'FINANCIAL_AFFAIRS' | 'COLLEGE' | 'OTHER';
export type ReferralMode = 'OPINION' | 'EXECUTION';
export type ReferralStatus = 'PENDING' | 'ANSWERED' | 'CANCELLED';
export type DocumentStatus = 'ACTIVE' | 'REVOKED';
export type ReferralOutcome = 'APPROVED' | 'REJECTED' | 'NOTES' | 'DONE' | 'NOT_DONE' | 'NEEDS_INFO';

export type ServiceGroup = 'PLEDGES' | 'ENROLLMENT' | 'DATA_CONTACT' | 'ACADEMIC_DOCS';
export interface AffairsServiceItem {
  group: ServiceGroup | null;
  id: string; code: string; nameAr: string; description: string | null; isActive: boolean; expectedDays: number; specialization: string | null;
  channel: ServiceChannel; outcome: ServiceOutcome; attachmentsNote: string | null; feeNote: string | null; workflowNote: string | null;
  requiredData: string | null;
  documentTypeId: string | null;
  // نموذج الخدمة: ما يعبّئه الطالب عند التقديم
  form?: ServiceForm | null;
  // ما ينقص الخدمة من حقول إلزامية (فارغة إن كانت مكتملة).
  missing?: string[];
}
export type ServiceFieldType = 'text' | 'long' | 'number' | 'date' | 'choice';
export interface ServiceFormField { id: string; label: string; type: ServiceFieldType; required: boolean; options: string[] }
export interface ServiceForm { templateId: string; fields: ServiceFormField[] }
export interface FormAnswer { label: string; value: string }
export interface AffairsStaffItem {
  id: string; userId: string; name: string; email: string; specialization: string | null; isActive: boolean; isManager: boolean; serviceIds: string[]; open: number; done: number;
}
export interface StaffCandidate { id: string; email: string; displayName: string | null; username: string | null }
export interface RequestRow {
  id: string; number: string; status: RequestStatus; channel: RequestChannel; subject: string | null; createdAt: string; dueAt: string | null; closedAt: string | null; updatedAt: string;
  student: { id: string; universityId: string; name: string };
  service: { id: string; code: string; nameAr: string };
  assignedStaff: { id: string; name: string } | null;
}
export interface RequestEvent {
  id: string; type: string; fromStatus: RequestStatus | null; toStatus: RequestStatus | null; note: string | null; createdAt: string;
  visibleToStudent?: boolean; actor?: string | null;
}
export interface AttachmentItem {
  id: string; fileName: string; mimeType: string; sizeBytes: number; createdAt: string; visibleToStudent?: boolean; uploadedBy?: 'student' | 'staff';
}
export interface ReferralItem {
  id: string; requestId: string; mode: ReferralMode; target: ReferralTarget; targetName: string | null; reason: string; requested: string | null; dueAt: string | null;
  status: ReferralStatus; outcome: ReferralOutcome | null; responseNote: string | null; respondedAt: string | null; cancelReason: string | null; createdAt: string;
  collegeId?: string | null; advisorUserId?: string | null; decisionAllowed?: boolean;
}
export interface RequestDetails extends Omit<RequestRow, 'student' | 'service'> {
  details: string | null; decisionReason: string | null;
  student: { id: string; universityId: string; name: string; phone: string | null; status: string; universityEmail: string | null };
  service: { id: string; code: string; nameAr: string; attachmentsNote: string | null; feeNote: string | null; workflowNote: string | null; requiredData?: string | null };
  canAct: boolean; canTake: boolean; takeBlockedReason?: string | null; canAssign: boolean; allowedStatuses: RequestStatus[]; events: RequestEvent[];
  attachments: AttachmentItem[]; referrals: ReferralItem[]; pendingReferral: ReferralItem | null;
  documents: RequestDocument[]; documentTypeName: string | null; canIssueDocument: boolean;
  delayReason: string | null; delayReasonAt: string | null; overdue: boolean; canNoteDelay: boolean; form: FormAnswer[]; canPreviewForm: boolean;
}
export interface StuckItem {
  id: string; number: string; status: RequestStatus; serviceName: string; studentName: string; studentUniversityId: string; owner: string | null; dueAt: string | null; createdAt: string;
  reasons: Array<{ kind: string; days: number; label: string }>; maxDays: number; delayReason: string | null; delayReasonAt: string | null;
}
export interface AffairsSummary {
  counts: { new: number; mine: number; waiting: number; referred: number; doneToday: number; overdue: number };
  recentEvents: { id: string; type: string; toStatus: RequestStatus | null; note: string | null; createdAt: string; requestId: string; requestNumber: string; serviceName: string }[];
  staffLoad?: { id: string; name: string; open: number; done: number }[];
  students: { total: number; active: number };
}
export interface BoardCount { value: number; delta: number }
export interface AffairsBoard {
  recentDays: number;
  students: { total: BoardCount; active: BoardCount; deferred: BoardCount; transferred: BoardCount };
  colleges: { id: string | null; name: string; count: number }[];
  trend: { by: 'term' | 'month'; points: { label: string; sub: string; current: boolean; count: number }[] };
  requests: { month: number; prevMonth: number; total: number; open: number; closed: number; counted: number; rate: number | null; avgDays: number | null; onTime: number | null };
}
export interface OperationItem extends RequestEvent { actor: string | null; requestId: string; requestNumber: string; serviceName: string }
export interface StudentMyRequest { id: string; number: string; status: RequestStatus; subject: string | null; createdAt: string; closedAt: string | null; service: { nameAr: string; code?: string } }
export interface StudentMyRequestDetails extends StudentMyRequest { details: string | null; decisionReason: string | null; dueAt: string | null; events: RequestEvent[]; attachments: AttachmentItem[]; channel: RequestChannel; documents: RequestDocument[]; form: FormAnswer[] }
export interface ReferralRow {
  id: string; mode: ReferralMode; target: ReferralTarget; targetLabel: string; reason: string; requested: string | null; dueAt: string | null; status: ReferralStatus;
  outcome: ReferralOutcome | null; responseNote: string | null; respondedAt: string | null; createdAt: string; requestId: string; requestNumber: string;
  requestStatus: RequestStatus; serviceName: string; studentName: string; studentUniversityId: string; originalStaff: string | null;
}
export interface StudentFileRow { id: string; universityId: string; name: string; status: string; college: string | null }
export interface StudentFile {
  id: string; name: string;
  personal: Record<string, string | null>;
  contact: { phone: string | null; universityEmail: string | null };
  university: { universityId: string; status: string; admissionDate: string | null; college: string | null; department: string | null; program: string | null; advisor: string | null };
  numberHistory: { universityId: string; college: string | null; replacedBy: string; reason: string | null; validFrom: string; validTo: string; changedBy: string | null }[];
  requests: { id: string; number: string; status: RequestStatus; channel: RequestChannel; subject: string | null; createdAt: string; closedAt: string | null; service: string; referrals: { id: string; status: ReferralStatus }[] }[];
  attachments: (AttachmentItem & { requestId: string; requestNumber: string })[];
  documents: { id: string; number: string; status: DocumentStatus; issuedAt: string; revokedAt: string | null; revokedReason: string | null; typeName: string }[];
  dataChanges: { id: string; field: string; oldValue: string | null; newValue: string | null; createdAt: string; changedBy: string | null }[];
}

const get = async <T,>(url: string, params?: object) => (await apiClient.get<T>(url, { params })).data;
const post = async <T,>(url: string, body: object) => (await apiClient.post<T>(url, body)).data;
const patch = async <T,>(url: string, body: object) => (await apiClient.patch<T>(url, body)).data;

export const getAffairsSummary = (params?: object) => get<AffairsSummary>('/affairs/summary', params);
export const getAffairsBoard = () => get<AffairsBoard>('/affairs/board');
export const getAffairsOperations = (page: number) => get<{ items: OperationItem[]; hasMore: boolean; page: number }>('/affairs/operations', { page });
export const getAffairsServices = () => get<AffairsServiceItem[]>('/affairs/services');
export const createAffairsService = (body: object) => post<AffairsServiceItem>('/affairs/services', body);
export const updateAffairsService = (id: string, body: object) => patch<AffairsServiceItem>(`/affairs/services/${id}`, body);
export const getAffairsStaff = () => get<AffairsStaffItem[]>('/affairs/staff');
export const getStaffCandidates = () => get<StaffCandidate[]>('/affairs/staff/candidates');
export const createAffairsStaff = (body: object) => post<unknown>('/affairs/staff', body);
export const updateAffairsStaff = (id: string, body: object) => patch<unknown>(`/affairs/staff/${id}`, body);
export const searchAffairsStudents = (q: string) => get<{ id: string; universityId: string; name: string }[]>('/affairs/students/search', { q });
export const getAffairsRequests = (params: object) => get<{ items: RequestRow[]; total: number; page: number; pageSize: number }>('/affairs/requests', params);
export const getAffairsRequest = (id: string) => get<RequestDetails>(`/affairs/requests/${id}`);
export const createAffairsRequest = (body: object) => post<{ id: string; number: string }>('/affairs/requests', body);
export const assignAffairsRequest = (id: string, body: object) => post<unknown>(`/affairs/requests/${id}/assign`, body);
export const changeAffairsStatus = (id: string, body: object) => post<unknown>(`/affairs/requests/${id}/status`, body);
export const commentAffairsRequest = (id: string, body: object) => post<unknown>(`/affairs/requests/${id}/comment`, body);

// attachments (multipart needs the header set explicitly)
const upload = async (url: string, file: File) => {
  const form = new FormData();
  form.append('file', file);
  return (await apiClient.post<AttachmentItem>(url, form, { headers: { 'Content-Type': 'multipart/form-data' } })).data;
};
export const uploadStaffAttachment = (requestId: string, file: File) => upload(`/affairs/requests/${requestId}/attachments`, file);
export const uploadMyAttachment = (requestId: string, file: File) => upload(`/affairs/my/requests/${requestId}/attachments`, file);
export const archiveAttachment = (requestId: string, attachmentId: string, reason: string) => post<unknown>(`/affairs/requests/${requestId}/attachments/${attachmentId}/archive`, { reason });
export const downloadStaffAttachment = async (requestId: string, attachmentId: string) =>
  (await apiClient.get<Blob>(`/affairs/requests/${requestId}/attachments/${attachmentId}/download`, { responseType: 'blob' })).data;
export const downloadMyAttachment = async (requestId: string, attachmentId: string) =>
  (await apiClient.get<Blob>(`/affairs/my/requests/${requestId}/attachments/${attachmentId}/download`, { responseType: 'blob' })).data;

// referrals
export const createReferral = (requestId: string, body: object) => post<ReferralItem>(`/affairs/requests/${requestId}/referrals`, body);
export const respondReferral = (id: string, body: object) => post<unknown>(`/affairs/referrals/${id}/respond`, body);
export const cancelReferral = (id: string, body: object) => post<unknown>(`/affairs/referrals/${id}/cancel`, body);
export const getReferrals = (params: object) => get<{ items: ReferralRow[]; total: number; page: number; pageSize: number }>('/affairs/referrals', params);

// student files
export const getStudentFiles = (params: object) => get<{ items: StudentFileRow[]; total: number; page: number; pageSize: number }>('/affairs/students', params);
export const getStudentFile = (id: string) => get<StudentFile>(`/affairs/students/${id}/file`);

export const getMyAffairsServices = () => get<Pick<AffairsServiceItem, 'id' | 'code' | 'nameAr' | 'group' | 'description' | 'expectedDays' | 'attachmentsNote' | 'feeNote' | 'requiredData' | 'form'>[]>('/affairs/my/services');
export const getMyAffairsRequests = () => get<StudentMyRequest[]>('/affairs/my/requests');
export const getMyAffairsRequest = (id: string) => get<StudentMyRequestDetails>(`/affairs/my/requests/${id}`);
export const createMyAffairsRequest = (body: object) => post<{ id: string; number: string }>('/affairs/my/requests', body);

// documents
export interface RequestDocument { id: string; number: string; status: DocumentStatus; issuedAt: string; typeName: string }
export interface DocumentTypeItem {
  id: string; code: string; nameAr: string; titleAr: string; issuingBody: string; bodyTemplate: string; footerNote: string | null; includesResults: boolean; isActive: boolean;
}
export interface IssuedDocumentRow {
  id: string; number: string; typeName: string; status: DocumentStatus; issuedAt: string; revokedAt: string | null; revokedReason: string | null;
  studentName: string; universityId: string; requestNumber: string | null; requestId: string | null;
}
export interface DocumentPayload {
  type: { nameAr: string; titleAr: string; issuingBody: string; footerNote: string | null };
  student: { studentName: string; universityId: string; college: string | null; department: string | null; program: string | null; status: string; date: string };
  body: string;
  results: { semester: string; code: string; name: string; credits: number; score: string; grade: string; passed: boolean }[] | null;
  issuedDate: string; issuedBy: string | null; requestNumber: string;
}
export interface DocumentView {
  id: string; number: string; verificationCode: string; status: DocumentStatus; issuedAt: string; typeName: string; payload: DocumentPayload; word: boolean;
  revokedAt: string | null; revokedReason: string | null; requestId: string | null; studentId: string;
}
export interface DocumentVerifyResult {
  status: 'VALID' | 'REVOKED' | 'NOT_FOUND'; number?: string; typeName?: string; issuingBody?: string; issuedAt?: string; studentName?: string; revokedAt?: string | null;
}
// قوالب Word المعتمدة وربط خاناتها
export type TemplateStatus = 'DRAFT' | 'ACTIVE' | 'OLD';
export interface FieldLink { source: string; text?: string; label?: string; type?: ServiceFieldType; required?: boolean; options?: string[] }
export interface TemplateSummary { id: string; typeId: string; fileName: string; status: TemplateStatus; uploadedByName: string | null; createdAt: string; activatedAt: string | null; slots: number; unlinked: number; version: number | null; note: string | null; activatedByName: string | null; stoppedAt: string | null }
export interface TemplateSlot { id: string; label: string; context: string; kind: 'NAMED' | 'BLANK' }
export interface TemplateDetail { id: string; fileName: string; status: TemplateStatus; addVerify: boolean; slots: TemplateSlot[]; fields: Record<string, FieldLink>; version: number | null; note: string | null; typeId: string }
export interface DataSource { key: string; label: string; group: string }
export interface DocumentSetup { canEdit: boolean; sources: DataSource[]; types: Array<DocumentTypeItem & { templates: TemplateSummary[] }> }
export interface TemplateFields { fields: Record<string, FieldLink>; addVerify: boolean; universityId?: string; note?: string }
export interface IssueForm { typeName: string; word: boolean; missing: string[]; manual: Array<{ id: string; label: string; context: string; byStudent: boolean; value: string }> }
export const getDocumentSetup = () => get<DocumentSetup>('/affairs/documents/setup');
export const getTemplate = (id: string) => get<TemplateDetail>(`/affairs/documents/templates/${id}`);
export const saveTemplate = (id: string, body: TemplateFields) => patch<{ id: string }>(`/affairs/documents/templates/${id}`, body);
export const activateTemplate = (id: string, note?: string) => post<{ id: string }>(`/affairs/documents/templates/${id}/activate`, note ? { note } : {});
export const stopTemplate = (id: string) => post<unknown>(`/affairs/documents/templates/${id}/stop`, {});
const sendTemplate = async (url: string, file: File) => { const form = new FormData(); form.append('file', file); return (await apiClient.post<{ id: string }>(url, form, { headers: { 'Content-Type': 'multipart/form-data' } })).data; };
export const uploadTemplate = (typeId: string, file: File) => sendTemplate(`/affairs/documents/types/${typeId}/template`, file);
export const uploadServiceTemplate = (serviceId: string, file: File) => sendTemplate(`/affairs/services/${serviceId}/template`, file);
export const getIssueForm = (requestId: string) => get<IssueForm>(`/affairs/requests/${requestId}/document-form`);
// عند طلب ملف يصل نص الخطأ كملف أيضاً؛ نقرؤه ليظهر السبب الحقيقي.
async function wordFile(method: 'get' | 'post', url: string, data?: unknown): Promise<Blob> {
  try { return (await apiClient.request<Blob>({ method, url, data, responseType: 'blob' })).data; }
  catch (e) { const r = (e as { response?: { data?: unknown } }).response; if (r?.data instanceof Blob) { try { r.data = JSON.parse(await r.data.text()); } catch { r.data = undefined; } } throw e; }
}
export const templateFile = (id: string) => wordFile('get', `/affairs/documents/templates/${id}/file`);
export const previewTemplate = (id: string, body: TemplateFields) => wordFile('post', `/affairs/documents/templates/${id}/preview`, body);
export const previewIssue = (requestId: string, manual: Record<string, string>) => wordFile('post', `/affairs/requests/${requestId}/documents/preview`, { manual });
export const documentWordFile = (id: string) => wordFile('get', `/affairs/documents/${id}/file`);
export const getDocumentTypes = () => get<DocumentTypeItem[]>('/affairs/documents/types');
export const createDocumentType = (body: object) => post<DocumentTypeItem>('/affairs/documents/types', body);
export const updateDocumentType = (id: string, body: object) => patch<DocumentTypeItem>(`/affairs/documents/types/${id}`, body);
export const getIssuedDocuments = (params: object) => get<{ items: IssuedDocumentRow[]; total: number; page: number; pageSize: number }>('/affairs/documents', params);
export const getDocument = (id: string) => get<DocumentView>(`/affairs/documents/${id}`);
export const issueDocument = (requestId: string, manual: Record<string, string> = {}) => post<{ id: string; number: string }>(`/affairs/requests/${requestId}/documents`, { manual });
export const revokeDocument = (id: string, reason: string) => post<unknown>(`/affairs/documents/${id}/revoke`, { reason });
export const verifyDocument = (code: string) => get<DocumentVerifyResult>(`/documents/verify/${encodeURIComponent(code)}`);

// reports
export interface ReportFilters { from?: string; to?: string; serviceId?: string; staffId?: string; channel?: string; collegeId?: string }
export interface ReportOverview {
  period: { from: string | null; to: string | null };
  scope: { canSeeAll: boolean };
  totals: { total: number; open: number; completed: number; rejected: number; cancelled: number; overdue: number; avgDays: number | null };
  byService: { serviceId: string; name: string; total: number; open: number; completed: number; rejected: number; cancelled: number; avgDays: number | null }[];
  byStatus: { status: RequestStatus; label: string; count: number }[];
  byChannel: { channel: RequestChannel; label: string; count: number }[];
  series: { granularity: 'day' | 'month'; points: { date: string; count: number }[] };
  staffWorkload: { staffId: string; name: string; open: number; completed: number; rejected: number; avgDays: number | null }[];
  documents: { issued: number; revoked: number; byType: { type: string; issued: number; revoked: number }[] };
  referrals: { total: number; pending: number; answered: number; cancelled: number; byTarget: { target: string; label: string; count: number }[] };
  truncated: boolean; definitions: Record<string, string>; generatedAt: string;
}
export interface CatalogColumn { id: string; label: string }
export interface CatalogSource { id: 'requests' | 'documents' | 'referrals'; label: string; dateLabel: string; columns: CatalogColumn[]; dimensions: CatalogColumn[]; statuses: string[] }
export interface RunReportBody { source: string; columns: string[]; groupBy?: string; filters?: { from?: string; to?: string; status?: string; serviceId?: string; channel?: string } }
export interface RunReportResult { source: string; groupBy: string | null; truncated: boolean; total: number; shown?: number; columns: CatalogColumn[]; rows: Record<string, string | number>[] }
export const getReportOverview = (filters: ReportFilters) => get<ReportOverview>('/affairs/reports/overview', filters);
export const getReportCatalog = () => get<CatalogSource[]>('/affairs/reports/catalog');
export const runReport = (body: RunReportBody) => post<RunReportResult>('/affairs/reports/run', body);
export const exportReport = async (body: RunReportBody) => (await apiClient.post<Blob>('/affairs/reports/export', body, { responseType: 'blob' })).data;

// settings
export interface SettingDef { key: string; group: 'general' | 'capabilities'; type: 'boolean' | 'int'; default: boolean | number; min?: number; max?: number; label: string; description: string }
export interface SettingsView { definitions: SettingDef[]; values: Record<string, boolean | number> }
export const getAffairsSettings = () => get<SettingsView>('/affairs/settings');
export const updateAffairsSettings = (values: Record<string, boolean | number>) => patch<SettingsView>('/affairs/settings', { values });
export const getMyAffairsConfig = () => get<{ onlineSubmissionEnabled: boolean; maxAttachmentMb: number }>('/affairs/my/config');

// who am I / notifications
export interface AffairsMe { role: string; staffId: string | null; isStaff: boolean; isManager: boolean; canManage: boolean }
export interface NotificationItem { id: string; kind: string; title: string; body: string | null; requestId: string | null; link?: string | null; level?: string | null; isRead: boolean; createdAt: string }
export const getAffairsMe = () => get<AffairsMe>('/affairs/me');
export const getNotifications = (unreadOnly: boolean, page: number) => get<{ items: NotificationItem[]; hasMore: boolean; page: number; unread: number }>('/affairs/notifications', { unread: unreadOnly ? 'true' : undefined, page });
export interface NotificationLogFilters { read?: boolean; unread?: boolean; group?: string; from?: string; to?: string; pageSize?: number }
export const getNotificationLog = (page: number, f: NotificationLogFilters = {}) => get<{ items: NotificationItem[]; hasMore: boolean; page: number; pageSize: number; total: number; unread: number }>('/affairs/notifications', { page, unread: f.unread ? 'true' : undefined, read: f.read ? 'read' : undefined, group: f.group || undefined, from: f.from || undefined, to: f.to || undefined, pageSize: f.pageSize });
export const getUnreadCount = () => get<{ unread: number }>('/affairs/notifications/unread-count');
export const markNotificationRead = (id: string) => post<{ unread: number }>(`/affairs/notifications/${id}/read`, {});
export const markAllNotificationsRead = () => post<{ unread: number }>('/affairs/notifications/read-all', {});

// كليات لمرشّحات التقارير (من مسارات الشؤون، فلا يحتاج الموظف صلاحية على الهيكل الأكاديمي).
export async function getAffairsCollegeOptions() {
  const response = await apiClient.get<Array<{ id: string; nameAr: string }>>('/affairs/lookups/colleges');
  return response.data;
}

export const getAffairsAdvisorOptions = async (collegeId: string) => (await apiClient.get<Array<{ id: string; name: string }>>('/affairs/lookups/advisors', { params: { collegeId } })).data;
export const setDelayReason = (requestId: string, reason: string) => post<{ delayReason: string; delayReasonAt: string }>(`/affairs/requests/${requestId}/delay-reason`, { reason });
export const getStuckRequests = async () => (await apiClient.get<{ total: number; withoutReason: number; items: StuckItem[] }>('/affairs/stuck')).data;
