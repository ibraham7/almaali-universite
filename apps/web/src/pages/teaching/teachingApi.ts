import type { TimetableEntry } from '../../api/timetable';
import type { Tint } from '../hr-admin/hrApi';
import type { Availability } from '../scheduling/AvailabilityFields';

export interface Tally { held: number; present: number; late: number; absent: number; excused: number; percent: number | null }
export interface SectionRow { id: string; course: string; code: string; sectionNumber: string; teacher: string | null; program: string; semester: string; schedules: Array<{ day: string; startTime: string; endTime: string }>; students: number; lectures: number; lastLecture: string | null }
export interface MyTeaching { teacher: { name: string } | null; termLabel: string | null; entries: TimetableEntry[]; sections: SectionRow[]; canRecord: boolean; canWatch: boolean }
export interface RosterRow extends Tally { itemId: string; universityId: string; name: string }
export interface HistoryRow extends Tally { id: string; date: string; startTime: string; endTime: string; topic: string | null; by: string | null }
export interface SectionView extends SectionRow { canWrite: boolean; locked: boolean; today: string; roster: RosterRow[]; history: HistoryRow[] }
export interface LectureView { id: string; date: string; startTime: string; endTime: string; topic: string | null; marks: Record<string, string> }
export interface MyAvailability { teacher: { name: string } | null; saved: (Availability & { note: string | null; byTeacher: boolean; updatedAt: string }) | null }
export interface MyAttendance extends Tally { id: string; course: string; code: string; sectionNumber: string; teacher: string | null; semester: string; lectures: Array<{ date: string; startTime: string; endTime: string; topic: string | null; status: string }> }

export const MARKS: Record<string, [string, Tint]> = { PRESENT: ['حاضر', 'success'], LATE: ['متأخر', 'warning'], ABSENT: ['غائب', 'error'], EXCUSED: ['غياب بعذر', 'info'] };
export const pct = (t: Tally) => (t.percent === null ? '—' : `${t.percent}% (${t.absent} من ${t.held})`);
export const NOT_LINKED = 'حسابك غير مربوط باسمك كمدرّس بعد، فلا يمكن عرض جدولك وشعبك. اطلب من موظف الامتحانات أو مدير النظام الربط من «كشوف العلامات» ← «ربط الأساتذة».';
