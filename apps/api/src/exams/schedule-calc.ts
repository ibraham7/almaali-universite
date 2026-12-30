import { tr } from '../i18n/index.js';
// حسابات جدولة الامتحانات (دوال صرفة قابلة للاختبار).
const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;

export const isTime = (v: unknown): v is string => typeof v === 'string' && TIME.test(v);
export const toMinutes = (t: string) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3));

export function validateSlot(start: unknown, end: unknown): string | null {
  if (!isTime(start) || !isTime(end)) return tr('exams:timeFormatHhMmSuchAs09');
  if (toMinutes(end) <= toMinutes(start)) return tr('exams:theEndTimeMustBeAfterThe');
  return null;
}

// تقاطع فترتين في اليوم نفسه (التلامس عند الحدّ ليس تقاطعاً).
export function overlaps(aStart: string, aEnd: string, bStart: string, bEnd: string): boolean {
  return toMinutes(aStart) < toMinutes(bEnd) && toMinutes(bStart) < toMinutes(aEnd);
}

// توزيع الطلاب على القاعات بالتسلسل: كل قاعة حتى سعتها ثم التي تليها، والمقعد يبدأ من 1.
export function allocateSeats(studentKeys: string[], rooms: Array<{ id: string; capacity: number }>): { seats: Array<{ key: string; roomId: string; seat: number }>; shortage: number } {
  const seats: Array<{ key: string; roomId: string; seat: number }> = [];
  let i = 0;
  for (const room of rooms) {
    for (let n = 1; n <= room.capacity && i < studentKeys.length; n += 1, i += 1) seats.push({ key: studentKeys[i], roomId: room.id, seat: n });
  }
  return { seats, shortage: Math.max(0, studentKeys.length - i) };
}

// عدد المراقبين المقترح لقاعة (نسبة مراقب لكل N طالب). النسبة المعتمدة تحدّدها الجامعة؛ هذه قيمة استرشادية فقط.
export const SUGGESTED_STUDENTS_PER_INVIGILATOR = 25;
export function suggestedInvigilators(seated: number, perInvigilator = SUGGESTED_STUDENTS_PER_INVIGILATOR): number {
  return seated <= 0 ? 0 : Math.max(1, Math.ceil(seated / perInvigilator));
}
