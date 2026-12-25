// الموارد البشرية: عقود وقرارات ومؤهلات ودوام وإجازات وطلبات ونصاب وبنود رواتب.
import { HR_TYPES, type HrType } from '../../src/hr-requests/hr-defs.js';
import { isoDay, type Store, type Tx } from './lib.js';
import type { Academic } from './academic.js';
import type { Names, People, Refs } from './people.js';
import { monthOf } from './finance.js';

const DEPT_LABEL: Record<string, string> = { USER: 'المدير المباشر', HR: 'الموارد البشرية', DIRECTOR: 'الإدارة' };

export async function buildHr(s: Store, tx: Tx, a: Academic, people: People, refs: Refs, names: Names, employeeNo: () => string) {
  const manager = people.get('hr.manager'); const officer = people.get('hr.officer'); const director = people.get('director'); const year = s.today.getUTCFullYear(); const L = refs.lookup;
  const nextContract = await s.numbers('HrContract', `EC${year}-`, 4); const nextLeave = await s.numbers('HrLeaveRequest', `L${year}-`, 4); const list = people.list; const date = (v: unknown) => v as Date;

  list.forEach((p, i) => {
    const hired = date(p.employee.hireDate); const e = p.employee.id;
    const ends = i % 9 === 2 ? 18 : i % 9 === 5 ? -6 : 120 + i * 5; const contract = s.add('HrContract', { number: nextContract(), employeeId: e, typeId: L('CONTRACT_TYPE', p.category === 'ACADEMIC' && i % 4 === 0 ? 'محاضر بالساعات' : 'دوام كامل'), statusId: L('CONTRACT_STATUS', 'ساري'), startDate: s.day(ends - 365), endDate: s.day(ends), weeklyHours: 35, createdByName: officer.short, createdAt: s.at(-365 + (i % 30)) });
    if (i % 5 === 0) s.add('HrContract', { number: nextContract(), employeeId: e, typeId: L('CONTRACT_TYPE', 'عقد مؤقت'), statusId: L('CONTRACT_STATUS', 'منتهٍ'), startDate: s.day(ends - 730), endDate: s.day(ends - 366), createdByName: officer.short, createdAt: s.at(-700) }); void contract;
    s.add('HrDecision', { employeeId: e, typeId: L('DECISION', 'قرار تعيين'), number: `ق-${100 + i}`, decidedAt: hired, effectiveAt: hired, before: {}, after: { changes: [{ label: 'المسمى الوظيفي', from: 'غير محدد', to: p.jobTitle }] }, appliedAt: hired, createdById: manager.id, createdByName: manager.short, createdAt: hired });
    if (i % 6 === 1) s.add('HrDecision', { employeeId: e, typeId: L('DECISION', 'كتاب شكر'), number: `ش-${i}`, decidedAt: s.day(-40), effectiveAt: s.day(-40), before: {}, after: { changes: [] }, appliedAt: s.at(-40), note: 'تقديراً للجهود المبذولة.', createdById: manager.id, createdByName: manager.short, createdAt: s.at(-40) });
    const degree = p.category === 'ACADEMIC' ? (p.short.startsWith('أ.') ? 'ماجستير' : 'دكتوراه') : i % 3 ? 'إجازة جامعية' : 'معهد متوسط'; s.add('HrQualification', { employeeId: e, degreeId: L('DEGREE', degree), title: `${degree} في ${p.category === 'ACADEMIC' ? 'الاختصاص' : 'الإدارة'}`, institution: 'جامعة تجريبية', country: 'سوريا', grantedAt: new Date(hired.getTime() - 400 * 86_400_000), grade: s.pick(['جيد جداً', 'ممتاز', 'جيد']) });
    s.add('HrCareerRecord', { employeeId: e, kind: 'SKILL', title: s.pick(['العمل ضمن فريق', 'إدارة الوقت', 'استخدام الحاسوب', 'اللغة الإنكليزية']) }); if (i % 2 === 0) s.add('HrCareerRecord', { employeeId: e, kind: p.category === 'ACADEMIC' ? 'TEACHING' : 'PROFESSIONAL', title: p.category === 'ACADEMIC' ? 'تدريس جامعي' : 'عمل إداري', organization: 'جهة عمل سابقة', fromDate: new Date(hired.getTime() - 1500 * 86_400_000), toDate: new Date(hired.getTime() - 60 * 86_400_000) }); s.add('HrCareerRecord', { employeeId: e, kind: 'TRAINING', title: 'دورة في مهارات التواصل', organization: 'مركز تدريب', fromDate: s.day(-210), toDate: s.day(-205) });
    if (i % 5 === 3) s.add('HrPayItem', { employeeId: e, typeId: L('PAY_ITEM', 'بدل نقل'), value: 25, fromMonth: monthOf(s.day(-200)), createdByName: manager.short }); if (i % 7 === 4) s.add('HrPayItem', { employeeId: e, typeId: L('PAY_ITEM', 'مكافأة'), value: 60, fromMonth: monthOf(s.today), toMonth: monthOf(s.today), note: 'مكافأة نهاية العام', createdByName: manager.short });
  });

  /* موظفون سابقون أو منقطعون بلا حسابات */
  for (const [i, status] of (['مستقيل', 'متقاعد', 'إجازة بلا راتب', 'منتهي العقد']).entries()) { const gender = i % 2 ? 'FEMALE' as const : 'MALE' as const; const nm = names.next(gender); const ended = i !== 2; const e = s.add('HrEmployee', { number: employeeNo(), fullName: nm.full, fatherName: nm.father, gender, nationality: 'سوري', category: 'ADMIN', classificationId: L('CLASSIFICATION', 'إداري'), jobTitleId: L('JOB_TITLE', 'موظف'), statusId: L('STATUS', status), unitId: L('UNIT', 'شؤون الطلاب'), hireDate: s.day(-2200 + i * 200), startDate: s.day(-2195 + i * 200), endDate: ended ? s.day(-70 + i * 10) : null, createdAt: s.at(-400) }); s.add('HrDecision', { employeeId: e.id, typeId: L('DECISION', ended ? 'انتهاء خدمة' : 'تغيير الحالة الوظيفية'), number: `إ-${i + 1}`, decidedAt: s.day(-72 + i * 10), effectiveAt: s.day(-70 + i * 10), before: {}, after: { changes: [{ label: 'الحالة الوظيفية', from: 'على رأس عمله', to: status }] }, appliedAt: s.at(-70 + i * 10), createdById: manager.id, createdByName: manager.short, createdAt: s.at(-72 + i * 10) }); }

  /* الإجازات: معتمدة وقيد الاعتماد ومرفوضة ومعادة */
  const types = await tx.hrLeaveType.findMany({ where: { isActive: true } }); const typeOf = (n: string) => types.find((t) => t.nameAr === n); const off = new Map<string, Array<[number, number]>>();
  for (const p of list) for (const t of types) if (t.annualBalance !== null && !t.gender && t.unit === 'DAY') s.add('HrLeaveBalance', { employeeId: p.employee.id, typeId: t.id, year, granted: Number(t.annualBalance), carried: t.nameAr === 'إجازة سنوية' ? s.int(0, 5) : 0 });
  const workdays = (from: number, to: number) => { let n = 0; for (let d = from; d <= to; d += 1) if (![5, 6].includes(s.day(d).getUTCDay())) n += 1; return Math.max(1, n); };
  // لكل مدير طلب واحد على الأقل بانتظار اعتماده.
  const firstOf = new Map<string, string>(); for (const p of list) if (p.manager && !firstOf.has(p.manager)) firstOf.set(p.manager, p.username);
  list.filter((p) => p.username !== 'admin').forEach((p, i) => {
    const plans: Array<[string, number, number, string]> = []; if (i % 2 === 0) plans.push(['إجازة سنوية', -s.int(35, 110), s.int(1, 4), 'APPROVED']); if (i % 3 === 1) plans.push(['إجازة مرضية', -s.int(12, 30), 1, 'APPROVED']); if (i % 6 === 2) plans.push(['إجازة سنوية', s.int(4, 12), 2, 'SUBMITTED']); if (firstOf.get(p.manager ?? '') === p.username) plans.push(['إجازة سنوية', 6, 1, 'WAITING']); if (i % 14 === 3) plans.push(['إجازة طارئة', 3, 0, 'SUBMITTED']); if (i % 13 === 5) plans.push(['إجازة سنوية', -8, 1, 'REJECTED']); if (i % 17 === 6) plans.push(['إجازة سنوية', 9, 3, 'RETURNED']); if (i % 11 === 7) plans.push(['إجازة سنوية', -1, 2, 'APPROVED']);
    for (const [name, from0, length, kind] of plans) {
      const status = kind === 'WAITING' ? 'SUBMITTED' : kind;
      const t = typeOf(name); if (!t) continue; const from = s.workday(from0); const to = from + length; if (s.day(from).getUTCFullYear() !== year) continue; const until = s.day(to).getUTCFullYear() !== year ? from : to; const boss = p.manager ? people.by.get(p.manager) : null; const at = Math.min(-1, from - 5);
      const path = t.approvalPath.map((k) => (k === 'MANAGER' ? (boss ? { key: 'USER', label: `المدير المباشر (${boss.name})`, userId: boss.id, who: boss.short } : { key: 'HR', label: 'الموارد البشرية', userId: null, who: officer.short }) : { key: k, label: DEPT_LABEL[k] ?? k, userId: null, who: k === 'DIRECTOR' ? director.short : manager.short })).filter((x, k, l) => !k || x.key !== l[k - 1].key);
      const reached = status === 'APPROVED' ? path.length : kind === 'SUBMITTED' ? i % path.length : 0; const steps = path.map(({ who, ...x }, k) => (k < reached ? { ...x, status: 'APPROVED', by: who, at: s.at(at + 1, 9 + k).toISOString(), note: null } : k === reached && status === 'REJECTED' ? { ...x, status: 'REJECTED', by: who, at: s.at(at + 1, 9).toISOString(), note: 'ضغط العمل في هذه الفترة' } : { ...x, status: 'PENDING' }));
      const history = [{ at: s.at(at, 9).toISOString(), by: p.short, action: 'قدّم الطلب' }, ...path.slice(0, reached).map((x, k) => ({ at: s.at(at + 1, 9 + k).toISOString(), by: x.who, action: 'وافق على الطلب' })), ...(status === 'REJECTED' ? [{ at: s.at(at + 1, 9).toISOString(), by: path[0].who, action: 'رفض الطلب', note: 'ضغط العمل في هذه الفترة' }] : status === 'RETURNED' ? [{ at: s.at(at + 1, 9).toISOString(), by: path[0].who, action: 'أعاد الطلب للاستكمال', note: 'يرجى ذكر من ينوب عنك' }] : [])];
      s.add('HrLeaveRequest', { number: nextLeave(), employeeId: p.employee.id, typeId: t.id, fromDate: s.day(from), toDate: s.day(until), amount: workdays(from, until), reason: s.pick(['ظرف عائلي', 'سفر', 'راحة', 'مراجعة طبية']), status, steps, currentStep: Math.min(reached, path.length - 1), history, createdById: p.id, createdByName: p.short, createdAt: s.at(at) }); if (status === 'APPROVED') off.set(p.username, [...(off.get(p.username) ?? []), [from, until]]);
    }
  });

  /* الدوام: ستون يوماً */
  const holidays = new Set([-20, -19]); s.add('HrHoliday', { nameAr: 'عطلة رسمية', fromDate: s.day(-20), toDate: s.day(-19) });
  for (let o = -60; o <= 0; o += 1) {
    if ([5, 6].includes(s.day(o).getUTCDay()) || holidays.has(o)) continue;
    list.forEach((p, i) => {
      if ((off.get(p.username) ?? []).some(([f, t]) => o >= f && o <= t)) return; const absent = s.chance(0.025); const late = s.chance(i % 8 === 3 ? 0.3 : 0.07); const minute = late ? s.int(20, 55) : s.int(0, 12); const early = !late && s.chance(0.6);
      s.add('HrAttendance', { employeeId: p.employee.id, date: s.day(o), absent, excused: absent && s.chance(0.3), checkIn: absent ? null : early ? `07:${40 + s.int(0, 19)}` : `08:${String(minute).padStart(2, '0')}`, checkOut: absent || (o === 0) ? null : `15:${String(s.int(0, 40)).padStart(2, '0')}`, source: 'IMPORT', note: absent ? 'لم يحضر' : null, createdByName: officer.short, createdAt: s.at(o, 15) });
    });
  }

  /* النصاب التدريسي وطلبات الموظفين */
  for (const t of people.teachers) { const mine = a.sections.filter((x) => !x.past && x.teacher.id === t.id); mine.forEach((x) => s.add('HrLoadAssignment', { termId: a.term.id, employeeId: t.employee.id, sectionId: x.id, typeId: L('LOAD_TYPE', 'نظري'), title: x.course.name, hours: x.course.credits, createdByName: officer.short })); s.add('HrLoadAssignment', { termId: a.term.id, employeeId: t.employee.id, typeId: L('LOAD_TYPE', 'ساعات مكتبية'), title: 'ساعات مكتبية', hours: 2, createdByName: officer.short }); }
  const nextRequest = await s.numbers('HrRequest', `H${year}-`, 5); const by: Record<string, typeof manager> = { HR: manager, DIRECTOR: director, FINANCE: people.get('finance.officer') }; const month = monthOf(s.today);
  const samples: Array<[HrType, number | null, Record<string, unknown>]> = [['PAPER_MISSION', null, { date: isoDay(s.day(-4)), kind: 'FORGOT_IN', timeIn: '08:00', reason: 'نسيت البصم عند الدخول' }], ['OVERTIME', 60, { date: isoDay(s.day(-7)), hours: 4, description: 'عمل إضافي لتحضير الامتحانات' }], ['EXPENSE_REQUEST', 35, { expenseKind: 'TRAVEL', date: isoDay(s.day(-9)), description: 'أجور نقل لمهمة رسمية' }], ['MONTHLY_ADVANCE', 150, { forMonth: month, reason: 'ظرف طارئ' }], ['PURCHASE_ASSET', 240, { item: 'طابعة', quantity: 1, reason: 'الطابعة الحالية معطلة' }], ['LOAN', 600, { months: 6, reason: 'مصاريف علاج' }], ['SECONDARY_WORK', 80, { date: isoDay(s.day(-15)), description: 'ترجمة وثائق رسمية', beneficiary: 'رئاسة الجامعة' }], ['CUSTODY_SETTLEMENT', null, { custodyDate: isoDay(s.day(-25)), custodyAmount: 150, spentAmount: 120, returnedAmount: 30, details: 'قرطاسية وضيافة بفواتير' }]];
  for (let i = 0; i < list.length; i += 1) {
    const [type, amount, data] = samples[i % samples.length]; const p = list[i]; const def = HR_TYPES[type]; const state = i % 4 === 0 ? 'APPROVED' : i % 9 === 5 ? 'REJECTED' : 'SUBMITTED'; const at = -s.int(1, 40);
    const r = s.add('HrRequest', { number: nextRequest(), type, userId: p.id, userName: p.short, data, amount, status: state, decidedAt: state === 'SUBMITTED' ? null : s.at(at + 1, 7), createdAt: s.at(at - 1) });
    def.steps.forEach((dept, k) => { const status = state === 'APPROVED' ? 'APPROVED' : state === 'REJECTED' ? (k ? 'PENDING' : 'REJECTED') : k < i % def.steps.length ? 'APPROVED' : 'PENDING'; const w = by[dept]; s.add('HrRequestStep', { requestId: r.id, dept, status, decidedById: status === 'PENDING' ? null : w.id, decidedByName: status === 'PENDING' ? null : w.short, decidedAt: status === 'PENDING' ? null : s.at(at, 7), note: status === 'REJECTED' ? 'يرجى إرفاق المبررات.' : null }); });
  }
  s.add('AffairsNotification', { userId: manager.id, kind: 'HR_LEAVE', title: 'طلب إجازة سنوية جديد', body: `${people.get('affairs1').name} — بانتظار الاعتماد`, link: '/my-file?tab=approvals', createdAt: s.at(-1) });
}
