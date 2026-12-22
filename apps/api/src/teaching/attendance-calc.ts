export type Mark = 'PRESENT' | 'LATE' | 'ABSENT' | 'EXCUSED';
export interface Tally { held: number; present: number; late: number; absent: number; excused: number; percent: number | null }

// نسبة الغياب = المحاضرات التي غابها بلا عذر ÷ المحاضرات المسجَّل حضوره فيها. الغياب بعذر لا يُحتسب، والتأخر يُعدّ حضوراً.
export function tally(marks: Mark[]): Tally {
  const n = (m: Mark) => marks.filter((x) => x === m).length;
  const held = marks.length; const absent = n('ABSENT');
  return { held, present: n('PRESENT'), late: n('LATE'), absent, excused: n('EXCUSED'), percent: held ? Math.round((absent / held) * 10000) / 100 : null };
}

export const HHMM = /^([01]\d|2[0-3]):[0-5]\d$/;
export const overlaps = (a: { startTime: string; endTime: string }, b: { startTime: string; endTime: string }) => a.startTime < b.endTime && b.startTime < a.endTime;
// تاريخ اليوم بتوقيت دمشق (الخادم يعمل بتوقيت عالمي).
export const localToday = (now = new Date()) => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Damascus' }).format(now);
