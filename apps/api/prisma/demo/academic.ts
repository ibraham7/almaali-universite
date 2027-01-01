// الجانب الأكاديمي: الفصول والتقويم والشعب والبرنامج الأسبوعي والطلاب والتسجيل والحضور والنتائج.
import { rng } from '../../src/scheduling/scheduling.engine.js';
import { norm, teacherKey } from '../../src/timetable/timetable-parse.js';
import { pad, type Row, type Store, type Tx } from './lib.js';
import { Names, type CourseCtx, type People, type ProgramCtx } from './people.js';

export const DAYS = ['الأحد', 'الاثنين', 'الثلاثاء', 'الأربعاء', 'الخميس'];
const SLOTS = [{ start: '08:00', end: '09:40' }, { start: '10:00', end: '11:40' }, { start: '12:00', end: '13:40' }, { start: '14:00', end: '15:40' }];
const LEVEL_NAMES = ['السنة الأولى', 'السنة الثانية', 'السنة الثالثة', 'السنة الرابعة'];

/* ---------- البنية الموجودة على الموقع (يُستكمل الناقص منها فقط) ---------- */
// خطة حقيقية مقرراتها كلها في فصل واحد لا تُلمس: تُنسخ إلى خطة تجريبية موزّعة على أربع سنوات، وتُزال مع الديمو.
type SourcePlan = { id: string; programId: string; graduationCredits: number | null; academicYears: Array<{ semesters: Array<{ planCourses: Array<{ course: SourceCourse; requirement: string; category: string | null }> }> }>; curriculumEntries: Array<{ course: SourceCourse; requirement: string; category: string }> };
type SourceCourse = { id: string; code: string; nameAr: string; credits: number };
function splitPlan(s: Store, plan: SourcePlan, collegeId: string, yearOf: Map<string, number>): { id: string; levels: ProgramCtx['levels'] } {
  const seen = new Set<string>(); const list = [...plan.curriculumEntries, ...plan.academicYears.flatMap((x) => x.semesters.flatMap((m) => m.planCourses))].filter((x) => x.course.credits > 0 && !seen.has(x.course.id) && !!seen.add(x.course.id));
  const size = Math.ceil(list.length / 8); const years: (typeof list)[] = [[], [], [], []]; const rest: typeof list = [];
  for (const x of list) { const at = yearOf.get(`${collegeId}|${norm(x.course.nameAr)}`); if (at && years[at - 1].length < size * 2) years[at - 1].push(x); else rest.push(x); }
  for (const x of rest) years.reduce((a, b) => (b.length < a.length ? b : a)).push(x);
  // أقدم من الخطة الحقيقية حتى لا تُقترح للطلاب الجدد بدلاً منها.
  const old = new Date(Date.UTC(2020, 0, 1)); const id = s.add('StudyPlan', { programId: plan.programId, nameAr: 'خطة تجريبية موزّعة على السنوات', graduationCredits: plan.graduationCredits, status: 'APPROVED', planKey: s.id('PlanKey'), versionNumber: 1, approvedAt: old, createdAt: old }).id;
  const levels = years.map((courses, i) => {
    const yearId = s.add('AcademicYear', { studyPlanId: id, nameAr: LEVEL_NAMES[i], levelNumber: i + 1 }).id;
    const semesters = [1, 2].map((no) => {
      const name = no === 1 ? 'الفصل الأول' : 'الفصل الثاني'; const semesterId = s.add('Semester', { academicYearId: yearId, nameAr: name, semesterNumber: no }).id; const mine = courses.filter((_, k) => k % 2 === no - 1);
      mine.forEach((x, k) => s.add('StudyPlanCourse', { studyPlanId: id, academicYearId: yearId, semesterId, courseId: x.course.id, priority: k + 1, requirement: x.requirement, category: x.category, creditsInPlan: x.course.credits }));
      return { id: semesterId, no, name, courses: mine.slice(0, 6).map(({ course: c }) => ({ id: c.id, code: c.code, name: c.nameAr, credits: c.credits })) };
    });
    return { level: i + 1, yearId, semesters };
  });
  return { id, levels };
}

export async function loadPrograms(s: Store, tx: Tx, max = 6): Promise<ProgramCtx[]> {
  const plans = await tx.studyPlan.findMany({
    where: { status: { in: ['APPROVED', 'SUPERSEDED'] }, program: { isActive: true } }, orderBy: [{ status: 'asc' }, { createdAt: 'asc' }, { id: 'asc' }],
    include: {
      program: { include: { college: true, department: { include: { college: true } } } },
      academicYears: { include: { semesters: { include: { planCourses: { where: { status: 'ACTIVE' }, include: { course: true }, orderBy: { priority: 'asc' } } } } } },
      planCourses: { select: { courseId: true } }, curriculumEntries: { include: { course: true }, orderBy: [{ sourceRow: 'asc' }] },
    },
  });
  // خطة واحدة لكل برنامج، ونبدأ ببرنامج من كل كلية ثم الباقي.
  const usable = plans.filter((p, i) => plans.findIndex((x) => x.programId === p.programId) === i && (p.program.college ?? p.program.department?.college) && p.curriculumEntries.length + p.academicYears.flatMap((y) => y.semesters).reduce((a, x) => a + x.planCourses.length, 0) >= 16);
  const collegeOf = (p: (typeof usable)[number]) => (p.program.college ?? p.program.department!.college);
  const first = usable.filter((p, i) => usable.findIndex((x) => collegeOf(x).id === collegeOf(p).id) === i); const ordered = [...first, ...usable.filter((p) => !first.includes(p))];
  // برنامج بلا خطة معتمدة حالياً يأتي أخيراً حتى لا تتغير أسماء حسابات غيره.
  const chosen = [...ordered.filter((p) => p.status === 'APPROVED'), ...ordered.filter((p) => p.status !== 'APPROVED')].slice(0, max);
  // سنة كل مقرر كما في البرنامج الأسبوعي المعتمد، لتوزيع الخطط التي لم تُوزّع مقرراتها على السنوات.
  const yearOf = new Map<string, number>(); for (const e of await tx.timetableEntry.findMany({ where: { batch: { isActive: true } }, distinct: ['collegeId', 'courseName', 'yearLevel'], select: { collegeId: true, courseName: true, yearLevel: true }, orderBy: [{ collegeId: 'asc' }, { courseName: 'asc' }, { yearLevel: 'asc' }] })) { const k = `${e.collegeId}|${norm(e.courseName)}`; if (e.yearLevel >= 1 && e.yearLevel <= 4 && !yearOf.has(k)) yearOf.set(k, e.yearLevel); }
  const departments = await tx.department.findMany({ where: { isActive: true }, orderBy: { createdAt: 'asc' } }); const made = new Map<string, Row>(); const out: ProgramCtx[] = [];
  for (const plan of chosen) {
    const college = collegeOf(plan); const own = plan.program.department;
    // اسم البرنامج قد يكون نوعه فقط (بكالوريوس)، فيُعرض باسم قسمه.
    const name = /^(بكالوريوس|دبلوم|ماجستير|دكتوراه)$/.test(plan.program.nameAr.trim()) ? (own?.nameAr ?? college.nameAr).replace(/^(قسم|كلية)\s+/, '') : plan.program.nameAr;
    const taken = new Set(out.map((o) => o.departmentId)); const spare = own ?? departments.find((d) => d.collegeId === college.id && (norm(plan.program.nameAr).includes(norm(d.nameAr).replace(/^قسم /, '')) || !taken.has(d.id))) ?? null;
    let dep = spare ? { id: spare.id, name: spare.nameAr } : null;
    if (!dep) { const nameAr = `قسم ${name.replace(/^(برنامج|قسم)\s+/, '')}`; const row = made.get(`${college.id}|${nameAr}`) ?? s.add('Department', { collegeId: college.id, nameAr }); made.set(`${college.id}|${nameAr}`, row); dep = { id: row.id, name: nameAr }; }
    const placed = new Set(plan.planCourses.map((c) => c.courseId)); const course = (c: { id: string; code: string; nameAr: string; credits: number }): CourseCtx => ({ id: c.id, code: c.code, name: c.nameAr, credits: c.credits });
    const spareCourses = plan.curriculumEntries.filter((c, i, l) => c.course.credits > 0 && !placed.has(c.courseId) && l.findIndex((x) => x.courseId === c.courseId) === i);
    const levels: ProgramCtx['levels'] = []; const extra = plan.status !== 'APPROVED'; let planId = plan.id;
    const empty = [1, 2, 3, 4].flatMap((l) => [1, 2].filter((no) => !plan.academicYears.find((y) => y.levelNumber === l)?.semesters.find((x) => x.semesterNumber === no)?.planCourses.length)).length;
    if (extra || empty * 5 > spareCourses.length + 5) { const own = splitPlan(s, plan, college.id, yearOf); planId = own.id; levels.push(...own.levels); }
    else for (let level = 1; level <= 4; level += 1) {
      const year = plan.academicYears.find((y) => y.levelNumber === level); const yearId = year?.id ?? s.add('AcademicYear', { studyPlanId: plan.id, nameAr: LEVEL_NAMES[level - 1], levelNumber: level }).id;
      const semesters = [1, 2].map((no) => {
        const sem = year?.semesters.find((x) => x.semesterNumber === no); const name = sem?.nameAr ?? (no === 1 ? 'الفصل الأول' : 'الفصل الثاني'); const id = sem?.id ?? s.add('Semester', { academicYearId: yearId, nameAr: name, semesterNumber: no }).id;
        let courses = (sem?.planCourses ?? []).map((c) => course(c.course));
        if (!courses.length) courses = spareCourses.splice(0, 5).map((c, i) => { s.add('StudyPlanCourse', { studyPlanId: plan.id, academicYearId: yearId, semesterId: id, courseId: c.courseId, priority: i + 1, requirement: c.requirement, category: c.category, creditsInPlan: c.course.credits }); return course(c.course); });
        return { id, no, name, courses: courses.filter((c) => c.credits > 0).slice(0, 6) };
      });
      levels.push({ level, yearId, semesters });
    }
    out.push({ id: plan.programId, name, planId, extra, collegeId: college.id, collegeName: college.nameAr, departmentId: dep.id, departmentName: dep.name, ownDepartment: own ? { id: own.id, name: own.nameAr } : null, levels });
  }
  return out;
}

export interface StudentCtx { id: string; userId: string; no: string; name: string; program: ProgramCtx; level: number; status: string; items: Array<{ id: string; section: SectionCtx }>; past: Array<{ resultId: string; course: CourseCtx; score: number; passed: boolean; semesterId: string; sheetId: string | null; label: string }>; enrollmentStatus: string | null; semesterId: string; row: Row; show: boolean }
export interface SectionCtx { id: string; course: CourseCtx; program: ProgramCtx; level: number; semesterId: string; teacher: People['teachers'][number]; room: Row; schedule: Array<{ day: string; start: string; end: string }>; items: Array<{ id: string; student: StudentCtx }>; past: boolean }
export interface Academic { term: { id: string; nameAr: string; yearLabel: string }; pastTerm: { id: string; nameAr: string; yearLabel: string }; students: StudentCtx[]; sections: SectionCtx[]; rooms: Row[]; scale: Array<{ id: string; label: string; min: number; max: number; point: number; passed: boolean }>; components: Array<{ id: string; nameAr: string; maxScore: number }>; previous: Array<{ sheetId: string; section: SectionCtx }> }

export async function buildAcademic(s: Store, tx: Tx, programs: ProgramCtx[], people: People, passwordHash: string, studentRoleId: string): Promise<Academic> {
  const university = await tx.university.findFirstOrThrow(); const actor = people.get('academic.head'); const registrar = people.get('registrar');
  const y = s.today.getUTCMonth() >= 7 ? s.today.getUTCFullYear() : s.today.getUTCFullYear() - 1; const label = `${y}/${y + 1}`; const lastLabel = `${y - 1}/${y}`;

  /* سلم الدرجات والقاعات */
  let scale = (await tx.gradeScale.findMany({ where: { universityId: university.id, isActive: true } })).map((g) => ({ id: g.id, label: g.label, min: Number(g.minScore), max: Number(g.maxScore), point: Number(g.gradePoint), passed: g.passed }));
  if (!scale.length) scale = ([['ممتاز', 90, 100, 4], ['جيد جداً', 80, 89.99, 3.5], ['جيد', 70, 79.99, 3], ['مقبول', 60, 69.99, 2], ['راسب', 0, 59.99, 0]] as const).map(([lab, min, max, point]) => ({ id: s.add('GradeScale', { universityId: university.id, label: lab, minScore: min, maxScore: max, gradePoint: point, passed: point > 0 }).id, label: lab, min, max, point, passed: point > 0 }));
  const grade = (score: number) => scale.find((g) => score >= g.min && score <= g.max) ?? scale.find((g) => !g.passed) ?? scale[0];
  // رقم قاعة مستعمل في البرنامج الحقيقي لا يُعاد حتى لا يظهر تعارض.
  const real = (await tx.timetableEntry.findMany({ distinct: ['roomName'], select: { roomName: true } })).map((e) => (e.roomName ?? '').trim()).filter(Boolean); const used = new Set([...(await tx.classroom.findMany({ select: { name: true } })).map((c) => c.name.trim()), ...real, ...real.map((n) => `قاعة ${n.replace(/\D/g, '')}`)]); const rooms: Row[] = [];
  for (let i = 1; rooms.length < 14; i += 1) { const name = i <= 11 ? `قاعة ${pad(100 + i, 3)}` : i <= 13 ? `مخبر ${i - 11}` : `مدرج ${i - 13}`; if (used.has(name)) { rooms.push(s.add('Classroom', { name: `${name} (ديمو)`, capacity: 40, examCapacity: 24, roomType: 'قاعة' })); continue; } rooms.push(s.add('Classroom', { name, capacity: i > 13 ? 120 : 40, examCapacity: i > 13 ? 60 : 24, roomType: i > 13 ? 'مدرج' : i > 11 ? 'مخبر' : 'قاعة', features: i > 11 ? ['حواسيب', 'جهاز عرض'] : ['جهاز عرض'] })); }

  /* الفصول الجامعية والتقويم */
  const terms = await tx.universityTerm.findMany({ where: { yearLabel: { in: [label, lastLabel] } } }); const termOf = (yearLabel: string, term: string) => terms.find((t) => t.yearLabel === yearLabel && t.term === term);
  const makeTerm = (nameAr: string, yearLabel: string, term: string, from: number, to: number, status: string, extra: Record<string, unknown> = {}) => { const old = termOf(yearLabel, term); return old ? { id: old.id, nameAr: old.nameAr, yearLabel, fresh: false } : { id: s.add('UniversityTerm', { nameAr, yearLabel, term, startDate: s.day(from), endDate: s.day(to), status, createdById: actor.id, createdAt: s.at(from - 30), ...extra }).id, nameAr, yearLabel, fresh: true }; };
  const last1 = makeTerm(`الفصل الأول ${lastLabel}`, lastLabel, 'FIRST', -460, -320, 'CLOSED', { closedAt: s.at(-315), closedById: actor.id, closeNote: 'اكتمل إصدار النتائج.' });
  const last2 = makeTerm(`الفصل الثاني ${lastLabel}`, lastLabel, 'SECOND', -300, -165, 'CLOSED', { closedAt: s.at(-160), closedById: actor.id, closeNote: 'اكتمل إصدار النتائج.' });
  const term = makeTerm(`الفصل الأول ${label}`, label, 'FIRST', -84, 42, 'OPEN'); const next = makeTerm(`الفصل الثاني ${label}`, label, 'SECOND', 56, 180, 'DRAFT');
  const linked = new Set((await tx.universityTermSemester.findMany({ where: { termId: { in: terms.map((t) => t.id) } } })).map((l) => `${l.termId}|${l.semesterId}`));
  for (const p of programs) for (const lv of p.levels) for (const sem of lv.semesters) for (const t of sem.no === 1 ? [term, last1] : [next, last2]) if (!linked.has(`${t.id}|${sem.id}`)) s.add('UniversityTermSemester', { termId: t.id, semesterId: sem.id });
  const event = (t: { id: string }, type: string, title: string, from: number, to: number, extra: Record<string, unknown> = {}) => s.add('CalendarEvent', { termId: t.id, type, title, startAt: s.at(from, 5, 0), endAt: s.at(to, 20, 0), createdById: actor.id, createdAt: s.at(Math.min(from, 0) - 20), ...extra });
  event(term, 'REGISTRATION', 'التسجيل للفصل الأول', -98, -80); event(term, 'ADD_DROP', 'الحذف والإضافة', -80, -66); event(term, 'TEACHING', 'بدء الدوام والمحاضرات', -84, 12); event(term, 'MIDTERM_EXAMS', 'الامتحانات النصفية', -40, -30);
  event(term, 'HOLIDAY', 'عطلة رسمية', -20, -19, { description: 'لا دوام في الجامعة.' }); event(term, 'ACTIVITY', 'يوم التعريف بالجامعة', -9, -9, { description: 'لقاء تعريفي للطلاب في المدرج الرئيسي.' }); event(term, 'REGISTRATION', 'تمديد التسجيل للمتأخرين', -6, 16, { description: 'فترة إضافية بموافقة المرشد الأكاديمي.', extendedCount: 1, originalEndAt: s.at(8, 20, 0) });
  event(term, 'FINAL_EXAMS', 'الامتحانات النهائية', 14, 28); event(term, 'GRADE_ENTRY', 'إدخال العلامات', 18, 34); event(term, 'RESULTS', 'إعلان النتائج', 38, 40); event(term, 'ACTIVITY', 'معرض الكتاب', 6, 8, { isCancelled: true, cancelReason: 'تأجل إلى الفصل الثاني' });
  event(next, 'REGISTRATION', 'التسجيل للفصل الثاني', 44, 55); event(next, 'TEACHING', 'محاضرات الفصل الثاني', 56, 150);
  s.add('CalendarNotificationRule', { name: 'تذكير قبل الامتحانات النهائية', eventType: 'FINAL_EXAMS', title: 'يبدأ {الموعد} بعد {الأيام} أيام', body: 'يبدأ {الموعد} يوم {البداية} وينتهي {النهاية}.', audiences: ['STUDENTS', 'STAFF'], timing: 'BEFORE_START', offsetDays: 3, createdById: actor.id });
  if (term.fresh) for (const [action, from, to, d] of [['PREPARING', 'DRAFT', 'PREPARING', -110], ['READY', 'PREPARING', 'READY', -100], ['OPEN', 'READY', 'OPEN', -85]] as const) s.add('CalendarStageRequest', { termId: term.id, action, fromStatus: from, toStatus: to, requiresApproval: true, status: 'EXECUTED', requestedById: actor.id, requestedByName: actor.short, requestedAt: s.at(d), decidedById: people.get('director').id, decidedByName: people.get('director').short, decidedAt: s.at(d + 1), decisionNote: 'موافق' });

  /* الشعب: بلا تعارض في المدرّس أو القاعة أو السنة */
  const busy = new Set<string>(); const sections: SectionCtx[] = []; const load = new Map<string, number>();
  const taken = new Set((await tx.courseSection.findMany({ select: { courseId: true, semesterId: true, sectionNumber: true } })).map((x) => `${x.courseId}|${x.semesterId}|${x.sectionNumber}`));
  const teacherFor = (p: ProgramCtx) => { const list = people.teachers.filter((t) => t.program.id === p.id); const t = [...list].sort((a, b) => (load.get(a.id) ?? 0) - (load.get(b.id) ?? 0))[0]; load.set(t.id, (load.get(t.id) ?? 0) + 1); return t; };
  const open = (p: ProgramCtx, level: number, semesterId: string, course: CourseCtx, no: string, past: boolean, group: string): SectionCtx | null => {
    if (taken.has(`${course.id}|${semesterId}|${no}`)) return null; taken.add(`${course.id}|${semesterId}|${no}`);
    const teacher = past ? s.pick(people.teachers.filter((t) => t.program.id === p.id)) : teacherFor(p); const schedule: SectionCtx['schedule'] = []; let room = rooms[0];
    if (!past) for (let k = 0; k < DAYS.length * SLOTS.length * rooms.length && !schedule.length; k += 1) {
      const slot = (k + sections.length * 3) % SLOTS.length; const day = Math.floor(k / SLOTS.length + sections.length) % DAYS.length; const r = rooms[(Math.floor(k / 20) + sections.length) % rooms.length]; const at = `${day}|${slot}`;
      if (busy.has(`${at}|T${teacher.id}`) || busy.has(`${at}|R${r.id}`) || busy.has(`${at}|G${group}`)) continue;
      for (const who of [`T${teacher.id}`, `R${r.id}`, `G${group}`]) busy.add(`${at}|${who}`); room = r; schedule.push({ day: DAYS[day], ...SLOTS[slot] });
    }
    const row = s.add('CourseSection', { sectionNumber: no, courseId: course.id, semesterId, teacherId: past && p.levels[level - 1].semesters[0].id === semesterId ? null : teacher.teacherId, classroomId: room.id, maxCapacity: 40, status: past ? 'CLOSED' : 'OPEN', minEnrollment: 5, createdAt: s.at(past ? -300 : -100) });
    for (const t of schedule) s.add('SectionSchedule', { sectionId: row.id, day: t.day, startTime: t.start, endTime: t.end });
    const sec: SectionCtx = { id: row.id, course, program: p, level, semesterId, teacher, room, schedule, items: [], past }; Object.defineProperty(sec, 'row', { value: row, enumerable: false }); sections.push(sec); return sec;
  };
  const current = new Map<string, SectionCtx[][]>();
  for (const p of programs) for (const lv of p.levels) {
    const sem = lv.semesters[0]; const groups: SectionCtx[][] = [];
    for (const no of lv.level === 1 ? ['1', '2'] : ['1']) { const list = sem.courses.map((c) => open(p, lv.level, sem.id, c, no, false, `${p.id}|${lv.level}|${no}`)).filter((x): x is SectionCtx => !!x); if (list.length) groups.push(list); }
    current.set(`${p.id}|${lv.level}`, groups);
  }

  /* البرنامج الأسبوعي: يُضاف إلى المعتمد إن وُجد دون المساس بسطوره */
  const batch = await tx.timetableBatch.findFirst({ where: { isActive: true }, orderBy: { createdAt: 'desc' } }) ?? s.add('TimetableBatch', { termLabel: term.nameAr, sourceName: 'بيانات تجريبية', isActive: true, createdById: actor.id });
  for (const x of sections) for (const t of x.schedule) s.add('TimetableEntry', { batchId: batch.id, groupLabel: x.program.ownDepartment?.name ?? x.program.collegeName, collegeId: x.program.collegeId, departmentId: x.program.ownDepartment?.id ?? null, yearLevel: x.level, courseName: x.course.name, teacherNames: [x.teacher.short], teacherKeys: [teacherKey(x.teacher.short)], teacherIds: [x.teacher.teacherId], roomName: String(x.room.name), day: t.day, slot: SLOTS.findIndex((q) => q.start === t.start) + 1, startTime: t.start, endTime: t.end });
  for (const t of people.teachers) s.add('TeacherAvailability', { teacherKey: teacherKey(t.short), teacherName: t.short, teacherId: t.teacherId, userId: t.id, availableDays: DAYS.filter((_, i) => i !== s.int(0, 4)), preferredDays: [s.pick(DAYS)], blockedTimes: s.chance(0.3) ? [{ day: 'الخميس', from: '14:00', to: '16:00' }] : [], note: s.chance(0.3) ? 'أفضّل المحاضرات الصباحية.' : null, source: 'TEACHER', updatedById: t.id });

  /* الطلاب */
  const students: StudentCtx[] = []; const numbers = new Set((await tx.student.findMany({ where: { universityId: { startsWith: '99' } }, select: { universityId: true } })).map((x) => x.universityId)); let serial = 0;
  const number = (admission: number) => { let v: string; do { serial += 1; v = `99${pad(admission % 100, 2)}${pad(serial, 5)}`; } while (numbers.has(v)); return v; };
  const odd = ['PENDING_REGISTRATION', 'DEFERRED', 'WITHDRAWN', 'DISMISSED', 'DEREGISTERED'];
  // «قيد استكمال التسجيل» طالب جديد بلا علامات، فلا يكون إلا في السنة الأولى.
  const oddStatus = (level: number, k: number, pi: number) => { const status = odd[(level * 2 + k + pi) % odd.length]; return level > 1 && status === 'PENDING_REGISTRATION' ? 'DEFERRED' : status; };
  // أسماء الطلاب بمولّد مستقل، فتبقى ثابتة مهما اختلفت بيانات الموقع.
  const random = rng(4242); const own = { int: (min: number, max: number) => min + Math.floor(random() * (max - min + 1)), pick: <T>(l: readonly T[]) => l[Math.floor(random() * l.length)] }; const names = new Names(own);
  programs.forEach((p, pi) => {
    const advisor = people.get(`advisor${pi + 1}`);
    for (const lv of p.levels) for (let k = 0; k < 14; k += 1) {
      const gender = own.int(0, 1) ? 'MALE' as const : 'FEMALE' as const; const nm = names.next(gender); const status = k < 11 ? 'CONTINUING' : k === 11 && lv.level === 4 ? 'GRADUATED' : oddStatus(lv.level, k, pi); const no = number(y - lv.level + 1); const admitted = s.at(-90 - (lv.level - 1) * 365 - s.int(0, 25));
      const user = s.add('User', { email: `${no}@students.local`, displayName: nm.full, passwordHash, status: 'ACTIVE', roleId: studentRoleId, createdAt: admitted, lastLoginAt: s.at(-s.int(0, 20), s.int(8, 20)) });
      const row = s.add('Student', { universityId: no, firstName: nm.first, middleName: nm.father, familyName: nm.family, fullName: nm.full, motherName: names.next('FEMALE').first, nationalId: `9911${pad(serial, 7)}`, applicationNumber: `A${pad(serial, 5)}`, birthPlace: s.pick(['دمشق', 'حلب', 'حمص', 'حماة', 'إدلب']), gender: gender === 'MALE' ? 'ذكر' : 'أنثى', dateOfBirth: s.day(-(18 + lv.level) * 365 - s.int(0, 360)), nationality: 'سوري', universityEmail: `${no}@students.local`, phone: `09922${pad(serial, 5)}`, collegeId: p.collegeId, departmentId: p.departmentId, programId: p.id, studyPlanId: p.planId, academicYearId: lv.yearId, semesterId: lv.semesters[0].id, status, advisorId: advisor.id, admissionDate: admitted, deferredUntil: status === 'DEFERRED' ? s.day(60) : null, userId: user.id, createdAt: admitted });
      students.push({ id: row.id, userId: user.id, no, name: nm.full, program: p, level: lv.level, status, items: [], past: [], enrollmentStatus: null, semesterId: lv.semesters[0].id, row, show: k === 0 });
    }
  });

  /* التسجيل في الفصل الحالي */
  for (const p of programs) for (const lv of p.levels) {
    const sem = lv.semesters[0]; const groups = current.get(`${p.id}|${lv.level}`)!; const max = Math.max(18, sem.courses.reduce((a, c) => a + c.credits, 0) + 3);
    if (groups.length) { s.add('RegistrationPeriod', { semesterId: sem.id, startDateTime: s.at(-98, 5, 0), endDateTime: s.at(-80, 20, 0), minCredits: 1, maxCredits: max, advisorApprovalRequired: true, reason: 'فترة التسجيل الأساسية', createdAt: s.at(-110) }); s.add('RegistrationPeriod', { semesterId: sem.id, startDateTime: s.at(-6, 5, 0), endDateTime: s.at(16, 20, 0), minCredits: 1, maxCredits: max, advisorApprovalRequired: true, addDropDeadline: s.at(16, 20, 0), reason: 'تمديد التسجيل للمتأخرين', createdAt: s.at(-8) }); }
    students.filter((x) => x.program === p && x.level === lv.level && x.status === 'CONTINUING').forEach((st, k) => {
      const list = groups[k % Math.max(1, groups.length)]; if (!list) return;
      // آخر طالبين: واحد بانتظار المرشد، وواحد لم يسجّل بعد ليجرّب التسجيل بنفسه.
      const status = k === 10 ? null : k === 9 ? 'PENDING' : k === 8 && lv.level % 2 ? 'REJECTED' : k === 7 ? 'APPROVED' : 'CONFIRMED'; st.enrollmentStatus = status; if (!status) return;
      const recent = status === 'PENDING' || status === 'REJECTED'; const createdAt = s.at(recent ? -s.int(1, 5) : -s.int(80, 97), s.int(8, 18)); const advisor = people.get(`advisor${programs.indexOf(p) + 1}`);
      const en = s.add('StudentEnrollment', { studentId: st.id, semesterId: sem.id, status, revisionCount: status === 'REJECTED' ? 1 : 0, createdAt });
      s.add('AdvisorApproval', { enrollmentId: en.id, advisorId: advisor.id, status: status === 'PENDING' ? 'PENDING' : status === 'REJECTED' ? 'REJECTED' : 'APPROVED', note: status === 'REJECTED' ? 'يرجى تخفيض عدد الساعات وإعادة الإرسال.' : null, createdAt });
      if (recent) { s.add('EnrollmentMessage', { enrollmentId: en.id, senderUserId: st.userId, senderRole: 'STUDENT', message: 'مرحباً، أرجو مراجعة تسجيلي للفصل الحالي.', createdAt }); if (status === 'REJECTED') s.add('EnrollmentMessage', { enrollmentId: en.id, senderUserId: advisor.id, senderRole: 'ADVISOR', message: 'يرجى حذف مقرر واحد ثم إعادة الإرسال.', createdAt: s.at(-1, 11) }); }
      list.forEach((sec, i) => {
        const dropped = status === 'CONFIRMED' && k === 3 && i === list.length - 1; const item = s.add('EnrollmentItem', { enrollmentId: en.id, courseId: sec.course.id, sectionId: sec.id, status: dropped ? 'DROPPED' : 'ACTIVE', droppedAt: dropped ? s.at(-68) : null, droppedById: dropped ? st.userId : null, dropReason: dropped ? 'رغبة الطالب خلال فترة الحذف والإضافة' : null, createdAt });
        if (!dropped && ['CONFIRMED', 'APPROVED'].includes(status)) { sec.items.push({ id: item.id, student: st }); st.items.push({ id: item.id, section: sec }); }
      });
    });
  }

  /* المحاضرات والحضور */
  for (const sec of sections.filter((x) => !x.past && x.items.length)) for (const t of sec.schedule) {
    const topics = ['مدخل إلى المقرر', 'المفاهيم الأساسية', 'تطبيقات ومناقشة', 'مراجعة الوحدة الأولى', 'حالة دراسية', 'عرض أعمال الطلاب', 'الوحدة الثانية', 'تمارين محلولة', 'مراجعة عامة']; let n = 0;
    for (let o = -63; o < 0; o += 1) {
      const d = s.day(o); if (d.getUTCDay() !== DAYS.indexOf(t.day) || (o >= -20 && o <= -19)) continue;
      const lecture = s.add('Lecture', { sectionId: sec.id, date: d, startTime: t.start, endTime: t.end, topic: topics[n % topics.length], recordedById: sec.teacher.id, recordedByName: sec.teacher.short, createdAt: s.at(o, 13) }); n += 1;
      sec.items.forEach((it, i) => { const weak = i % 10 === 4 && sec.course.name.length % 2 === 0; s.add('LectureMark', { lectureId: lecture.id, enrollmentItemId: it.id, status: s.chance(weak ? 0.4 : 0.02) ? 'ABSENT' : s.chance(0.05) ? 'LATE' : s.chance(0.03) ? 'EXCUSED' : 'PRESENT' }); });
    }
  }

  /* نتائج الفصول السابقة: العام الماضي بكشوف منشورة، وما قبله نتائج فقط */
  const types = await tx.examType.findMany(); if (!types.length) for (const [code, nameAr, max, i] of [['MID', 'نصفي', 30, 1], ['WORK', 'أعمال السنة', 10, 2], ['FINAL', 'نهائي', 60, 3]] as const) s.add('ExamType', { code, nameAr, defaultMax: max, sortOrder: i });
  const components = [{ id: s.id('Component'), nameAr: 'نصفي', maxScore: 30 }, { id: s.id('Component'), nameAr: 'أعمال السنة', maxScore: 10 }, { id: s.id('Component'), nameAr: 'نهائي', maxScore: 60 }]; const previous: Academic['previous'] = [];
  const exams = people.get('exams.head');
  for (const p of programs) for (let level = 2; level <= 4; level += 1) {
    const cohort = students.filter((x) => x.program === p && x.level === level && x.status !== 'PENDING_REGISTRATION'); const ability = new Map(cohort.map((x, i) => [x.id, i % 9 === 0 ? s.int(48, 58) : s.int(68, 91)]));
    for (let lv = 1; lv < level; lv += 1) for (const sem of p.levels[lv - 1].semesters) {
      const ago = (level - lv) * 365 - (sem.no === 2 ? 210 : 0); const at = s.at(-ago + (sem.no === 2 ? 20 : 45)); const enroll = new Map(cohort.map((st) => [st.id, s.add('StudentEnrollment', { studentId: st.id, semesterId: sem.id, status: 'CONFIRMED', createdAt: s.at(-ago - 80) })]));
      for (const course of sem.courses) {
        const sec = open(p, lv, sem.id, course, String(90 + level), true, ''); if (!sec) continue;
        const sheet = s.add('GradeSheet', { sectionId: sec.id, status: 'PUBLISHED', components, submittedById: sec.teacher.id, submittedAt: at, publishedAt: new Date(at.getTime() + 6 * 86_400_000), createdById: people.get('exams1').id, createdAt: at });
        previous.push({ sheetId: sheet.id, section: sec }); (([['SUBMITTED', 'DRAFT', 'SUBMITTED'], ['APPROVED', 'SUBMITTED', 'DEPT_APPROVED'], ['APPROVED', 'DEPT_APPROVED', 'DEAN_APPROVED'], ['APPROVED', 'DEAN_APPROVED', 'FINAL_APPROVED'], ['PUBLISHED', 'FINAL_APPROVED', 'PUBLISHED']] as const)).forEach(([action, from, to], i) => s.add('GradeSheetEvent', { sheetId: sheet.id, action, fromStatus: from, toStatus: to, userId: i ? exams.id : sec.teacher.id, createdAt: new Date(at.getTime() + i * 86_400_000) }));
        for (const st of cohort) {
          const score = Math.min(99, Math.max(25, ability.get(st.id)! + s.int(-9, 9))); const g = grade(score); const item = s.add('EnrollmentItem', { enrollmentId: enroll.get(st.id)!.id, courseId: course.id, sectionId: sec.id, createdAt: s.at(-ago - 80) }); sec.items.push({ id: item.id, student: st });
          const mid = Math.round(score * 0.3); const work = Math.round(score * 0.1); s.add('GradeEntry', { sheetId: sheet.id, enrollmentItemId: item.id, scores: { [components[0].id]: mid, [components[1].id]: work, [components[2].id]: score - mid - work }, total: score, createdAt: at });
          const result = s.add('CourseResult', { enrollmentItemId: item.id, studentId: st.id, courseId: course.id, semesterId: sem.id, gradeScaleId: g.id, sourceSheetId: sheet.id, score, gradeLabel: g.label, gradePoint: g.point, passed: g.passed, createdAt: at });
          st.past.push({ resultId: result.id, course, score, passed: g.passed, semesterId: sem.id, sheetId: sheet.id, label: g.label });
        }
      }
    }
  }
  for (const sec of sections) (sec as unknown as { row: Record<string, unknown> }).row.enrolledCount = sec.items.length;

  /* سجل التعديلات والأرقام السابقة */
  for (const st of students.filter((_, i) => i % 9 === 0)) s.add('StudentDataChange', { studentId: st.id, field: 'phone', oldValue: '0990000000', newValue: String(st.row.phone), changedByUserId: registrar.id, createdAt: s.at(-s.int(5, 90)) });
  // طلاب انتقلوا بين الكليات: الرقم القديم محفوظ في السجل.
  const colleges = [...new Map(programs.map((p) => [p.collegeId, p])).values()]; if (colleges.length > 1) students.filter((x, i) => x.status === 'CONTINUING' && i % 37 === 5).forEach((st, i) => {
    const from = colleges.find((c) => c.collegeId !== st.program.collegeId)!; const at = s.at(-6 - i * 14); const old = number(y - st.level + 1);
    s.add('StudentNumberHistory', { studentId: st.id, universityId: old, collegeId: from.collegeId, replacedByUniversityId: st.no, reason: 'انتقال بين الكليات', changedById: registrar.id, validFrom: st.row.admissionDate, validTo: at, createdAt: at });
    s.add('AuditLog', { action: 'STUDENT_COLLEGE_TRANSFER', entity: 'Student', entityId: st.id, userId: registrar.id, details: JSON.stringify({ summary: `انتقال من ${from.collegeName} إلى ${st.program.collegeName}` }), createdAt: at });
  });
  return { term, pastTerm: last2, students, sections, rooms, scale, components, previous };
}
