import { useCallback, useEffect, useState } from 'react';
import { apiClient } from '../../api/client';
import { accessError } from '../../api/access';

/* ---------- الأنواع ---------- */
export type Values = Record<string, unknown>;
export interface Lookup { id: string; kind: string; nameAr: string; meta: Record<string, unknown>; isActive: boolean; position: number }
export interface MetaField { key: string; label: string; options?: Record<string, string>; number?: boolean; bool?: boolean }
export interface HrOptions {
  lookups: Lookup[]; colleges: Array<{ id: string; nameAr: string }>; departments: Array<{ id: string; nameAr: string; collegeId: string }>; schedules: Array<{ id: string; nameAr: string }>;
  leaveTypes: Array<{ id: string; nameAr: string; unit: string }>; terms: Array<{ id: string; nameAr: string; yearLabel: string; status: string }>; categories: Record<string, string>; recordKinds: Record<string, string>;
  kinds: Array<{ kind: string; label: string; one: string; meta: MetaField[] }>;
}
export interface EmployeeRow { id: string; number: string; fullName: string; category: string; classification: string | null; jobTitle: string | null; rank: string | null; status: string | null; effect: string; college: string | null; department: string | null; unit: string | null; phone: string | null; hireDate: string | null; account: 'ACTIVE' | 'STOPPED' | 'NONE' }
export interface Paged<T> { total: number; page: number; pages: number; rows: T[] }
export interface Qualification { id: string; degreeId: string | null; degree: string | null; title: string; generalSpecialty: string | null; fineSpecialty: string | null; institution: string | null; country: string | null; grantedAt: string | null; grade: string | null; note: string | null }
export interface CareerRecord { id: string; kind: string; kindLabel: string; title: string; organization: string | null; fromDate: string | null; toDate: string | null; details: string | null }
export interface Profile {
  id: string; number: string; fullName: string; category: string; gender: string | null; userId: string | null; teacherId: string | null; managerId: string | null; effect: string; teamCount: number;
  birthDate: string | null; hireDate: string | null; startDate: string | null; endDate: string | null; quotaHours: number | null; generalSpecialty: string | null; fineSpecialty: string | null;
  names: { classification: string | null; jobTitle: string | null; rank: string | null; status: string | null; unit: string | null };
  college: { nameAr: string } | null; department: { nameAr: string } | null; manager: { id: string; fullName: string } | null; schedule: { nameAr: string } | null;
  user: { id: string; username: string | null; email: string; displayName: string | null; status: string; lastLoginAt: string | null; role: { name: string } } | null; teacher: { id: string; name: string } | null;
  qualifications: Qualification[]; records: CareerRecord[]; [key: string]: unknown;
}
export interface Change { label: string; from: string; to: string }
export interface DecisionRow { id: string; employeeId: string; employee: string; employeeNumber: string; type: string; number: string | null; decidedAt: string; effectiveAt: string; pending: boolean; cancelled: boolean; cancelledBy: string | null; note: string | null; by: string | null; changes: Change[] }
export interface ContractRow { id: string; number: string; employeeId: string; employee: string; employeeNumber: string; typeId: string; type: string; statusId: string; status: string; startDate: string; endDate: string | null; weeklyHours: number | null; alertDays: number; note: string | null; renewalNumber: string | null; renewedFrom: string | null; state: string; daysLeft: number | null }
export interface LoadRow { employeeId: string; number: string; fullName: string; rank: string | null; college: string | null; department: string | null; linked: boolean; quota: number | null; quotaSource: string | null; total: number; timetableHours: number; state: string; diff: number;
  sections: Array<{ id: string; title: string; hours: number; auto: number; basis: string; shared: boolean; overridden: boolean }>; manual: Array<{ id: string; title: string; type: string | null; typeId: string | null; hours: number; note: string | null; fromTimetable: boolean }> }
export interface LoadView { term: { id: string; nameAr: string; yearLabel: string; linkedSemesters: number } | null; timetable: { label: string } | null; rows: LoadRow[]; withoutFile: string[] }
export interface LeaveRow { id: string; number: string; employeeId: string; employee: string; employeeNumber: string; typeId: string; type: string; unit: string; requiresAttachment: boolean; from: string; to: string; fromTime: string | null; toTime: string | null; amount: number; reason: string | null; status: string;
  steps: Array<{ label: string; status: string; by: string | null; note: string | null; current: boolean }>; history: Array<{ at: string; by: string; action: string; note?: string | null }>; createdAt: string; createdBy: string | null; files: number; canDecide: boolean }
export interface BalanceRow { typeId: string; type: string; unit: string; granted: number | null; carried: number; taken: number; pending: number; remaining: number | null; custom: boolean }
export interface LeaveType { id: string; nameAr: string; unit: string; annualBalance: number | null; maxPerRequest: number | null; maxTimesPerYear: number | null; minServiceMonths: number; maxCarryOver: number; payPercent: number; countHolidays: boolean; requiresAttachment: boolean; category: string | null; gender: string | null; conditions: string | null; isActive: boolean; approvalPath: string[]; path: Array<{ key: string; label: string }> }
export interface DayCell { date: string; checkIn: string | null; checkOut: string | null; absent: boolean; excused: boolean; source: string | null; note: string | null; state: string; workedMinutes: number; lateMinutes: number; earlyMinutes: number; extraMinutes: number }
export interface DayRow extends DayCell { employeeId: string; number: string; fullName: string; place: string | null; schedule: string | null }
export interface MonthRow { employeeId: string; number: string; fullName: string; place: string | null; present: number; late: number; incomplete: number; absent: number; excused: number; leave: number; missing: number; workedHours: number; requiredHours: number; extraHours: number; lateMinutes: number; earlyMinutes: number; days?: DayCell[] }
export interface PayItem { id: string; type: string; effect: 'ADD' | 'DEDUCT'; mode: string; value: number; fromMonth: string; toMonth: string | null; note: string | null; current: boolean }
export interface SalaryRow { employeeId: string; number: string; fullName: string; category: string; jobTitle: string | null; status: string | null; basic: number | null; allowances: number | null; taxRate: number | null; isActive: boolean; items: PayItem[] }
export interface PayDetail { name: string; amount: number; effect: string }
export interface PayPreview { month: string; run: string | null; rows: Array<{ employeeId: string; number: string; fullName: string; skip: string | null; calc: { basic: number; allowances: number; tax: number; deductions: number; uncollected: number; net: number; details: PayDetail[] } | null }>; totals: { basic: number; allowances: number; tax: number; deductions: number; net: number } }
export interface Slip { month: string; basic: number; allowances: number; tax: number; advanceRecovery: number; otherDeductions: number; net: number; details: PayDetail[] }
export interface PayRules { monthDays: number; absenceDayPercent: number; deductAbsence: boolean; deductUnpaidLeave: boolean; deductLate: boolean; prorate: boolean }
export interface Schedule { id: string; nameAr: string; days: Array<{ day: number; start: string; end: string }>; graceMinutes: number; appliesTo: string[]; isDefault: boolean; isActive: boolean; _count: { employees: number } }
export interface HolidayList { own: Array<{ id: string; nameAr: string; from: string; to: string }>; calendar: Array<{ id: string; nameAr: string; from: string; to: string }> }
export interface AuditView extends Paged<{ id: string; at: string; by: string; summary: string; changes: Change[]; action: string }> { total: number }
export interface FileMeta { id: string; fileName: string; sizeBytes: number; uploadedByName: string | null; createdAt: string }
type Count = Array<{ label: string; value: number }>;
export interface Report {
  from: string; to: string; totals: Record<'all' | 'academic' | 'admin' | 'ended' | 'active' | 'noAccount' | 'onLeave' | 'pendingLeaves' | 'expiring' | 'expired', number>;
  byClassification: Count; byStatus: Count; byJobTitle: Count; byRank: Count; byCollege: Count; byDepartment: Count; byUnit: Count; contracts: Count; contractTypes: Count; decisions: Count;
  expiring: Array<{ employee: string; number: string; endDate: string | null; daysLeft: number | null }>; started: number; renewals: number;
  leaves: Array<{ type: string; unit: string; count: number; amount: number }>; onLeave: Array<{ employee: string; type: string; to: string }>;
  load: { term: LoadView['term']; rows: Array<{ fullName: string; college: string | null; quota: number | null; total: number; diff: number; state: string }>; over: number; under: number; full: number; noQuota: number; hours: number };
  attendance: { month: string; present: number; late: number; absent: number; leave: number; workedHours: number; rows: Array<{ fullName: string; present: number; late: number; lateMinutes: number; absent: number; leave: number; workedHours: number; requiredHours: number }> };
}

/* ---------- الطلبات ---------- */
export const query = (o: Record<string, string | number | null | undefined>) => { const p = new URLSearchParams(); Object.entries(o).forEach(([k, v]) => { if (v !== null && v !== undefined && v !== '') p.set(k, String(v)); }); const s = p.toString(); return s ? `?${s}` : ''; };
export const send = async <T = unknown>(method: 'post' | 'put' | 'patch' | 'delete', url: string, data?: unknown): Promise<T> => (await apiClient.request<T>({ method, url: `/hr${url}`, data })).data;
export const uploadTo = async <T = unknown>(url: string, file: File): Promise<T> => { const f = new FormData(); f.append('file', file); return (await apiClient.post<T>(`/hr${url}`, f, { headers: { 'Content-Type': 'multipart/form-data' } })).data; };
export async function downloadFile(f: FileMeta) {
  const r = await apiClient.get<Blob>(`/hr/files/download/${f.id}`, { responseType: 'blob' }); const url = URL.createObjectURL(r.data);
  const a = document.createElement('a'); a.href = url; a.download = f.fileName; a.click(); setTimeout(() => URL.revokeObjectURL(url), 10_000);
}
// جلب عنوان من واجهة الموارد البشرية؛ null = لا تجلب. تبقى البيانات السابقة ظاهرة أثناء التحديث.
export function useGet<T>(url: string | null) {
  const [state, setState] = useState<{ url: string; data: T | null; err: string } | null>(null); const [tick, setTick] = useState(0);
  useEffect(() => {
    if (!url) return; let alive = true;
    apiClient.get<T>(`/hr${url}`).then((r) => { if (alive) setState({ url, data: r.data, err: '' }); }).catch((e) => { if (alive) setState({ url, data: null, err: accessError(e) }); });
    return () => { alive = false; };
  }, [url, tick]);
  const reload = useCallback(() => setTick((n) => n + 1), []);
  return { data: url ? state?.data ?? null : null, err: state?.url === url ? state?.err ?? '' : '', loading: Boolean(url) && state?.url !== url, reload };
}

// بحث عن الموظفين لحقول الاختيار.
export interface Hit { id: string; name: string; hint?: string | null }
export const findEmployees = async (q: string): Promise<Hit[]> => (await apiClient.get<Paged<EmployeeRow>>(`/hr/employees${query({ search: q })}`)).data.rows.map((e) => ({ id: e.id, name: e.fullName, hint: [e.number, e.jobTitle ?? e.classification, e.department ?? e.college ?? e.unit].filter(Boolean).join(' — ') }));

/* ---------- التسميات ---------- */
export type Tint = 'default' | 'success' | 'warning' | 'error' | 'info';
export const CATEGORY: Record<string, string> = { ACADEMIC: 'أكاديمي', ADMIN: 'إداري' };
export const EFFECT_TINT: Record<string, Tint> = { ACTIVE: 'success', SUSPENDED: 'warning', ENDED: 'default' };
export const LEAVE_STATUS: Record<string, [string, Tint]> = { SUBMITTED: ['قيد الاعتماد', 'info'], RETURNED: ['مُعاد للاستكمال', 'warning'], APPROVED: ['معتمد', 'success'], REJECTED: ['مرفوض', 'error'], CANCELLED: ['ملغى', 'default'] };
export const CONTRACT_STATE: Record<string, [string, Tint]> = { ACTIVE: ['ساري', 'success'], EXPIRING: ['ينتهي قريباً', 'warning'], EXPIRED: ['انتهى دون تجديد', 'error'], RENEWED: ['جُدّد', 'info'], CLOSED: ['مغلق', 'default'], DRAFT: ['مسودة', 'default'] };
export const LOAD_STATE: Record<string, [string, Tint]> = { OVER: ['فوق النصاب', 'warning'], UNDER: ['دون النصاب', 'info'], FULL: ['مكتمل', 'success'], NO_QUOTA: ['بلا نصاب محدد', 'default'] };
export const DAY_STATE: Record<string, [string, Tint]> = { PRESENT: ['حاضر', 'success'], LATE: ['متأخر', 'warning'], EARLY: ['خرج مبكراً', 'warning'], LATE_EARLY: ['متأخر وخرج مبكراً', 'warning'], INCOMPLETE: ['بصمة ناقصة', 'info'], ABSENT: ['غائب', 'error'], EXCUSED: ['غياب بعذر', 'info'], LEAVE: ['إجازة', 'info'], HOLIDAY: ['عطلة', 'default'], OFF: ['خارج أيام دوامه', 'default'], NONE: ['لم يُسجَّل', 'default'] };
export const WEEK = ['الأحد', 'الاثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة', 'السبت'];
export const amountText = (n: number, unit: string) => `${n} ${unit === 'HOUR' ? 'ساعة' : 'يوم'}`;
export const periodText = (r: Pick<LeaveRow, 'from' | 'to' | 'fromTime' | 'toTime'>) => (r.fromTime ? `${r.from} (${r.fromTime} – ${r.toTime})` : r.from === r.to ? r.from : `${r.from} – ${r.to}`);
// بعض أسماء الفصول تتضمن السنة أصلاً، فلا تُكرَّر.
export const termName = (t: { nameAr: string; yearLabel: string }) => (t.nameAr.includes(t.yearLabel) ? t.nameAr : `${t.nameAr} ${t.yearLabel}`);
export const fmt = (n: number | null | undefined) => (n === null || n === undefined ? '—' : n.toLocaleString('en-US', { maximumFractionDigits: 2 }));
export const hm = (m: number) => (m ? `${Math.floor(m / 60)}:${String(m % 60).padStart(2, '0')}` : '—');
// السجلات القديمة حُفظت بكلمة «فارغ».
export const changeText = (c: Change) => { const v = (x: string) => (x === 'فارغ' ? 'غير محدد' : x); return `من «${v(c.from)}» إلى «${v(c.to)}»`; };
// الساعات بصيغة ساعة:دقيقة في كل الشاشات (6:20 وليس 6.33).
export const hh = (h: number) => { const m = Math.round(h * 60); return `${Math.floor(m / 60)}:${String(m % 60).padStart(2, '0')}`; };
export const localDay = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
export const active = (o: HrOptions, kind: string, keep?: unknown): Array<[string, string]> => o.lookups.filter((l) => l.kind === kind && (l.isActive || l.id === keep)).map((l) => [l.id, l.nameAr]);
