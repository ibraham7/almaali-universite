import { tr } from './i18n';
import { apiClient } from '../../api/client';
import type { Hit, Tint } from '../hr-admin/hrApi';

export interface Unit { id: string; name: string; moduleKey: string | null; collegeId: string | null; isActive: boolean; assessments: number; source: string | null; officerId: string | null; officer: string | null; managerId: string | null; manager: string | null }
export interface Metric { key: string; label: string; suffix: string; for: 'MODULE' | 'COLLEGE' }
export interface Options { keys: string[]; today: string; units: Unit[]; colleges: Array<{ id: string; nameAr: string }>; modules: Array<{ key: string; label: string }>; metrics: Metric[] }
export interface Standard { id: string; parentId: string | null; level: number; code: string; title: string; description: string | null; evidence: string | null; evidenceRequired: boolean; metric: string | null; weight: number; isActive: boolean }
export interface Goal { id: string; kind: string; parentId: string | null; unitId: string | null; unit: string | null; title: string; description: string | null; startsOn: string; endsOn: string; status: string; percent: number | null }
export interface Reading { id: string; month: string; value: number; note: string | null; auto: boolean; by: string | null }
export interface Kpi { id: string; goalId: string | null; unitId: string | null; unit: string | null; title: string; suffix: string | null; direction: string; baseline: number | null; target: number; metric: string | null; metricLabel: string | null; isActive: boolean; value: number | null; month: string | null; percent: number | null; state: string; readings: Reading[] }
export interface Plan { goals: Goal[]; kpis: Kpi[] }
export interface CycleHead { id: string; number: string; title: string; coverage: string; kind: string; reason: string | null; periodFrom: string; periodTo: string; dueOn: string; status: string; unitIds: string[]; standardIds: string[]; createdBy: string | null; launchedOn: string | null; closedOn: string | null; closeNote: string | null }
export interface CycleRow extends CycleHead { requirements: number; units: number; approved: number; late: number; score: number | null }
export interface CycleUnit { id: string; unit: string; officer: string | null; manager: string | null; status: string; dueOn: string; originalDueOn: string; late: boolean; onTime: boolean | null; extensions: number; ready: number; score: number | null }
export interface Cycle extends CycleHead { requirements: Array<{ id: string }>; rows: CycleUnit[] }
export interface DocChip { id: string; number?: string; title: string; status: string; version?: number }
export interface Item { id: string; code: string; standard: string; axis: string; title: string; evidence: string | null; evidenceRequired: boolean; weight: number; metric: { label: string; suffix: string; empty?: string | null; value: number | null } | null; text: string | null; selfRating: string | null; rating: string | null; reviewNote: string | null; docs: DocChip[]; missing: string | null }
export interface Assessment {
  id: string; cycle: { id: string; number: string; title: string; status: string; periodFrom: string; periodTo: string }; unit: string; officer: string | null; manager: string | null; side: string | null; status: string; dueOn: string; originalDueOn: string; late: boolean; note: string | null; score: number | null; draftScore: number | null;
  submittedOn: string | null; reviewedBy: string | null; reviewedOn: string | null; approvedBy: string | null; approvedOn: string | null; noApprover: boolean; data: Array<{ key: string; label: string; suffix: string; empty?: string | null; value: number | null }>; extensions: Array<{ id: string; from: string; to: string; reason: string; by: string | null; on: string; overdue: boolean }>; items: Item[];
  can: { edit: boolean; manager: boolean; rate: boolean; approve: boolean; unreview: boolean; extend: boolean; ownReview: boolean };
}
export interface DocRow { id: string; number: string; title: string; category: string; unit: string | null; requirement: string | null; status: string; version: number; versionId: string | null; fileName: string; by: string | null; on: string | null }
export interface DocVersion { id: string; version: number; fileName: string; sizeBytes: number; note: string | null; status: string; by: string | null; on: string; reviewedBy: string | null; reviewedOn: string | null; approvedBy: string | null; approvedOn: string | null; decisionNote: string | null }
export interface DocDetail { id: string; number: string; title: string; category: string; unit: string | null; status: string; versions: DocVersion[]; can: { version: boolean; remove: boolean; review: boolean; approve: boolean } }
export interface Action { id: string; title: string; ownerId: string | null; owner: string | null; dueOn: string; status: string; progress: number; late: boolean; result: string | null; doneOn: string | null; verifiedBy: string | null; verifiedOn: string | null; verifyNote: string | null; docs: DocChip[]; can: { edit: boolean; progress: boolean; verify: boolean } }
export interface Finding { id: string; number: string; unitId: string; unit: string; kind: string; severity: string; title: string; description: string | null; status: string; by: string | null; on: string; closedOn: string | null; assessmentId: string | null; can: { edit: boolean; plan: boolean; close: boolean }; actions: Action[] }
export interface Mine { units: Array<{ id: string; name: string; side: string }>; findings: Finding[]; assessments: Array<{ id: string; unit: string; side: string; number: string; title: string; live: boolean; status: string; dueOn: string; late: boolean; score: number | null }> }
export interface PagedRows<T> { total: number; page: number; pages: number; rows: T[] }

type Map = Record<string, [string, Tint]>;
export const RATING: Map = { MET: [tr('met'), 'success'], PARTIAL: [tr('partlyMet'), 'warning'], NOT_MET: [tr('notMet'), 'error'], NA: [tr('notApplicable'), 'default'] };
export const RATINGS = Object.entries(RATING).map(([k, [l]]) => [k, l] as [string, string]);
export const CYCLE_STATUS: Map = { DRAFT: [tr('draft'), 'default'], LAUNCHED: [tr('current'), 'info'], CLOSED: [tr('closed4'), 'success'] };
export const KIND: Record<string, string> = { PERIODIC: tr('periodic'), EXCEPTIONAL: tr('exceptional') };
export const COVERAGE: Record<string, string> = { FULL: tr('full'), CUSTOM: tr('custom') };
export const STATE: Map = { OPEN: [tr('beingCompleted'), 'default'], UNIT_REVIEW: [tr('withTheUnitManager'), 'info'], SUBMITTED: [tr('underReviewByTheOffice'), 'warning'], RETURNED: [tr('returnedToCompleteWhatIsMissing'), 'error'], REVIEWED: [tr('waitingForApproval'), 'warning'], APPROVED: [tr('approved2'), 'success'] };
export const DOC_STATE: Map = { PENDING: [tr('waitingForReview'), 'warning'], REVIEWED: [tr('reviewed2'), 'info'], APPROVED: [tr('approved3'), 'success'], REJECTED: [tr('rejected'), 'error'], SUPERSEDED: [tr('replacedByANewerVersion'), 'default'] };
// 2026-11 ← 11/2026
export const showMonth = (m: string) => m.split('-').reverse().map(Number).join('/');
export const DOC_CATEGORY: Record<string, string> = { POLICY: tr('policiesAndRegulations'), PLAN: tr('plans'), REPORT: tr('reports2'), MINUTES: tr('minutesAndDecisions'), STATS: tr('statisticsAndData'), EVIDENCE: tr('implementationEvidence'), OTHER: tr('other') };
export const SEVERITY: Map = { HIGH: [tr('high2'), 'error'], MEDIUM: [tr('medium'), 'warning'], LOW: [tr('low'), 'default'] };
export const FINDING_KIND: Record<string, string> = { GAP: tr('gap'), OBSERVATION: tr('note2') };
export const ACTION_STATE: Map = { PLANNED: [tr('notStarted'), 'default'], IN_PROGRESS: [tr('inProgress'), 'info'], DONE: [tr('waitingForVerification'), 'warning'], EFFECTIVE: [tr('active'), 'success'], INEFFECTIVE: [tr('notEffective'), 'error'] };
export const KPI_STATE: Map = { ACHIEVED: [tr('achieved3'), 'success'], NEAR: [tr('closeToTheTarget'), 'warning'], BEHIND: [tr('belowTheTarget'), 'error'], NONE: [tr('notMeasured'), 'default'] };
export const GOAL_STATE: Map = { ACTIVE: [tr('inProgress2'), 'info'], DONE: [tr('completed4'), 'success'], STOPPED: [tr('stopped2'), 'default'] };
export const COMPLAINT_KIND: Record<string, string> = { COMPLAINT: tr('complaint'), SUGGESTION: tr('suggestion') };
export const COMPLAINT_CATEGORY: Record<string, string> = { ACADEMIC: tr('teachingAndCourses'), EXAMS: tr('examsAndResults'), ADMIN: tr('administrativeServices'), FINANCE: tr('financialMatters'), FACILITIES: tr('buildingsAndFacilities'), CONDUCT: tr('conductAndTreatment'), OTHER: tr('other') };
export const COMPLAINT_STATE: Map = { NEW: [tr('new2'), 'warning'], IN_REVIEW: [tr('inProgress3'), 'info'], REFERRED: [tr('referredToTheUnit'), 'info'], ANSWERED: [tr('answered'), 'success'], CLOSED: [tr('closed4'), 'default'] };
export const PRIORITY: Map = { HIGH: [tr('urgent'), 'error'], NORMAL: [tr('normal'), 'default'], LOW: [tr('low'), 'default'] };

export const pairs = (m: Record<string, string> | Map) => Object.entries(m).map(([k, v]) => [k, Array.isArray(v) ? v[0] : v] as [string, string]);
export const unitPairs = (o: Options, all = false) => o.units.filter((u) => all || u.isActive).map((u) => [u.id, u.name] as [string, string]);
const nf = new Intl.NumberFormat('en-US', { maximumFractionDigits: 2 });
export const val = (v: number | null | undefined, suffix?: string | null) => (v === null || v === undefined ? tr('notEnoughData') : `${nf.format(v)}${suffix ? (suffix === '%' ? '%' : ` ${suffix}`) : ''}`);
export const pct = (v: number | null | undefined) => (v === null || v === undefined ? '—' : `${nf.format(v)}%`);
export const findPeople = async (q: string): Promise<Hit[]> => (await apiClient.get<Hit[]>('/quality/people', { params: { q } })).data;
export const uploadDoc = async (url: string, file: File, fields: Record<string, string | null | undefined>) => { const form = new FormData(); Object.entries(fields).forEach(([k, v]) => { if (v) form.append(k, v); }); form.append('file', file); return (await apiClient.post<{ id: string }>(url, form, { headers: { 'Content-Type': 'multipart/form-data' } })).data; };
export const FILE_TYPES = '.pdf,.png,.jpg,.jpeg,.webp,.docx,.xlsx';
