import { tr, trTerm } from '../i18n/index.js';
// تحليل ملف «البرنامج الفصلي» (Excel) إلى محاضرات. دوال نقية بلا اتصال بقاعدة البيانات.
// بنية الملف: كتل متتابعة؛ كل كتلة تبدأ بثلاثة صفوف عناوين (اليوم / رقم المحاضرة / التوقيت) ثم صفوف «السنة» وكل سنة ثلاثة صفوف (اسم المحاضرة / المحاضر / القاعة).

export interface ParsedLecture {
  groupLabel: string;
  yearLevel: number;
  track: string | null;
  courseName: string;
  teacherNames: string[];
  teacherKeys: string[];
  roomName: string | null;
  day: string;
  slot: number;
  startTime: string;
  endTime: string;
  sourceRow: number;
}
export interface ParseWarning { row: number; message: string }
export interface ParsedTimetable { lectures: ParsedLecture[]; warnings: ParseWarning[]; slotTimes: Array<{ groupLabel: string; day: string; slot: number; startTime: string; endTime: string; raw: string }> }

export const norm = (value: unknown) => String(value ?? '').toLowerCase().replace(/[ً-ٟـ]/g, '').replace(/[أإآ]/g, 'ا').replace(/ى/g, 'ي').replace(/ة/g, 'ه').replace(/[^\p{L}\p{N}\s]/gu, ' ').replace(/\s+/g, ' ').trim();
const clean = (value: unknown) => String(value ?? '').replace(/[\u200e\u200f\u202a-\u202e]/g, '').replace(/\s+/g, ' ').trim();

const ORDINALS: Array<[RegExp, number]> = [[/الاولى|الأولى/, 1], [/الثانيه|الثانية/, 2], [/الثالثه|الثالثة/, 3], [/الرابعه|الرابعة/, 4], [/الخامسه|الخامسة/, 5]];
export function parseYear(label: string): { level: number; track: string | null } | null {
  const text = clean(label);
  if (!text.startsWith('السنة') && !text.startsWith('السنه')) return null;
  const hit = ORDINALS.find(([re]) => re.test(text));
  if (!hit) return null;
  const rest = clean(text.replace(/^السن[ةه]\s+\S+/, ''));
  return { level: hit[1], track: rest || null };
}

// «09:40 - 8:00» (النهاية أولاً) أو «08,00 - 10,00» أو «1:00 - 11:300» (خطأ كتابي): نستخرج وقتين ونرتبهما؛ الساعات 1–7 مساءً.
export function parseTimeRange(raw: string): { start: string; end: string } | null {
  const text = String(raw ?? '').replace(/,/g, ':').replace(/\./g, ':');
  const found = [...text.matchAll(/(\d{1,2})\s*:\s*(\d{1,3})/g)];
  if (found.length < 2) return null;
  const toMinutes = (hours: string, minutes: string, pm = true) => {
    let h = Number(hours);
    const m = Number(minutes.length > 2 ? minutes.slice(0, 2) : minutes);
    if (m > 59 || h > 23) return null;
    if (pm && h >= 1 && h <= 7) h += 12;
    return h * 60 + m;
  };
  let a = toMinutes(found[0][1], found[0][2]);
  let b = toMinutes(found[1][1], found[1][2]);
  // «7:30 - 9:00» صباحاً: تحويل 7 إلى مساءً يعطي محاضرة من 9:00 إلى 19:30، فإن طالت المدة بشكل غير معقول نقرأ الساعات كما كُتبت.
  if (a !== null && b !== null && Math.abs(a - b) > MAX_LECTURE_MINUTES) {
    const a2 = toMinutes(found[0][1], found[0][2], false), b2 = toMinutes(found[1][1], found[1][2], false);
    if (a2 !== null && b2 !== null && a2 !== b2 && Math.abs(a2 - b2) <= MAX_LECTURE_MINUTES) { a = a2; b = b2; }
  }
  if (a === null || b === null || a === b) return null;
  return { start: fmtMinutes(Math.min(a, b)), end: fmtMinutes(Math.max(a, b)) };
}

const MAX_LECTURE_MINUTES = 300;
const fmtMinutes = (value: number) => `${String(Math.floor(value / 60)).padStart(2, '0')}:${String(value % 60).padStart(2, '0')}`;
const toMin = (t: string) => { const m = /^(\d{1,2}):(\d{2})$/.exec(t.trim()); return m ? Number(m[1]) * 60 + Number(m[2]) : null; };
// إصلاح توقيت محفوظ بقراءة قديمة خاطئة (مثل 09:00–19:30 والمقصود 07:30–09:00).
export function repairTimeRange(start: string, end: string): { start: string; end: string } {
  const s = toMin(start), e = toMin(end);
  if (s === null || e === null || e - s <= MAX_LECTURE_MINUTES || e < 13 * 60) return { start, end };
  const early = e - 12 * 60;
  return early < s && s - early <= MAX_LECTURE_MINUTES ? { start: fmtMinutes(early), end: start } : { start, end };
}

const DAYS = ['السبت', 'الأحد', 'الاثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة'];
export function normalizeDay(raw: string): string | null {
  const key = norm(raw);
  return DAYS.find((day) => norm(day) === key) ?? null;
}

export function normalizeRoom(raw: unknown): { room: string | null; warning?: string } {
  const text = clean(raw);
  if (!text || text === '0') return { room: null };
  if (/^\d+(\.0+)?$/.test(text)) {
    const number = Number(text);
    if (number >= 1 && number <= 99) return { room: `قاعة ${number}` };
    return { room: null, warning: tr('academic:theRoomValueTextIsNotValid', { text }) };
  }
  return { room: text.replace(/^قاعة\s*/, 'قاعة ') };
}

// الألقاب تُزال فقط إذا تلتها نقطة أو مسافة، كي لا يُقصّ أول حرف من اسم يبدأ بـ د/م/أ (مثل «دانا» و«ميران»).
const TITLE = /^(?:(?:أ\s*\.?\s*د|ا\s*\.?\s*د|د|أ|ا|م)(?:\s*\.\s*|\s+)|(?:الدكتور|الدكتورة|الأستاذ|الاستاذ|الأستاذة|الاستاذة|المهندس|المهندسة)\s+)+/;
export const teacherKey = (name: string) => norm(clean(name).replace(/\s*-\s*عملي\s*$/, '').replace(TITLE, ''));
export function splitTeachers(raw: unknown): string[] {
  return clean(raw).split(/\s+-\s+|،|\/|\n/).map((part) => part.trim()).filter((part) => part && !/^[\d.]+$/.test(part));
}

export function parseTimetable(rows: unknown[][]): ParsedTimetable {
  const lectures: ParsedLecture[] = [];
  const warnings: ParseWarning[] = [];
  const slotTimes: ParsedTimetable['slotTimes'] = [];
  let groupLabel = '';
  let columns = new Map<number, { day: string; slot: number; start: string; end: string }>();
  for (let index = 0; index < rows.length; index += 1) {
    const row = rows[index] ?? [];
    const lead = clean(row[1]);
    if (lead === 'اليوم') {
      groupLabel = clean(row[0]);
      columns = new Map();
      const lectureRow = rows[index + 1] ?? [];
      const timeRow = rows[index + 2] ?? [];
      const slotCounter = new Map<string, number>();
      for (let c = 2; c < row.length; c += 1) {
        const dayRaw = clean(row[c]);
        if (!dayRaw) continue;
        const day = normalizeDay(dayRaw);
        if (!day) { warnings.push({ row: index + 1, message: tr('academic:unknownDayDayrawInTheScheduleHeader', { dayRaw }) }); continue; }
        const time = parseTimeRange(clean(timeRow[c]));
        if (!time) { if (clean(timeRow[c])) warnings.push({ row: index + 3, message: tr('academic:theTimeV0DayCouldNotBe', { v0: clean(timeRow[c]), day: trTerm(day) }) }); continue; }
        const slot = (slotCounter.get(day) ?? 0) + 1;
        slotCounter.set(day, slot);
        void lectureRow;
        columns.set(c, { day, slot, start: time.start, end: time.end });
        slotTimes.push({ groupLabel, day, slot, startTime: time.start, endTime: time.end, raw: clean(timeRow[c]) });
      }
      index += 2;
      continue;
    }
    if (lead === 'اسم المحاضرة') {
      const year = parseYear(clean(row[0]));
      if (!year) { warnings.push({ row: index + 1, message: tr('academic:theYearV0CouldNotBeRead', { v0: clean(row[0]) }) }); index += 2; continue; }
      const teacherRow = rows[index + 1] ?? [];
      const roomRow = rows[index + 2] ?? [];
      for (const [c, col] of columns) {
        const courseName = clean(row[c]);
        if (!courseName) continue;
        const teacherNames = splitTeachers(teacherRow[c]);
        if (!teacherNames.length) warnings.push({ row: index + 2, message: tr('academic:coursenameGrouplabelV2HasNoLecturerName', { courseName, groupLabel, v2: clean(row[0]) }) });
        const { room, warning } = normalizeRoom(roomRow[c]);
        if (warning) warnings.push({ row: index + 3, message: `${courseName}: ${warning}` });
        else if (!room) warnings.push({ row: index + 3, message: tr('academic:coursenameGrouplabelV2HasNoRoom', { courseName, groupLabel, v2: clean(row[0]) }) });
        lectures.push({ groupLabel, yearLevel: year.level, track: year.track, courseName, teacherNames, teacherKeys: teacherNames.map(teacherKey), roomName: room, day: col.day, slot: col.slot, startTime: col.start, endTime: col.end, sourceRow: index + 1 });
      }
      index += 2;
    }
  }
  // تضارب: القاعة أو المدرس نفسه بنفس اليوم والوقت في أكثر من محاضرة مختلفة.
  const byRoom = new Map<string, ParsedLecture[]>();
  const byTeacher = new Map<string, ParsedLecture[]>();
  for (const lecture of lectures) {
    if (lecture.roomName) { const k = `${lecture.roomName}|${lecture.day}|${lecture.startTime}`; byRoom.set(k, [...(byRoom.get(k) ?? []), lecture]); }
    for (const key of lecture.teacherKeys) { const k = `${key}|${lecture.day}|${lecture.startTime}`; byTeacher.set(k, [...(byTeacher.get(k) ?? []), lecture]); }
  }
  const differs = (list: ParsedLecture[]) => new Set(list.map((l) => norm(l.courseName))).size > 1;
  for (const [key, list] of byRoom) if (differs(list)) warnings.push({ row: list[0].sourceRow, message: tr('academic:roomConflictV0OnDayStarttimeV3', { v0: key.split('|')[0], day: list[0].day, startTime: list[0].startTime, v3: list.map((l) => `${l.courseName} (${l.groupLabel} ${l.yearLevel})`).join(' / ') }) });
  for (const [, list] of byTeacher) if (differs(list)) warnings.push({ row: list[0].sourceRow, message: tr('academic:instructorConflictV0OnDayStarttimeV3', { v0: list[0].teacherNames[0], day: list[0].day, startTime: list[0].startTime, v3: list.map((l) => `${l.courseName} (${l.groupLabel} ${l.yearLevel})`).join(' / ') }) });
  return { lectures, warnings, slotTimes };
}
