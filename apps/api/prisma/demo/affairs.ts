// شؤون الطلاب: الطلبات والإحالات والوثائق والنماذج، ورسائل التواصل.
import { randomBytes } from 'node:crypto';
import { DEPT_PERMISSION, TYPES, type ReqType } from '../../src/requests/requests-defs.js';
import { isoDay, pad, type Row, type Store, type Tx } from './lib.js';
import type { Academic, StudentCtx } from './academic.js';
import type { People, Person } from './people.js';

const SUBJECTS: Record<string, string[]> = {
  DEFERMENT: ['طلب تأجيل الفصل القادم', 'تأجيل الدراسة لأسباب صحية'], WITHDRAWAL: ['طلب انسحاب من الجامعة'], COLLEGE_TRANSFER: ['طلب انتقال إلى كلية أخرى'], DATA_CORRECTION: ['تصحيح الاسم في السجل', 'تعديل رقم الهاتف', 'تصحيح تاريخ الميلاد'],
  CLEARANCE: ['طلب براءة ذمة'], ENROLLMENT_CERT: ['وثيقة قيد للسفارة', 'وثيقة قيد لجهة العمل'], TRANSCRIPT: ['كشف علامات مصدّق', 'كشف علامات للتقديم على منحة'], REGISTRATION_COMPLETION: ['استكمال أوراق التسجيل'],
};
const OPEN = ['NEW', 'ASSIGNED', 'IN_PROGRESS', 'WAITING_COMPLETION', 'REFERRED'];

export async function buildAffairs(s: Store, tx: Tx, a: Academic, people: People) {
  const services = await tx.affairsService.findMany({ where: { isActive: true }, include: { documentType: true } }); const head = people.get('affairs.head'); const year = s.today.getUTCFullYear();
  const crew = ['affairs1', 'affairs2', 'affairs3'].map((u) => people.get(u)); const staff = new Map<string, Row>();
  staff.set(head.username, s.add('AffairsStaff', { userId: head.id, isManager: true, specialization: 'إدارة شؤون الطلاب' }));
  crew.forEach((c, i) => { const row = s.add('AffairsStaff', { userId: c.id, specialization: ['التأجيل والانسحاب', 'بيانات الطلاب', 'الوثائق'][i] }); staff.set(c.username, row); services.filter((_, k) => i === 2 || k % 2 === i).forEach((v) => s.add('AffairsStaffService', { staffId: row.id, serviceId: v.id })); });

  const requestCounter = await tx.affairsRequestCounter.findUnique({ where: { year } }); const documentCounter = await tx.documentCounter.findUnique({ where: { year } }); let seq = requestCounter?.last ?? 0; let docs = documentCounter?.last ?? 0;
  const shown = a.students.filter((x) => x.show && x.items.length); const pool = a.students.filter((x) => x.status !== 'DEREGISTERED'); const total = services.length ? 110 : 0;
  for (let i = 0; i < total; i += 1) {
    const service = services[(i * 3 + (i >> 3)) % services.length]; const st = i % 4 === 3 && shown.length ? shown[(i >> 2) % shown.length] : pool[(i * 7) % pool.length]; const ago = Math.round(((total - i) / total) ** 1.4 * 150);
    const status = ago > 14 ? (i % 9 === 0 ? 'REJECTED' : i % 13 === 0 ? 'CANCELLED' : i % 17 === 0 ? 'IN_PROGRESS' : 'COMPLETED') : ['NEW', 'ASSIGNED', 'IN_PROGRESS', 'WAITING_COMPLETION', 'REFERRED', 'COMPLETED', 'IN_PROGRESS'][i % 7];
    const worker = crew[(i + (i >> 2)) % crew.length]; const assigned = status !== 'NEW'; const createdAt = s.at(-ago, s.int(8, 14)); const closed = !OPEN.includes(status); const took = Math.min(ago, s.int(1, 7)); const closedAt = closed ? s.at(-ago + took, ago === took ? 7 : 13) : null; const inPerson = i % 4 === 0;
    seq += 1; const number = `SR-${pad(year % 100, 2)}-${pad(seq, 4)}`; const subject = s.pick(SUBJECTS[service.code] ?? [service.nameAr]); const overdue = !closed && ago > service.expectedDays;
    const r = s.add('StudentRequest', { number, studentId: st.id, serviceId: service.id, status, assignedStaffId: assigned ? staff.get(worker.username)!.id : null, subject, details: `${subject} — أرجو الموافقة وشكراً لكم.`, createdByUserId: inPerson ? worker.id : st.userId, dueAt: new Date(createdAt.getTime() + service.expectedDays * 86_400_000), closedAt, decisionReason: status === 'REJECTED' ? 'الأوراق المطلوبة غير مكتملة.' : null, channel: inPerson ? 'IN_PERSON' : 'ONLINE', delayReason: overdue && i % 2 ? 'بانتظار رد جهة أخرى' : null, delayReasonAt: overdue && i % 2 ? s.at(-1) : null, delayReasonById: overdue && i % 2 ? worker.id : null, createdAt });
    const step = (o: Record<string, unknown>, day: number) => s.add('StudentRequestEvent', { requestId: r.id, visibleToStudent: true, actorUserId: worker.id, staffId: staff.get(worker.username)!.id, createdAt: day <= 0 ? createdAt : new Date(Math.min(createdAt.getTime() + day * 40_000_000, s.now.getTime())), ...o });
    step({ type: 'CREATED', toStatus: 'NEW', actorUserId: inPerson ? worker.id : st.userId, staffId: null, note: inPerson ? 'قُدّم الطلب بالنيابة عن الطالب' : null }, 0);
    if (assigned) step({ type: 'ASSIGNED', fromStatus: 'NEW', toStatus: 'ASSIGNED', actorUserId: head.id, note: 'أُسند الطلب إلى موظف مختص' }, 0.1);
    if (['IN_PROGRESS', 'WAITING_COMPLETION', 'REFERRED', 'COMPLETED', 'REJECTED'].includes(status)) step({ type: 'STATUS_CHANGED', fromStatus: 'ASSIGNED', toStatus: 'IN_PROGRESS' }, 0.3);
    if (status === 'WAITING_COMPLETION') step({ type: 'STATUS_CHANGED', fromStatus: 'IN_PROGRESS', toStatus: 'WAITING_COMPLETION', note: 'يرجى إرفاق صورة الهوية.' }, 0.6);
    if (i % 5 === 0 && assigned) step({ type: 'COMMENT', visibleToStudent: false, note: 'تم التواصل مع الطالب هاتفياً.' }, 0.5);
    if (closed) { const last = step({ type: 'STATUS_CHANGED', fromStatus: status === 'CANCELLED' ? 'ASSIGNED' : 'IN_PROGRESS', toStatus: status, note: status === 'REJECTED' ? 'الأوراق المطلوبة غير مكتملة.' : status === 'CANCELLED' ? 'أُلغي بطلب من الطالب.' : 'أُنجز الطلب.', actorUserId: status === 'CANCELLED' ? st.userId : worker.id }, 1); last.createdAt = closedAt; }
    if (status === 'REFERRED' || (closed && i % 6 === 1)) {
      const waiting = status === 'REFERRED'; const target = (['ACADEMIC_AFFAIRS', 'FINANCIAL_AFFAIRS', 'COLLEGE'] as const)[i % 3]; const by = target === 'COLLEGE' ? people.get(`advisor1`) : target === 'FINANCIAL_AFFAIRS' ? people.get('finance.officer') : people.get('academic.officer');
      s.add('RequestReferral', { requestId: r.id, mode: i % 2 ? 'OPINION' : 'EXECUTION', target, targetName: target === 'COLLEGE' ? st.program.collegeName : null, collegeId: target === 'COLLEGE' ? st.program.collegeId : null, reason: 'لبيان الرأي وفق الأنظمة', requested: 'إفادتنا بوضع الطالب', dueAt: new Date(createdAt.getTime() + 4 * 86_400_000), status: waiting ? 'PENDING' : 'ANSWERED', referredByUserId: worker.id, outcome: waiting ? null : 'APPROVED', responseNote: waiting ? null : 'لا مانع.', respondedByUserId: waiting ? null : by.id, respondedAt: waiting ? null : closedAt, createdAt: new Date(createdAt.getTime() + 3_600_000) });
      step({ type: 'REFERRAL_SENT', fromStatus: 'IN_PROGRESS', toStatus: 'REFERRED', note: 'أُحيل الطلب إلى الجهة المختصة' }, 0.5); if (!waiting) step({ type: 'REFERRAL_ANSWERED', note: 'لا مانع.', visibleToStudent: false }, 0.8);
    }
    if (i % 8 === 2) { const data = Buffer.from('مرفق تجريبي لطلب الطالب.', 'utf8'); s.add('StudentRequestAttachment', { requestId: r.id, fileName: 'مرفق-تجريبي.txt', mimeType: 'text/plain', sizeBytes: data.length, data, visibleToStudent: true, uploadedByUserId: st.userId, createdAt }); }
    if (status === 'COMPLETED' && service.documentType) { docs += 1; document(r, st, service.documentType, worker, closedAt!, number, docs); }
    if (ago < 20) s.add('AffairsNotification', { userId: st.userId, kind: 'REQUEST_CREATED', title: 'تم استلام طلبك', body: `الطلب ${number} — ${service.nameAr}`, requestId: r.id, isRead: ago > 6, createdAt });
    if (assigned && ago < 20) s.add('AffairsNotification', { userId: worker.id, kind: 'REQUEST_ASSIGNED', title: 'أُسند إليك طلب جديد', body: `الطلب ${number} — ${service.nameAr}`, requestId: r.id, isRead: ago > 4, createdAt });
    if (status === 'NEW') s.add('AffairsNotification', { userId: head.id, kind: 'REQUEST_UNASSIGNED', title: 'طلب جديد بانتظار الإسناد', body: `الطلب ${number} — ${service.nameAr}`, requestId: r.id, createdAt });
  }
  // العدّادات تُكمل من آخر رقم حتى لا يتكرر رقم مع طلب جديد.
  await tx.affairsRequestCounter.upsert({ where: { year }, create: { year, last: seq }, update: { last: seq } }); await tx.documentCounter.upsert({ where: { year }, create: { year, last: docs }, update: { last: docs } });

  function document(r: Row, st: StudentCtx, type: { id: string; nameAr: string; titleAr: string; issuingBody: string; footerNote: string | null; bodyTemplate: string; includesResults: boolean }, by: Person, at: Date, requestNumber: string, n: number) {
    const number = `DOC-${pad(year % 100, 2)}-${pad(n, 4)}`; const date = isoDay(at).split('-').reverse().join('/'); const status = ({ CONTINUING: 'مستمر', GRADUATED: 'متخرج', DEFERRED: 'مؤجل', WITHDRAWN: 'منسحب', DISMISSED: 'مفصول' } as Record<string, string>)[st.status] ?? 'قيد استكمال التسجيل';
    const info: Record<string, string> = { studentName: st.name, universityId: st.no, college: st.program.collegeName, department: st.program.departmentName, program: st.program.name, status, date }; const revoked = n % 11 === 0;
    s.add('IssuedDocument', {
      number, verificationCode: randomBytes(8).toString('hex').toUpperCase(), typeId: type.id, studentId: st.id, requestId: r.id, status: revoked ? 'REVOKED' : 'ACTIVE', issuedByUserId: by.id, issuedAt: at, revokedAt: revoked ? s.at(-1) : null, revokedReason: revoked ? 'صدرت نسخة بديلة' : null, revokedByUserId: revoked ? by.id : null, createdAt: at,
      payload: { type: { nameAr: type.nameAr, titleAr: type.titleAr, issuingBody: type.issuingBody, footerNote: type.footerNote }, student: info, body: type.bodyTemplate.replace(/\{\{(\w+)\}\}/g, (_, k: string) => info[k] ?? '—'), results: type.includesResults ? st.past.map((x) => ({ semester: st.program.levels.flatMap((l) => l.semesters).find((m) => m.id === x.semesterId)?.name ?? '', code: x.course.code, name: x.course.name, credits: x.course.credits, score: String(x.score), grade: x.label, passed: x.passed })) : null, issuedDate: date, issuedBy: by.short, requestNumber },
    });
  }

  /* النماذج الورقية: توقيعات متعددة الجهات */
  const signers: Record<string, Person> = { FINANCE: people.get('finance.officer'), EXAMS: people.get('exams1'), DEAN: people.get('dean1'), AFFAIRS: head, REGISTRY: people.get('registrar') }; const next = await s.numbers('StudentForm', `R${year}-`, 5); const types = Object.keys(TYPES) as ReqType[];
  const active = a.students.filter((x) => x.items.length); const senior = a.students.filter((x) => x.level === 4);
  const live = types.filter((t) => TYPES[t].courses === 'active');
  for (let i = 0; i < 30 + shown.length; i += 1) {
    const type = i >= 30 && live.length ? live[i % live.length] : types[i % types.length]; const def = TYPES[type]; const candidates = def.courses === 'failed' ? a.students.filter((x) => x.past.some((r) => !r.passed)) : def.courses === 'taken' ? a.students.filter((x) => x.past.length) : def.courses === 'active' ? active : senior; const st = i >= 30 && candidates.includes(shown[i - 30]) ? shown[i - 30] : candidates[(i * 5) % Math.max(1, candidates.length)]; if (!st) continue;
    const list = def.courses === 'failed' ? st.past.filter((r) => !r.passed).slice(0, 2).map((r) => r.course) : def.courses === 'taken' ? st.past.slice(0, 1).map((r) => r.course) : def.courses === 'active' ? st.items.slice(0, 1).map((r) => r.section.course) : [];
    const status = i % 3 === 0 ? 'APPROVED' : i % 7 === 5 ? 'REJECTED' : 'SUBMITTED'; const at = -s.int(1, 60); const decidedAt = status === 'SUBMITTED' ? null : s.at(at + 1, 7);
    const form = s.add('StudentForm', { number: next(), type, studentId: st.id, semesterId: st.semesterId, data: list.length ? { courses: list.map((c) => ({ id: c.id, code: c.code, name: c.name })), courseIds: list.map((c) => c.id), ...(def.kinds ? { kind: def.kinds[0].value } : {}) } : {}, status, decidedAt, createdAt: s.at(at - 1) });
    def.steps.forEach((dept, k) => { const state = status === 'APPROVED' ? 'APPROVED' : status === 'REJECTED' ? (k === 0 ? 'REJECTED' : 'PENDING') : k < i % def.steps.length ? 'APPROVED' : 'PENDING'; const by = signers[dept]; s.add('StudentFormStep', { requestId: form.id, dept, status: state, decidedById: state === 'PENDING' ? null : by.id, decidedByName: state === 'PENDING' ? null : by.short, decidedAt: state === 'PENDING' ? null : s.at(at, 7), note: state === 'REJECTED' ? 'يوجد التزام غير مستكمل.' : null }); });
  }
  void DEPT_PERMISSION;

  const messages = ['ما هي شروط القبول للعام القادم؟', 'أرغب بمعرفة أقساط الكلية.', 'كيف أحصل على كشف علامات؟', 'هل يوجد تسجيل للفصل الثاني؟', 'أريد زيارة الجامعة مع ابني.', 'هل تقبلون الطلاب المحوّلين؟'];
  messages.forEach((message, i) => { const replied = i % 3 === 0; s.add('SiteContactMessage', { name: s.pick(['زائر تجريبي', 'ولي أمر', 'طالب ثانوي']), contact: `0993300${pad(i, 3)}`, subject: 'استفسار', message, status: replied ? 'REPLIED' : i % 3 === 1 ? 'READ' : 'NEW', handledById: i % 3 === 2 ? null : people.get('site.editor').id, handledAt: i % 3 === 2 ? null : s.at(-i), replyText: replied ? 'أهلاً بك، يمكنك مراجعة مكتب القبول والتسجيل.' : null, repliedById: replied ? people.get('site.editor').id : null, repliedAt: replied ? s.at(-i) : null, createdAt: s.at(-i - 1) }); });
}
