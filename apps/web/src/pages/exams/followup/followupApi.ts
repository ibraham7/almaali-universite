import { apiClient } from '../../../api/client';
import type { Tint } from '../../hr-admin/hrApi';

export const BASE = '/exam-followup';
export const LETTER_PERMS = { view: 'results.exam_letters.view', create: 'results.exam_letters.create', receive: 'results.exam_letters.approve', template: 'results.exam_letters.manage' };
export interface GateContext { perms: Set<string> | null; admin: boolean }
export interface Term { id: string; yearLabel: string; label: string; current: boolean; locked: boolean }

export interface Candidate { key: string; teacherKey: string; teacher: string; course: string; code: string | null; college: string | null; collegeId: string | null; specialty: string | null; year: number | null; track: string | null; letter: number | null }
export interface LetterCourse { name: string; code: string | null; specialty: string | null; year: number | null; track: string | null }
export type LetterStatus = 'ISSUED' | 'SENT' | 'RECEIVED' | 'CANCELLED';
export interface ExamLetter {
  id: string; termId: string; termName: string; yearLabel: string; number: number; teacherName: string; collegeId: string | null; collegeName: string | null; courses: LetterCourse[]; dueDate: string; starter: boolean; status: LetterStatus; onPaper: boolean;
  issuedAt: string; issuedByName: string | null; sentAt: string | null; sentByName: string | null; receivedAt: string | null; receivedByName: string | null; cancelledAt: string | null; cancelledByName: string | null; cancelReason: string | null;
  forms: { done: number; total: number }; canCreate: boolean; canReceive: boolean;
}
export const LETTER_STATUS: Record<string, [string, Tint]> = { ISSUED: ['صدر ولم يُرسل', 'default'], SENT: ['أُرسل للعمادة', 'info'], RECEIVED: ['استلمته العمادة', 'success'], CANCELLED: ['ملغى', 'error'] };

export type StepState = 'SKIPPED' | 'NO_DATE' | 'WAITING' | 'LATE' | 'DONE' | 'DONE_LATE';
export type TrackState = 'NO_DATE' | 'WAITING' | 'FOLLOW' | 'LATE' | 'DONE' | 'DONE_LATE';
export interface Step { kind: string; dueDate: string | null; doneDate: string | null; skipped: boolean; note: string | null; state: StepState; lateDays: number }
export interface StepDef { key: string; label: string; party: string }
export interface Track { id: string; termId: string; term: string; collegeId: string | null; collegeName: string | null; specialty: string | null; yearLevel: number | null; studyTrack: string | null; teacherName: string; courseName: string; courseCode: string | null; letter: number | null; steps: Step[]; state: TrackState; lateDays: number; canUpdate: boolean }
export interface TrackList { steps: StepDef[]; canImport: boolean; today: string; rows: Track[] }
export interface TrackHistory { appeals: { total: number; open: number }; linked: boolean; logs: Array<{ id: string; step: string; field: string; oldValue: string | null; newValue: string | null; reason: string | null; byName: string | null; createdAt: string }> }
export interface Rate { label: string; total: number; onTime: number; doneLate: number; overdue: number; waiting: number; rate: number | null; avgLate: number | null }
export interface Report {
  total: Rate & { tracks: number }; tracks: Record<TrackState, number>; byStep: Rate[]; byParty: Rate[]; byCollege: Rate[]; byTeacher: Rate[]; byCourse: Rate[]; byTerm: Rate[];
  overdue: Array<{ id: string; college: string | null; specialty: string | null; teacher: string; course: string; step: string; party: string; dueDate: string; lateDays: number }>;
  appeals: { total: number; open: number; rows: Array<{ course: string; total: number; open: number }> };
}

const YEARS = ['', 'الأولى', 'الثانية', 'الثالثة', 'الرابعة', 'الخامسة', 'السادسة'];
export const yearName = (y: number | null) => (y ? YEARS[y] ?? String(y) : '—');
export const dmy = (s: string | null) => (s ? s.slice(0, 10).split('-').reverse().join('/') : '—');
export const days = (n: number) => (n === 1 ? 'يوم واحد' : n === 2 ? 'يومان' : n <= 10 ? `${n} أيام` : `${n} يوماً`);
export const stateText = (t: { state: TrackState; lateDays: number }) => ({ NO_DATE: 'بلا مواعيد', WAITING: 'لم يحن موعدها', FOLLOW: 'قيد المتابعة', DONE: 'منجزة في الموعد', LATE: `متأخرة (${days(t.lateDays)})`, DONE_LATE: `أُنجزت بتأخير (${days(t.lateDays)})` })[t.state];
export const stepText = (s: Step) => ({ SKIPPED: 'غير مطلوبة', NO_DATE: 'بلا موعد', WAITING: 'لم يحن موعدها', DONE: 'تمت في الموعد', LATE: `متأخرة ${days(s.lateDays)}`, DONE_LATE: `تمت بتأخير ${days(s.lateDays)}` })[s.state];

// عند طلب ملف، يصل نص الخطأ من الخادم كملف أيضاً؛ نقرؤه ليظهر السبب الحقيقي للمستخدم.
export async function fetchFile(method: 'get' | 'post', url: string, data?: unknown): Promise<Blob> {
  try { return (await apiClient.request<Blob>({ method, url: `${BASE}${url}`, data, responseType: 'blob' })).data; }
  catch (e) { const r = (e as { response?: { data?: unknown } }).response; if (r?.data instanceof Blob) { try { r.data = JSON.parse(await r.data.text()); } catch { r.data = undefined; } } throw e; }
}
export function saveBlob(blob: Blob, name: string) { const url = URL.createObjectURL(blob); const a = document.createElement('a'); a.href = url; a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(url), 10_000); }
