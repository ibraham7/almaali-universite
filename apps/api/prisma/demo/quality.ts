// مكتب ضمان الجودة: مسؤولو الوحدات، معايير، دورات تقييم بكل حالاتها، أدلة، خطط تحسين، مؤشرات، وشكاوى. كلها تجريبية وليست معايير الجامعة.
import { createHash, randomBytes } from 'node:crypto';
import { scoreOf } from '../../src/quality/quality-calc.js';
import { isoDay, type Row, type Store, type Tx } from './lib.js';
import type { People, Person, Refs } from './people.js';

const STAFF: Record<string, [string, string]> = { academic: ['academic.officer', 'academic.head'], affairs: ['affairs1', 'affairs.head'], exams: ['exams1', 'exams.head'], hr: ['hr.officer', 'hr.manager'], finance: ['finance.officer', 'finance.manager'], stores: ['library2', 'stores.manager'], letters: ['diwan.officer', 'diwan.head'], support: ['site.editor', 'docs.manager'] };
// المتطلب: النص، الدليل، هل الدليل إلزامي، الوزن، المقياس المسحوب من النظام.
type Req = [string, string | null, boolean, number, string?];
const TREE: Array<[string, Array<[string, Req[]]>]> = [
  ['الحوكمة والإدارة', [['التخطيط والمتابعة', [['توجد خطة سنوية معتمدة للوحدة', 'نسخة الخطة المعتمدة', true, 3], ['تُعقد اجتماعات دورية وتوثَّق قراراتها', 'محاضر آخر ثلاثة اجتماعات', false, 1]]], ['التنظيم وتوزيع العمل', [['المهام موزعة ومعروفة لكل موظف', 'جدول توزيع المهام', false, 2]]]]],
  ['جودة الخدمات', [['سرعة الإنجاز', [['تُنجز المعاملات ضمن المهلة المحددة', null, false, 3, 'onTime'], ['نسبة إنجاز المعاملات مقبولة', null, false, 2, 'completion']]], ['رضا المستفيدين', [['يُقاس رضا المستفيدين ويُستفاد من نتائجه', 'نتائج استبيان أو تقرير', false, 2]]]]],
  ['التوثيق والسجلات', [['حفظ الوثائق', [['وثائق الوحدة محفوظة ومصنّفة', null, false, 2], ['إجراءات العمل مكتوبة ومحدّثة', 'دليل الإجراءات', true, 2]]]]],
  ['الموارد والتطوير', [['تطوير العاملين', [['يشارك العاملون في تدريب سنوي واحد على الأقل', 'كشف التدريب', false, 1]]]]],
];
const NOTES = ['الخطة تحتاج مؤشرات قياس واضحة.', 'لم تُرفق محاضر حديثة.', 'التوزيع غير مكتوب لكل الموظفين.', 'نسبة الالتزام بالمهلة دون المطلوب.', 'معاملات قديمة ما زالت مفتوحة.', 'لا يوجد قياس منتظم للرضا.', 'الأرشفة الورقية غير مكتملة.', 'دليل الإجراءات غير محدّث.', 'لم يُنفَّذ تدريب هذه السنة.'];
const FIXES = ['وضع مؤشرات قياس للخطة واعتمادها', 'توثيق محاضر الاجتماعات ورفعها', 'كتابة جدول توزيع المهام', 'متابعة أسبوعية للمعاملات المتأخرة', 'مراجعة المعاملات القديمة وإغلاقها', 'إجراء استبيان رضا قصير', 'استكمال الأرشفة وتصنيفها', 'تحديث دليل الإجراءات ونشره', 'تنظيم دورة تدريبية للعاملين'];

export async function buildQuality(s: Store, tx: Tx, people: People, refs: Refs) {
  const year = s.today.getUTCFullYear(); const office = people.get('quality'); const director = people.get('director'); const job = refs.jobs.get('QUALITY_DIRECTOR');
  if (job) s.add('RoleAssignment', { userId: director.id, jobRoleId: job, scopeType: 'UNIVERSITY', scopeId: null, startsAt: s.at(-100, 10), createdAt: s.at(-100, 10) });

  /* مسؤولو الوحدات ومديروها */
  const staffOf = (u: { moduleKey: string | null; collegeId: string | null }): [Person, Person] | null => {
    if (u.moduleKey && STAFF[u.moduleKey]) return [people.get(STAFF[u.moduleKey][0]), people.get(STAFF[u.moduleKey][1])]; if (!u.collegeId) return null;
    const dean = people.list.find((p) => p.jobs.includes('DEAN') && p.collegeId === u.collegeId); const officer = people.teachers.find((t) => t.program.collegeId === u.collegeId && t.id !== dean?.id); return dean && officer ? [officer, dean] : null;
  };
  const units = (await tx.qaUnit.findMany({ where: { isActive: true }, orderBy: [{ position: 'asc' }, { nameAr: 'asc' }] })).flatMap((u) => { const staff = staffOf(u); return staff ? [{ ...u, officer: staff[0], manager: staff[1] }] : []; });
  for (const u of units) await tx.qaUnit.update({ where: { id: u.id }, data: { officerId: u.officerId ?? u.officer.id, managerId: u.managerId ?? u.manager.id } });
  if (!units.length) return;

  /* المعايير، برموز تكمل الموجود */
  const base = Math.max(0, ...(await tx.qaStandard.findMany({ where: { level: 1 }, select: { code: true } })).map((r) => Number(r.code) || 0)); const tops: string[] = []; const reqs: Array<Record<string, unknown> & { standardId: string; code: string; standard: string; axis: string; title: string; evidenceRequired: boolean; metric: string | null; weight: number }> = [];
  TREE.forEach(([title, axes], i) => {
    const code = String(base + i + 1); const top = s.add('QaStandard', { parentId: null, level: 1, code, title, position: base + i + 1, createdAt: s.at(-400) }); tops.push(top.id);
    axes.forEach(([axis, list], j) => { const mid = s.add('QaStandard', { parentId: top.id, level: 2, code: `${code}.${j + 1}`, title: axis, position: j + 1, createdAt: s.at(-400) }); list.forEach(([text, evidence, evidenceRequired, weight, metric], k) => { const r = { code: `${code}.${j + 1}.${k + 1}`, title: text, evidence, evidenceRequired, weight, metric: metric ?? null }; const leaf = s.add('QaStandard', { ...r, parentId: mid.id, level: 3, position: k + 1, createdAt: s.at(-400) }); reqs.push({ ...r, standardId: leaf.id, standard: title, axis }); }); });
  });

  const num = { QE: await s.numbers('QaCycle', `QE-${year}-`, 3), QD: await s.numbers('QaDocument', `QD-${year}-`, 3), QF: await s.numbers('QaFinding', `QF-${year}-`, 3), QC: await s.numbers('QaComplaint', `QC-${year}-`, 3) };
  const log = (p: Person, action: string, entity: string, row: Row, details: Record<string, unknown>, at: Date) => s.add('AuditLog', { action, entity, entityId: row.id, userId: p.id, details: JSON.stringify(details), createdAt: at });
  const rate = (u: number, r: number, soft: number) => ((u * 5 + r * 3) % 11 < soft ? 'MET' : (u + r) % 4 === 1 ? 'NOT_MET' : 'PARTIAL');
  const valuesOf = (u: (typeof units)[number], i: number): Record<string, number> => (u.collegeId ? { students: 40 + i * 9, teachers: 6 + (i % 5), studentsPerTeacher: 7.5, approvedPlans: 100, passRate: 71 + i } : { requests: 60 + i * 17, completion: 70 + (i * 7) % 25, onTime: 62 + (i * 11) % 32, overdue: (i * 3) % 9, avgDays: 2.5 + (i % 4) });
  const cycle = (o: Record<string, unknown>) => { const c = s.add('QaCycle', { number: num.QE(), coverage: 'FULL', kind: 'PERIODIC', unitIds: [], standardIds: [], createdByName: office.short, ...o }); return { c, items: reqs.map((r, position) => ({ r, q: s.add('QaRequirement', { cycleId: c.id, position, standardId: r.standardId, code: r.code, standard: r.standard, axis: r.axis, title: r.title, evidence: r.evidence, evidenceRequired: r.evidenceRequired, metric: r.metric, weight: r.weight }) })) }; };
  const file = (title: string) => { const data = Buffer.from(`${title}\nملف تجريبي.`, 'utf8'); return { fileName: `${title}.txt`, mimeType: 'text/plain', sizeBytes: data.length, data }; };
  const document = (o: { title: string; category: string; unitId?: string; assessmentId?: string; requirementId?: string; actionId?: string; by: Person; at: Date; status: string; versions?: number }) => {
    const d = s.add('QaDocument', { number: num.QD(), title: o.title, category: o.category, unitId: o.unitId ?? null, assessmentId: o.assessmentId ?? null, requirementId: o.requirementId ?? null, actionId: o.actionId ?? null, status: o.status, createdById: o.by.id, createdAt: o.at }); const last = o.versions ?? 1;
    const passed = ['REVIEWED', 'APPROVED'].includes(o.status); const at = new Date(Math.min(o.at.getTime() + 2 * 86_400_000, s.now.getTime()));
    for (let v = 1; v <= last; v += 1) { const now = v === last; s.add('QaDocumentVersion', { documentId: d.id, version: v, ...file(o.title), note: v > 1 ? 'نسخة محدّثة بعد ملاحظات المكتب' : null, status: now ? o.status : 'REJECTED', uploadedByName: o.by.short, createdAt: o.at, reviewedById: now && passed ? office.id : null, reviewedByName: now && passed ? office.short : null, reviewedAt: now && passed ? at : null, approvedByName: now ? (o.status === 'APPROVED' ? director.short : o.status === 'REJECTED' ? office.short : null) : office.short, approvedAt: now && !['APPROVED', 'REJECTED'].includes(o.status) ? null : at, decisionNote: now && o.status !== 'REJECTED' ? null : 'النسخة غير موقّعة.' }); }
    return d;
  };
  // تقييم وحدة: step تحدد إلى أين وصل، وتُملأ البيانات بما يناسب ذلك.
  const assess = (x: ReturnType<typeof cycle>, i: number, step: string, o: { start: number; due: number; to?: number; soft: number }) => {
    const u = units[i]; const sent = ['SUBMITTED', 'REVIEWED', 'APPROVED', 'RETURNED'].includes(step); const rated = ['REVIEWED', 'APPROVED', 'RETURNED'].includes(step); const done = step === 'APPROVED'; const reviewed = done || step === 'REVIEWED'; const when = o.due - 4 - (i % 3); const values = valuesOf(u, i);
    const filled = step === 'OPEN' ? (i % 3) * 3 : x.items.length;
    const answers = x.items.map(({ r, q }, k) => { const rating = rate(i, k, o.soft); return { r, q, rating, text: k < filled ? (rating === 'MET' ? 'منجز وموثّق لدى الوحدة.' : rating === 'PARTIAL' ? 'منجز جزئياً، ونعمل على استكماله.' : 'قيد الإعداد.') : null, selfRating: k < filled ? (rating === 'NOT_MET' ? 'PARTIAL' : rating) : null, reviewNote: rated && rating !== 'MET' ? NOTES[k] : null }; });
    const score = done ? scoreOf(answers.map((a) => ({ weight: a.r.weight, rating: a.rating }))) : null;
    const a = s.add('QaAssessment', { cycleId: x.c.id, unitId: u.id, status: step, originalDueOn: s.day(o.due), dueOn: s.day(o.to ?? o.due), note: step === 'RETURNED' ? 'أرفقوا دليل الإجراءات المحدّث، وأكملوا البنود التي عليها ملاحظات.' : null, score, submittedAt: sent ? s.at(when, 11) : null, firstSubmitAt: sent ? s.at(when, 11) : null, firstOnTime: sent ? true : null, reviewedById: reviewed ? office.id : null, reviewedByName: reviewed ? office.short : null, reviewedAt: reviewed ? s.at(when + 2, 12) : null, approvedByName: done ? director.short : null, approvedAt: done ? s.at(when + 3, 13) : null, createdAt: s.at(o.start, 9) });
    for (const n of answers) if (n.text) s.add('QaAnswer', { assessmentId: a.id, requirementId: n.q.id, text: n.text, selfRating: n.selfRating, rating: rated ? n.rating : null, reviewNote: n.reviewNote, updatedAt: s.at(Math.min(when, -1), 10) });
    const docs = answers.filter((n) => n.r.evidenceRequired && n.text).map((n, k) => ({ n, d: document({ title: `${n.r.evidence as string} — ${u.nameAr}`, category: k ? 'POLICY' : 'PLAN', unitId: u.id, assessmentId: a.id, requirementId: n.q.id, by: u.officer, at: s.at(Math.min(when - 1, -1), 10), status: done ? 'APPROVED' : step === 'REVIEWED' ? 'REVIEWED' : step === 'RETURNED' && k ? 'REJECTED' : 'PENDING', versions: done && i % 3 === 0 ? 2 : 1 }) }));
    if (o.to && o.to > o.due) s.add('QaExtension', { assessmentId: a.id, fromDay: s.day(o.due), toDay: s.day(o.to), reason: i % 2 ? 'إجازة مسؤول الجودة في الوحدة.' : 'ضغط العمل خلال فترة الامتحانات.', byId: office.id, byName: office.short, createdAt: s.at(o.due - 1, 12) });
    if (done) { a.snapshot = { at: s.at(when + 3, 13).toISOString(), unit: u.nameAr, values, dueOn: isoDay(s.day(o.to ?? o.due)), originalDueOn: isoDay(s.day(o.due)), reviewedBy: office.short, approvedBy: director.short, score, items: answers.map((n) => ({ requirementId: n.q.id, code: n.r.code, standard: n.r.standard, axis: n.r.axis, title: n.r.title, weight: n.r.weight, metric: n.r.metric, value: n.r.metric ? values[n.r.metric] ?? null : null, text: n.text, selfRating: n.selfRating, rating: n.rating, reviewNote: n.reviewNote, docs: docs.filter((d) => d.n === n).map(({ d }) => ({ number: d.number, title: d.title, version: i % 3 === 0 ? 2 : 1, status: 'APPROVED' })) })) }; log(director, 'QA_APPROVED', 'QaAssessment', a, { title: `${u.nameAr} — ${String(x.c.title)}`, 'النتيجة': score }, s.at(when + 3, 13)); }
    return { a, u, gaps: done ? answers.filter((n) => n.rating !== 'MET') : [], at: when + 3 };
  };
  const finding = (g: ReturnType<typeof assess>, n: ReturnType<typeof assess>['gaps'][number], closed: boolean) => s.add('QaFinding', { number: num.QF(), unitId: g.u.id, assessmentId: g.a.id, requirementId: n.q.id, kind: 'GAP', severity: n.rating === 'NOT_MET' ? 'HIGH' : 'MEDIUM', title: `${n.r.code} ${n.r.title}`, description: n.reviewNote, status: closed ? 'CLOSED' : 'OPEN', createdByName: director.short, createdAt: s.at(g.at, 13), closedAt: closed ? s.at(g.at + 60, 12) : null });
  const fix = (n: { r: { code: string } }) => FIXES[reqs.findIndex((r) => r.code === n.r.code)];
  const action = (f: Row, title: string, owner: Person, due: number, status: string, o: Record<string, unknown> = {}) => s.add('QaAction', { findingId: f.id, title, ownerId: owner.id, ownerName: owner.short, dueOn: s.day(due), status, createdAt: s.at(Math.min(due - 30, -3), 11), ...o });

  /* دورة العام الماضي: مغلقة ومعتمدة كلها */
  const past = cycle({ title: `التقييم السنوي ${year - 1}`, periodFrom: s.day(-560), periodTo: s.day(-200), dueOn: s.day(-170), status: 'CLOSED', createdAt: s.at(-200), launchedAt: s.at(-198), closedAt: s.at(-160), closeNote: 'اعتُمدت كل الوحدات.' });
  units.forEach((_, i) => { const g = assess(past, i, 'APPROVED', { start: -198, due: -170, soft: 5 }); g.gaps.slice(0, 3).forEach((n, k) => { const f = finding(g, n, true); action(f, fix(n), k ? g.u.officer : g.u.manager, g.at + 45, 'EFFECTIVE', { progress: 100, result: 'نُفّذ الإجراء ووُثّق.', doneAt: s.at(g.at + 40, 12), verifiedByName: office.short, verifiedAt: s.at(g.at + 60, 12), verifyNote: 'رُوجعت الوثائق وتأكد التحسّن.' }); }); });

  /* الدورة الجارية: وحدة على الأقل في كل حالة، ومنها المتأخر والمُمدَّد */
  const now = cycle({ title: `التقييم النصفي ${year}`, periodFrom: s.day(-185), periodTo: s.day(-25), dueOn: s.day(-2), status: 'LAUNCHED', createdAt: s.at(-27), launchedAt: s.at(-24) }); log(office, 'QA_CYCLE_LAUNCHED', 'QaCycle', now.c, { title: now.c.title, 'الرقم': now.c.number, 'عدد الوحدات': units.length }, s.at(-24));
  const STEPS: Array<[string, number?]> = [['SUBMITTED'], ['APPROVED'], ['REVIEWED'], ['OPEN', 5], ['RETURNED', 6], ['OPEN'], ['UNIT_REVIEW', 3], ['APPROVED'], ['SUBMITTED'], ['OPEN', 4]];
  let k = 0; let first: Row | undefined;
  units.forEach((_, i) => { const [step, to] = STEPS[i % STEPS.length]; const g = assess(now, i, step, { start: -24, due: -2, to, soft: 7 }); g.gaps.forEach((n) => {
    const f = finding(g, n, false); first ??= f; k += 1; if (k % 5 === 1) action(f, fix(n), g.u.officer, 12, 'IN_PROGRESS', { progress: 40, result: 'أُنجز نحو نصف العمل.' }); else if (k % 5 === 2) { const x = action(f, fix(n), g.u.manager, -1, 'DONE', { progress: 100, result: 'نُفّذ الإجراء ووُثّق.', doneAt: s.at(-1, 12) }); document({ title: `وثيقة تنفيذ الإجراء — ${g.u.nameAr}`, category: 'EVIDENCE', unitId: g.u.id, actionId: x.id, by: g.u.manager, at: s.at(-1, 11), status: 'PENDING' }); } else if (k % 5 === 3) action(f, fix(n), people.get('employee1'), -1, 'PLANNED', { progress: 0 }); else if (k % 5 === 4) action(f, fix(n), g.u.officer, 25, 'PLANNED', { progress: 0 });
  }); });
  s.add('QaFinding', { number: num.QF(), unitId: units[units.length - 1].id, kind: 'OBSERVATION', severity: 'LOW', title: 'لوحة الإعلانات لا تعرض المواعيد الحالية', description: 'لوحظ ذلك أثناء زيارة الوحدة.', status: 'OPEN', createdByName: office.short, createdAt: s.at(-6, 12) });
  s.add('QaCycle', { number: num.QE(), title: 'تقييم استثنائي للتوثيق', coverage: 'CUSTOM', kind: 'EXCEPTIONAL', reason: 'ملاحظات متكررة على حفظ الوثائق.', unitIds: units.slice(0, 2).map((u) => u.id), standardIds: [tops[2]], periodFrom: s.day(-60), periodTo: s.day(-1), dueOn: s.day(30), status: 'DRAFT', createdByName: office.short, createdAt: s.at(-1) });

  /* وثائق المكتب */
  document({ title: 'سياسة ضمان الجودة', category: 'POLICY', by: office, at: s.at(-300, 10), status: 'APPROVED', versions: 2 }); document({ title: 'محضر اجتماع لجنة الجودة', category: 'MINUTES', by: office, at: s.at(-12, 10), status: 'REVIEWED' }); document({ title: 'تقرير الجودة السنوي', category: 'REPORT', by: office, at: s.at(-150, 10), status: 'APPROVED' });

  /* الأهداف والمؤشرات، بقياسات ستة أشهر سابقة */
  const affairs = units.find((u) => u.moduleKey === 'affairs') ?? units[0]; const college = units.find((u) => u.collegeId);
  const goal = (title: string, parentId: string | null = null, unitId: string | null = null) => s.add('QaGoal', { kind: parentId ? 'OPERATIONAL' : 'STRATEGIC', parentId, unitId, title, startsOn: s.day(-200), endsOn: s.day(530), status: 'ACTIVE', createdAt: s.at(-200) });
  const kpi = (goalRow: Row, title: string, target: number, values: number[], o: Record<string, unknown> = {}) => { const p = s.add('QaKpi', { goalId: goalRow.id, unitId: null, title, suffix: '%', direction: 'UP', baseline: null, target, metric: null, createdAt: s.at(-190), ...o }); values.forEach((value, i) => s.add('QaKpiReading', { kpiId: p.id, month: new Date(Date.UTC(year, s.today.getUTCMonth() - values.length + i, 1)), value, auto: Boolean(o.metric), byName: o.metric ? null : office.short, createdAt: s.at(-(values.length - i) * 30 + 3) })); };
  const g1 = goal('رفع جودة الخدمات المقدمة للطلاب'); const g2 = goal('تطوير جودة التعليم'); const o1 = goal('تسريع إنجاز معاملات الطلاب', g1.id, affairs.id); const o2 = goal('رفع نسب النجاح في المقررات', g2.id, college?.id ?? null);
  kpi(g1, 'رضا الطلاب عن الخدمات', 80, [62, 64, 67, 71, 74, 78], { baseline: 60 }); kpi(o1, 'نسبة إنجاز المعاملات', 85, [66, 69, 70, 74, 73, 76], affairs.moduleKey ? { unitId: affairs.id, metric: 'completion' } : {}); kpi(o1, 'متوسط أيام إنجاز المعاملة', 3, [6, 5.5, 5, 4.6, 4.1, 3.9], affairs.moduleKey ? { unitId: affairs.id, metric: 'avgDays', suffix: 'يوم', direction: 'DOWN' } : { suffix: 'يوم', direction: 'DOWN' });
  kpi(o2, 'نسبة النجاح في المقررات', 75, [68, 70, 71, 74, 76, 78], college ? { unitId: college.id, metric: 'passRate' } : {}); kpi(g2, 'مقررات حُدّث توصيفها هذه السنة', 90, [20, 28, 35, 41, 48, 55], { baseline: 10 });

  /* الشكاوى والمقترحات. المجهولة بلا أي معرّف وباليوم فقط */
  const hash = () => createHash('sha256').update(randomBytes(24)).digest('hex'); const step = (c: Row, kind: string, body: string, day: number, byName: string | null, visible = false) => s.add('QaComplaintStep', { complaintId: c.id, kind, body, byName, visible, createdAt: c.anonymous ? s.day(day) : s.at(day, 11) });
  const complaint = (kind: string, category: string, subject: string, body: string, day: number, status: string, who: Person | null, o: Record<string, unknown> = {}) => s.add('QaComplaint', { number: num.QC(), trackHash: hash(), kind, category, subject, body, anonymous: !who, submitterId: who?.id ?? null, submitterName: who?.short ?? null, confidential: true, priority: 'NORMAL', status, createdAt: who ? s.at(day, 10) : s.day(day), closedAt: ['ANSWERED', 'CLOSED'].includes(status) ? s.at(day + 4, 12) : null, ...o });
  complaint('COMPLAINT', 'ADMIN', 'تأخر وثيقة القيد', 'قدّمت الطلب قبل أسبوعين ولم تصدر الوثيقة.', -1, 'NEW', null); complaint('SUGGESTION', 'FACILITIES', 'زيادة مقاعد المكتبة', 'المقاعد لا تكفي في فترة الامتحانات.', -2, 'NEW', people.get('employee2'));
  const r1 = complaint('COMPLAINT', 'EXAMS', 'تداخل موعد امتحانين', 'موعدا امتحانين في اليوم والساعة نفسها.', -6, 'REFERRED', people.get('employee1'), { unitId: units.find((u) => u.moduleKey === 'exams')?.id ?? units[0].id, priority: 'HIGH' }); step(r1, 'REFERRED', 'يرجى بيان سبب التداخل والحل المقترح.', -5, office.short);
  const r2 = complaint('COMPLAINT', 'CONDUCT', 'أسلوب الرد على المراجعين', 'أسلوب الرد غير لائق عند المراجعة.', -9, 'IN_REVIEW', null); step(r2, 'MESSAGE', 'في أي مكتب وأي يوم حدث ذلك؟ يمكنك الإضافة برمز المتابعة.', -8, office.short, true);
  complaint('SUGGESTION', 'ACADEMIC', 'نشر توصيف المقررات', 'نشر التوصيف قبل بداية التسجيل يساعد الطلاب.', -25, 'ANSWERED', people.get('secretary'), { reply: 'اعتُمد المقترح، ويُنشر التوصيف قبل التسجيل القادم.' }); complaint('COMPLAINT', 'FINANCE', 'خطأ في إيصال الدفع', 'المبلغ في الإيصال لا يطابق المدفوع.', -40, 'ANSWERED', null, { reply: 'صُحّح الإيصال. يرجى مراجعة الصندوق لاستلامه.' });
  complaint('COMPLAINT', 'OTHER', 'رسالة مكررة', 'الرسالة نفسها أُرسلت سابقاً.', -39, 'CLOSED', null, { reply: 'مكررة، والمتابعة على الشكوى الأولى.' });
}
