// الامتحانات: كشوف العلامات بكل مراحلها، الجداول والمقاعد والمراقبة، الاعتراضات، خطابات التكليف وسجل المتابعة.
import { norm, teacherKey } from '../../src/timetable/timetable-parse.js';
import { shownCode } from '../../src/courses/course-code.js';
import { STEPS } from '../../src/exams/tracking-calc.js';
import { isoDay, type Row, type Store, type Tx } from './lib.js';
import type { Academic, SectionCtx } from './academic.js';
import type { People } from './people.js';

export async function buildExams(s: Store, tx: Tx, a: Academic, people: People) {
  const head = people.get('exams.head'); const officers = [people.get('exams1'), people.get('exams2')]; const live = a.sections.filter((x) => !x.past && x.items.length);

  /* كشوف الفصل الحالي: كل مرحلة ممثلة */
  const stages = ['DRAFT', 'DRAFT', 'SUBMITTED', 'DEPT_APPROVED', 'DEAN_APPROVED', 'FINAL_APPROVED', 'RETURNED']; const flow = ['DRAFT', 'SUBMITTED', 'DEPT_APPROVED', 'DEAN_APPROVED', 'FINAL_APPROVED'];
  live.forEach((sec, i) => {
    if (i % 5 === 4) return; const status = stages[i % stages.length]; const partial = status === 'DRAFT' || status === 'RETURNED'; const at = -s.int(3, 12);
    const sheet = s.add('GradeSheet', { sectionId: sec.id, status, components: a.components, entryDeadline: s.at(s.int(10, 25), 20, 0), returnNote: status === 'RETURNED' ? 'يرجى مراجعة علامات أعمال السنة.' : null, submittedById: partial ? null : sec.teacher.id, submittedAt: partial ? null : s.at(at), createdById: officers[0].id, createdAt: s.at(at - 6) });
    for (const it of sec.items) {
      const mid = s.int(12, 29); const work = s.int(5, 10); const final = s.int(28, 57); const absent = !partial && s.chance(0.05);
      s.add('GradeEntry', { sheetId: sheet.id, enrollmentItemId: it.id, status: absent ? 'ABSENT' : 'NORMAL', scores: absent ? {} : partial ? { [a.components[0].id]: mid, [a.components[1].id]: work } : { [a.components[0].id]: mid, [a.components[1].id]: work, [a.components[2].id]: final }, total: absent || partial ? null : mid + work + final, createdAt: s.at(at - 5) });
    }
    const reach = status === 'RETURNED' ? 1 : flow.indexOf(status);
    for (let k = 1; k <= reach; k += 1) s.add('GradeSheetEvent', { sheetId: sheet.id, action: k === 1 ? 'SUBMITTED' : 'APPROVED', fromStatus: flow[k - 1], toStatus: flow[k], userId: k === 1 ? sec.teacher.id : head.id, createdAt: s.at(at + k - 1) });
    if (status === 'RETURNED') s.add('GradeSheetEvent', { sheetId: sheet.id, action: 'RETURNED', fromStatus: 'SUBMITTED', toStatus: 'RETURNED', userId: head.id, note: 'يرجى مراجعة علامات أعمال السنة.', createdAt: s.at(at + 1) });
  });

  /* جلسات الامتحان: نصفية منتهية، جلسة اليوم، ونهائية قادمة */
  const courses = new Map<string, SectionCtx[]>(); for (const x of live) { const k = `${x.course.id}|${x.semesterId}`; courses.set(k, [...(courses.get(k) ?? []), x]); }
  const times = [['09:00', '11:00'], ['12:00', '14:00']] as const; const inUse = new Set<string>(); const proctors = people.teachers.filter((t) => t.jobs.includes('INVIGILATOR'));
  const place = (day: number, slot: number) => a.rooms.find((r) => !inUse.has(`${day}|${slot}|${r.id}`));
  const session = (list: SectionCtx[], title: string, offset: number, status: string, slot: number) => {
    const items = list.flatMap((x) => x.items); let day = offset; let time = slot; let room = place(day, time);
    // يوم دوام، وقاعة فارغة، ولا امتحانان لنفس السنة في الوقت نفسه.
    const group = (d: number, t: number) => `${d}|${t}|G${list[0].program.id}|${list[0].level}`;
    while (offset !== 0 && ([5, 6].includes(s.day(day).getUTCDay()) || !room || inUse.has(group(day, time)))) { if (time === 0) time = 1; else { time = 0; day += 1; } room = place(day, time); }
    if (!room) return; inUse.add(`${day}|${time}|${room.id}`); inUse.add(group(day, time));
    const row = s.add('ExamSession', { courseId: list[0].course.id, semesterId: list[0].semesterId, title, date: s.day(day), startTime: times[time][0], endTime: times[time][1], status, createdById: officers[0].id, publishedAt: status === 'DRAFT' ? null : s.at(Math.min(day, 0) - 7), createdAt: s.at(Math.min(day, 0) - 12), note: status === 'CANCELLED' ? 'تأجلت الجلسة' : null });
    s.add('ExamSessionRoom', { sessionId: row.id, classroomId: room.id });
    items.forEach((it, i) => s.add('ExamSeat', { sessionId: row.id, enrollmentItemId: it.id, classroomId: room!.id, seatNumber: i + 1 }));
    const free = proctors.filter((t) => !inUse.has(`${day}|${time}|P${t.id}`)); const guards = free.length ? [free[(day + 400 + time) % free.length]] : []; if (free.length > 1) guards.push(free[(day + 401 + time) % free.length]);
    guards.forEach((t, i) => { inUse.add(`${day}|${time}|P${t.id}`); s.add('ExamInvigilator', { sessionId: row.id, classroomId: room!.id, teacherId: t.teacherId, role: i ? 'INVIGILATOR' : 'HEAD', assignedById: head.id }); });
    if (day < 0 && status === 'PUBLISHED') {
      items.forEach((it) => s.add('ExamAttendance', { sessionId: row.id, enrollmentItemId: it.id, status: s.chance(0.07) ? 'ABSENT' : 'PRESENT', recordedById: guards[0]?.id ?? head.id, createdAt: s.at(day, 11) }));
      if (guards[0] && s.chance(0.3)) { const [type, description] = s.pick([['ILLNESS', 'شعر الطالب بوعكة صحية وغادر القاعة بمرافقة المراقب.'], ['ID_ISSUE', 'لم يحضر الطالب بطاقته الجامعية وتم التحقق من هويته.'], ['CHEATING', 'ضُبطت ورقة مع الطالب وسُحبت ورقته ونُظم ضبط.'], ['DISRUPTION', 'صدور صوت هاتف محمول داخل القاعة.']] as const); s.add('ExamIncident', { sessionId: row.id, classroomId: room.id, enrollmentItemId: s.pick(items).id, type, description, reportedById: guards[0].id, createdAt: s.at(day, 11) }); }
    }
  };
  [...courses.values()].forEach((list, i) => {
    session(list, 'نصفي', -40 + (i % 9), 'PUBLISHED', i % 2);
    if (i < 2) session(list, 'عملي', 0, 'PUBLISHED', i);
    session(list, 'نهائي', 14 + (i % 11), i % 6 === 5 ? 'DRAFT' : 'PUBLISHED', i % 2);
    if (i === 3) session(list, 'مذاكرة', 5, 'CANCELLED', 0);
  });

  /* استحقاق التقدّم والمنع المالي */
  for (const [i, st] of a.students.filter((x) => x.items.length).entries()) {
    if (i % 4 === 0) for (const it of st.items) s.add('ExamEligibility', { enrollmentItemId: it.id, absencePercent: s.int(0, 24), ...(i % 24 === 0 && it === st.items[0] ? { override: 'ALLOW', overrideReason: 'عذر طبي مقبول من العمادة' } : {}), updatedById: officers[1].id });
    if (i % 14 === 3) s.add('StudentFinancialHold', { studentId: st.id, semesterId: st.semesterId, active: i % 28 === 3, reason: 'قسط مستحق غير مسدد', setById: people.get('fees').id, liftedById: i % 28 === 3 ? null : people.get('fees').id, createdAt: s.at(-15) });
  }

  /* الاعتراضات على نتائج الفصل الماضي */
  const failed = a.students.flatMap((st) => st.past.filter((r) => r.sheetId && r.score < 66).map((r) => ({ st, r }))); const outcomes = ['SUBMITTED', 'SUBMITTED', 'UNDER_REVIEW', 'REJECTED', 'ACCEPTED', 'WITHDRAWN'];
  failed.filter((_, i) => i % 4 === 0).slice(0, 24).forEach(({ st, r }, i) => {
    const status = outcomes[i % outcomes.length]; const at = -s.int(2, 45); const decided = status === 'REJECTED' || status === 'ACCEPTED';
    s.add('GradeAppeal', { studentId: st.id, courseResultId: r.resultId, courseId: r.course.id, semesterId: r.semesterId, sheetId: r.sheetId, status, reason: s.pick(['أرجو إعادة جمع علامات السؤال الثاني.', 'أعتقد أن علامة أعمال السنة لم تُحتسب.', 'أطلب إعادة تصحيح ورقتي الامتحانية.']), oldScore: r.score, newScore: status === 'ACCEPTED' ? r.score : null, response: status === 'REJECTED' ? 'تمت المراجعة والعلامة صحيحة.' : status === 'ACCEPTED' ? 'تمت المراجعة وصُححت العلامة.' : null, reviewedById: status === 'SUBMITTED' ? null : officers[0].id, decidedById: decided ? head.id : null, decidedAt: decided ? s.at(at + 2) : null, createdAt: s.at(at) });
  });

  /* خطابات التكليف وسجل المتابعة */
  const top = await tx.examLetter.aggregate({ where: { yearLabel: a.term.yearLabel }, _max: { number: true } }); let number = top._max.number ?? 0; const byTeacher = new Map<string, SectionCtx[]>(); const seen = new Set<string>();
  const specialty = (x: SectionCtx) => x.program.ownDepartment?.name ?? x.program.collegeName; const unit = (v: string) => norm(v).replace(/^(?:كليه|قسم)\s+/, ''); const keyOf = (x: SectionCtx) => [teacherKey(x.teacher.short), norm(x.course.name), unit(specialty(x)), x.level, ''].join('|');
  const known = new Set((await tx.examTrack.findMany({ where: { termId: a.term.id }, select: { rowKey: true } })).map((t) => t.rowKey));
  for (const x of live) { const k = keyOf(x); if (seen.has(k) || known.has(k)) continue; seen.add(k); byTeacher.set(x.teacher.id, [...(byTeacher.get(x.teacher.id) ?? []), x]); }
  const plainTerm = a.term.nameAr.replace(a.term.yearLabel, '').trim(); let t = 0;
  for (const list of byTeacher.values()) {
    t += 1; const issued = t % 5 !== 0; const teacher = list[0].teacher; const status = t % 3 === 0 ? 'ISSUED' : t % 3 === 1 ? 'RECEIVED' : 'SENT'; let letter: Row | null = null;
    const issuedAt = s.at(-28 + (t % 6), 10);
    if (issued) letter = s.add('ExamLetter', { termId: a.term.id, termName: plainTerm, yearLabel: a.term.yearLabel, number: ++number, teacherName: teacher.short, teacherKey: teacherKey(teacher.short), collegeId: list[0].program.collegeId, collegeName: list[0].program.collegeName, courses: list.map((x) => ({ code: shownCode(x.course.code), name: x.course.name, year: x.level, track: null, specialty: specialty(x) })), dueDate: s.day(-6), status, issuedAt, issuedById: head.id, issuedByName: head.short, sentAt: status === 'ISSUED' ? null : new Date(issuedAt.getTime() + 3_600_000), sentByName: status === 'ISSUED' ? null : officers[1].short, receivedAt: status === 'RECEIVED' ? s.at(-20) : null, receivedByName: status === 'RECEIVED' ? people.get('dean1').short : null });
    list.forEach((x, i) => {
      const track = s.add('ExamTrack', { termId: a.term.id, rowKey: keyOf(x), collegeId: x.program.collegeId, collegeName: x.program.collegeName, departmentId: x.program.ownDepartment?.id ?? null, specialty: specialty(x), yearLevel: x.level, teacherName: teacher.short, courseName: x.course.name, courseCode: shownCode(x.course.code), courseId: x.course.id, letterId: letter?.id ?? null, createdByName: officers[1].short, createdAt: issuedAt });
      const mode = (t + i) % 5; // 0 مكتمل، 1 مكتمل متأخراً، 2 قيد المتابعة، 3 متأخر، 4 لم يبدأ
      STEPS.forEach((step, k) => {
        const due = -14 + k * 3; const finished = mode === 0 || mode === 1 ? true : mode === 2 ? k < 4 : mode === 3 ? k < 1 : false; const late = mode === 1 && k % 3 === 0 ? 2 : 0; const base = mode === 0 || mode === 1 ? due - 14 : mode === 2 ? due + 6 : mode === 3 ? due - 3 : due + 16;
        const done = finished ? Math.min(0, base - 1 + late + (late ? 1 : 0)) : null; const skipped = mode === 0 && step.key === 'KEY_2';
        s.add('ExamTrackStep', { trackId: track.id, kind: step.key, dueDate: s.day(base), doneDate: skipped || done === null ? null : s.day(done), skipped, note: late ? 'تأخر التسليم بعلم رئيس القسم' : null });
        if (done !== null && !skipped && k < 3) s.add('ExamTrackLog', { trackId: track.id, kind: step.key, field: 'doneDate', newValue: isoDay(s.day(done)), byId: officers[1].id, byName: officers[1].short, createdAt: s.at(done, 12) });
      });
    });
  }
}
