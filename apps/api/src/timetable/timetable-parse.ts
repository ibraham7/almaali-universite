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
  const toMinutes = (hours: string, minutes: string) => {
    let h = Number(hours);
    const m = Number(minutes.length > 2 ? minutes.slice(0, 2) : minutes);
    if (m > 59 || h > 23) return null;
    if (h >= 1 && h <= 7) h += 12;
    return h * 60 + m;
  };
  const a = toMinutes(found[0][1], found[0][2]);
  const b = toMinutes(found[1][1], found[1][2]);
  if (a === null || b === null || a === b) return null;
  const fmt = (value: number) => `${String(Math.floor(value / 60)).padStart(2, '0')}:${String(value % 60).padStart(2, '0')}`;
  return { start: fmt(Math.min(a, b)), end: fmt(Math.max(a, b)) };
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
    return { room: null, warning: `قيمة القاعة «${text}» غير صالحة فأُهملت.` };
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
        if (!day) { warnings.push({ row: index + 1, message: `يوم غير معروف «${dayRaw}» في عنوان الجدول.` }); continue; }
        const time = parseTimeRange(clean(timeRow[c]));
        if (!time) { if (clean(timeRow[c])) warnings.push({ row: index + 3, message: `تعذر فهم توقيت «${clean(timeRow[c])}» (${day}).` }); continue; }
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
      if (!year) { warnings.push({ row: index + 1, message: `تعذر فهم السنة «${clean(row[0])}».` }); index += 2; continue; }
      const teacherRow = rows[index + 1] ?? [];
      const roomRow = rows[index + 2] ?? [];
      for (const [c, col] of columns) {
        const courseName = clean(row[c]);
        if (!courseName) continue;
        const teacherNames = splitTeachers(teacherRow[c]);
        if (!teacherNames.length) warnings.push({ row: index + 2, message: `«${courseName}» (${groupLabel}، ${clean(row[0])}) بلا اسم محاضر.` });
        const { room, warning } = normalizeRoom(roomRow[c]);
        if (warning) warnings.push({ row: index + 3, message: `${courseName}: ${warning}` });
        else if (!room) warnings.push({ row: index + 3, message: `«${courseName}» (${groupLabel}، ${clean(row[0])}) بلا قاعة.` });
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
  for (const [key, list] of byRoom) if (differs(list)) warnings.push({ row: list[0].sourceRow, message: `تضارب قاعة: ${key.split('|')[0]} يوم ${list[0].day} ${list[0].startTime}: ${list.map((l) => `${l.courseName} (${l.groupLabel} ${l.yearLevel})`).join(' / ')}.` });
  for (const [, list] of byTeacher) if (differs(list)) warnings.push({ row: list[0].sourceRow, message: `تضارب مدرس: ${list[0].teacherNames[0]} يوم ${list[0].day} ${list[0].startTime}: ${list.map((l) => `${l.courseName} (${l.groupLabel} ${l.yearLevel})`).join(' / ')}.` });
  return { lectures, warnings, slotTimes };
}
