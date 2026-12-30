import { tr, trLater } from '../i18n/index.js';
import { BadRequestException, ConflictException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { zipSync } from 'fflate';
import type { Prisma } from '../generated/prisma/client.js';
import { AccessControlService, type Actor } from '../access-control/access-control.service.js';
import { notifyAfter } from '../notifications/notify.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { localToday } from '../teaching/attendance-calc.js';
import type { UploadedBinary } from '../site/site-media.service.js';
import { fillTemplate, inspectTemplate, starterTemplate, type LetterRow } from './letter-docx.js';
import { ExamTrackingService, day, iso, isDate } from './exam-tracking.service.js';
import { TeachingDirectoryService, scopeGate, type DirectoryRow } from './teaching-directory.js';

export const LETTER = { view: 'results.exam_letters.view', create: 'results.exam_letters.create', receive: 'results.exam_letters.approve', template: 'results.exam_letters.manage' };
const ALL = Object.values(LETTER);
type Course = { name: string; code: string | null; specialty: string | null; year: number | null; track: string | null };
const YEARS = ['', 'الأولى', 'الثانية', 'الثالثة', 'الرابعة', 'الخامسة', 'السادسة'];
const dmy = (s: string) => s.split('-').reverse().join('/');
const fail = (e: unknown): never => { throw new BadRequestException(e instanceof Error ? e.message : tr('exams:theFileCouldNotBeRead')); };
const courseOf = (r: DirectoryRow): Course => ({ name: r.course, code: r.code, specialty: r.specialty, year: r.year, track: r.track });
type LetterData = { number: string; date: string; teacherName: string; collegeName: string | null; termName: string; yearLabel: string; dueDate: string; courses: Course[] };

@Injectable()
export class ExamLettersService {
  constructor(private readonly prisma: PrismaService, private readonly access: AccessControlService, private readonly directory: TeachingDirectoryService, private readonly tracking: ExamTrackingService) {}

  private audit(userId: string, action: string, entityId: string, details: unknown) { return this.prisma.auditLog.create({ data: { action, entity: 'ExamLetter', entityId, userId, details: JSON.stringify(details) } }); }

  /* ---------- القالب ---------- */
  private latest() { return this.prisma.examLetterTemplate.findFirst({ orderBy: { createdAt: 'desc' } }); }
  async template() { const t = await this.prisma.examLetterTemplate.findFirst({ orderBy: { createdAt: 'desc' }, select: { id: true, fileName: true, uploadedByName: true, createdAt: true } }); return { current: t }; }
  async templateFile() { const t = await this.latest(); return { name: t?.fileName ?? 'قالب خطاب التكليف (مبدئي).docx', data: t ? Buffer.from(t.data) : starterTemplate() }; }
  async uploadTemplate(actor: Actor, f?: UploadedBinary) {
    if (!f?.buffer?.length) throw new BadRequestException(tr('exams:chooseTheTemplateFile'));
    let info: ReturnType<typeof inspectTemplate>; try { info = inspectTemplate(f.buffer); } catch (e) { return fail(e); }
    if (info.unknown.length) throw new BadRequestException(tr('exams:unknownFieldsInTheTemplateV0Check', { v0: info.unknown.join(tr('common:listSeparator')) }));
    if (info.missing.length) throw new BadRequestException(tr('exams:theTemplateIsMissingEssentialFieldsV0', { v0: info.missing.map((m) => `{{${m}}}`).join(tr('common:listSeparator')) }));
    const fileName = Buffer.from(f.originalname ?? 'template.docx', 'latin1').toString('utf8'); const name = fileName.includes('\uFFFD') ? f.originalname ?? 'template.docx' : fileName;
    const t = await this.prisma.examLetterTemplate.create({ data: { fileName: name.slice(0, 150), data: new Uint8Array(f.buffer), uploadedById: actor.id, uploadedByName: await this.tracking.nameOf(actor.id) }, select: { id: true } });
    await this.audit(actor.id, 'EXAM_LETTER_TEMPLATE_UPLOADED', t.id, { fileName: name }); return { ok: true, found: info.found };
  }

  private render(template: Uint8Array, l: LetterData) {
    const rows: LetterRow[] = l.courses.map((c, i) => ({ م: String(i + 1), المادة: c.name, 'رمز المادة': c.code ?? '—', الاختصاص: [c.specialty, c.track].filter(Boolean).join('، ') || '—', السنة: c.year ? YEARS[c.year] ?? String(c.year) : '—' }));
    return fillTemplate(template, { 'رقم الخطاب': l.number, 'تاريخ الخطاب': dmy(l.date), 'اسم المدرّس': l.teacherName, الكلية: l.collegeName ?? '—', الفصل: l.termName, 'العام الدراسي': l.yearLabel, 'آخر موعد': dmy(l.dueDate), المواد: rows.map((r) => `${r.المادة} (${r.الاختصاص}، السنة ${r.السنة})`).join('\n') }, rows);
  }

  /* ---------- الترشيح والمعاينة والإصدار ---------- */
  async candidates(actor: Actor, termId: string) {
    await this.tracking.term(termId); const d = await this.directory.list(actor, termId, [LETTER.create]);
    const issued = await this.prisma.examTrack.findMany({ where: { termId, letterId: { not: null } }, select: { rowKey: true, letter: { select: { number: true } } } }); const map = new Map(issued.map((t) => [t.rowKey, t.letter!.number]));
    return { timetable: d.timetable, rows: d.rows.filter((r) => r.teacher).map((r) => ({ ...r, letter: map.get(r.key) ?? null })), withoutTeacher: d.rows.filter((r) => !r.teacher).length };
  }

  // البيانات تُقرأ من الخادم دائماً؛ الواجهة ترسل مفاتيح الأسطر المختارة فقط. خطاب واحد لكل مدرّس في كل كلية.
  private async plan(actor: Actor, b: Record<string, unknown>) {
    const term = await this.tracking.term(b.termId, true); const dueDate = String(b.dueDate ?? ''); if (!isDate(dueDate)) throw new BadRequestException(tr('exams:setTheDeadlineForSubmittingTheQuestions'));
    if (dueDate < localToday()) throw new BadRequestException(tr('exams:theDeadlineForSubmittingTheQuestionsCannot'));
    const keys = new Set(Array.isArray(b.keys) ? b.keys.map(String) : []); if (!keys.size) throw new BadRequestException(tr('exams:chooseAtLeastOneCourse'));
    const rows = (await this.directory.list(actor, term.id, [LETTER.create])).rows.filter((r) => r.teacher && keys.has(r.key)); if (rows.length !== keys.size) throw new ConflictException(tr('exams:theDetailsOfSomeSelectedCoursesHave'));
    const groups = new Map<string, DirectoryRow[]>(); for (const r of rows) { const k = `${r.teacherKey}|${r.collegeId ?? `~${r.specialty}`}`; groups.set(k, [...(groups.get(k) ?? []), r]); }
    return { term, dueDate, groups: [...groups.values()] };
  }
  private data(p: { term: { nameAr: string; yearLabel: string }; dueDate: string }, g: DirectoryRow[], number: string): LetterData { return { number, date: localToday(), teacherName: g[0].teacher!, collegeName: g[0].college ?? g[0].specialty, termName: p.term.nameAr.replace(p.term.yearLabel, '').trim() || p.term.nameAr, yearLabel: p.term.yearLabel, dueDate: p.dueDate, courses: g.map(courseOf) }; }

  async preview(actor: Actor, b: Record<string, unknown>) { const p = await this.plan(actor, b); const t = await this.templateFile(); return this.render(t.data, this.data(p, p.groups[0], 'يُحدَّد عند الإصدار')); }

  async issue(actor: Actor, b: Record<string, unknown>) {
    const p = await this.plan(actor, b); const byName = await this.tracking.nameOf(actor.id);
    const ids = await this.prisma.$transaction(async (tx) => {
      // قفل على ترقيم العام: لا يصدر خطابان بالرقم نفسه ولا خطابان لمادة واحدة.
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`exam-letter:${p.term.yearLabel}`}))`;
      const dup = await tx.examTrack.findFirst({ where: { termId: p.term.id, rowKey: { in: p.groups.flat().map((r) => r.key) }, letterId: { not: null } }, include: { letter: { select: { number: true } } } });
      if (dup) throw new ConflictException(tr('exams:letterNumberNumberHasAlreadyBeenIssued', { courseName: dup.courseName, teacherName: dup.teacherName, number: dup.letter!.number }));
      const template = await tx.examLetterTemplate.findFirst({ orderBy: { createdAt: 'desc' }, select: { id: true } });
      let number = (await tx.examLetter.aggregate({ where: { yearLabel: p.term.yearLabel }, _max: { number: true } }))._max.number ?? 0; const out: string[] = [];
      for (const g of p.groups) {
        const d = this.data(p, g, String(++number));
        const l = await tx.examLetter.create({ data: { termId: p.term.id, termName: d.termName, yearLabel: d.yearLabel, number, teacherName: d.teacherName, teacherKey: g[0].teacherKey, collegeId: g[0].collegeId, collegeName: d.collegeName, courses: d.courses as unknown as Prisma.InputJsonValue, dueDate: day(p.dueDate), templateId: template?.id ?? null, issuedById: actor.id, issuedByName: byName } });
        await this.tracking.attachLetter(tx, { termId: p.term.id, rows: g, letterId: l.id, number, dueDate: p.dueDate, by: { id: actor.id, name: byName } }); out.push(l.id);
      }
      return out;
    }, { timeout: 60_000 });
    await this.audit(actor.id, 'EXAM_LETTERS_ISSUED', ids[0], { count: ids.length, term: p.term.nameAr, dueDate: p.dueDate });
    return { issued: ids.length, ids, ...(b.send ? await this.act(actor, { ids, action: 'SEND' }) : {}) };
  }

  /* ---------- الأرشيف والحالة ---------- */
  async list(actor: Actor, q: Record<string, string>) {
    const gate = scopeGate(this.access, actor, ALL); const create = scopeGate(this.access, actor, [LETTER.create]); const receive = scopeGate(this.access, actor, [LETTER.receive]); const viewer = await this.access.has(actor, [LETTER.view]);
    const rows = await this.prisma.examLetter.findMany({ where: { ...(q.termId ? { termId: q.termId } : {}), ...(q.id ? { id: q.id } : {}) }, include: { tracks: { select: { steps: { where: { kind: { in: ['QUESTIONS_1', 'QUESTIONS_2'] } }, select: { doneDate: true, skipped: true } } } } }, orderBy: [{ yearLabel: 'desc' }, { number: 'desc' }] });
    const out = [];
    for (const { tracks, templateId, teacherKey: _k, issuedById: _i, ...l } of rows) {
      if (!(await gate(null, l.collegeId))) continue; const canCreate = await create(null, l.collegeId); const canReceive = await receive(null, l.collegeId);
      // العمادة ترى ما أُرسل إليها فقط، لا الخطابات التي ما زالت عند قسم الامتحانات.
      if (!canCreate && !l.sentAt && (canReceive || !viewer)) continue;
      const open = tracks.flatMap((t) => t.steps).filter((s) => !s.skipped); const delivered = open.filter((s) => s.doneDate).length;
      out.push({ ...l, dueDate: iso(l.dueDate), starter: !templateId, forms: { done: delivered, total: open.length }, canCreate, canReceive: canCreate || canReceive });
    }
    return out;
  }

  // خطاب مادة واحدة في صفحتها، بقواعد ظهور الأرشيف نفسها.
  async brief(actor: Actor, id: string | null) { const l = id ? (await this.list(actor, { id }))[0] : null; return l ? { id: l.id, number: l.number, yearLabel: l.yearLabel, status: l.status, dueDate: l.dueDate, issuedAt: l.issuedAt, sentAt: l.sentAt, receivedAt: l.receivedAt, onPaper: l.onPaper } : null; }

  private async open(actor: Actor, ids: unknown) {
    const list = (Array.isArray(ids) ? ids : []).map(String).slice(0, 500); if (!list.length) throw new BadRequestException(tr('exams:chooseAtLeastOneLetter'));
    const gate = scopeGate(this.access, actor, ALL); const rows = await this.prisma.examLetter.findMany({ where: { id: { in: list } }, include: { template: true }, orderBy: { number: 'asc' } });
    if (rows.length !== new Set(list).size) throw new NotFoundException(tr('exams:theLetterDoesNotExist'));
    const visible = new Set((await this.list(actor, {})).map((l) => l.id));
    for (const l of rows) if (!(await gate(null, l.collegeId)) || !visible.has(l.id)) throw new ForbiddenException(tr('exams:theLetterIsOutsideYourPermissionScope'));
    return rows;
  }

  // نسخة الخطاب تُولَّد من بياناته المحفوظة وقالبه وقت الإصدار، فلا تتغير بتغيّر القالب أو البرنامج بعده.
  async files(actor: Actor, ids: unknown) {
    const rows = await this.open(actor, ids); const starter = starterTemplate();
    const docs = rows.map((l) => ({ name: `خطاب تكليف ${l.number} - ${l.teacherName.replace(/[\\/:*?"<>|.]+/g, ' ').trim()}.docx`, data: this.render(l.template?.data ?? starter, { number: String(l.number), date: localToday(l.issuedAt), teacherName: l.teacherName, collegeName: l.collegeName, termName: l.termName, yearLabel: l.yearLabel, dueDate: iso(l.dueDate), courses: l.courses as unknown as Course[] }) }));
    return docs.length === 1 ? { ...docs[0], zip: false } : { name: 'خطابات التكليف.zip', data: Buffer.from(zipSync(Object.fromEntries(docs.map((d) => [d.name, [new Uint8Array(d.data), { level: 0 as const }]])))), zip: true };
  }

  // من يستلم خطابات الكلية: كل حساب نشط له دور بنطاق هذه الكلية يحمل صلاحية الاستلام (العميد افتراضياً).
  private async deans(collegeId: string | null) {
    if (!collegeId) return []; const now = new Date();
    const rows = await this.prisma.roleAssignment.findMany({ where: { scopeType: 'COLLEGE', scopeId: collegeId, isActive: true, startsAt: { lte: now }, OR: [{ endsAt: null }, { endsAt: { gt: now } }], user: { status: 'ACTIVE' }, jobRole: { isActive: true, permissions: { some: { permission: { key: LETTER.receive } } } } }, select: { userId: true } });
    return [...new Set(rows.map((r) => r.userId))];
  }

  async act(actor: Actor, b: Record<string, unknown>) {
    const action = String(b.action ?? ''); if (!['SEND', 'SEND_PAPER', 'RECEIVE', 'CANCEL'].includes(action)) throw new BadRequestException(tr('exams:unknownAction'));
    const reason = String(b.reason ?? '').trim().slice(0, 500); if (action === 'CANCEL' && reason.length < 3) throw new BadRequestException(tr('exams:enterTheCancellationReason'));
    const rows = await this.open(actor, b.ids); const gate = scopeGate(this.access, actor, action === 'RECEIVE' ? [LETTER.create, LETTER.receive] : [LETTER.create]);
    for (const l of rows) if (!(await gate(null, l.collegeId))) throw new ForbiddenException(tr('exams:youDoNotHavePermissionForThis2'));
    const name = await this.tracking.nameOf(actor.id); const now = new Date(); let done = 0; const failed: string[] = []; const notify = new Map<string, { college: string | null; numbers: number[] }>();
    for (const l of rows) {
      const from = action === 'CANCEL' ? ['ISSUED', 'SENT', 'RECEIVED'] : action === 'RECEIVE' ? ['SENT'] : ['ISSUED'];
      if (!from.includes(l.status)) { failed.push(tr('exams:letterNumberItsStatusDoesNotAllow', { number: l.number })); continue; }
      const to = action === 'SEND' ? await this.deans(l.collegeId) : [];
      if (action === 'SEND' && !to.length) { failed.push(tr('exams:letterNumberNoDeanAccountIsAssigned', { number: l.number, v1: l.collegeName ?? tr('exams:thisParty') })); continue; }
      const data = action === 'CANCEL' ? { status: 'CANCELLED', cancelledAt: now, cancelledByName: name, cancelReason: reason } : action === 'RECEIVE' ? { status: 'RECEIVED', receivedAt: now, receivedByName: name } : { status: 'SENT', sentAt: now, sentByName: name, onPaper: action === 'SEND_PAPER' };
      const changed = await this.prisma.$transaction(async (tx) => {
        // الشرط على الحالة يمنع تنفيذ الإجراء مرتين عند الضغط المتزامن.
        const r = await tx.examLetter.updateMany({ where: { id: l.id, status: l.status }, data }); if (r.count && action === 'CANCEL') await tx.examTrack.updateMany({ where: { letterId: l.id }, data: { letterId: null } }); return r.count;
      });
      if (!changed) { failed.push(tr('exams:letterNumberItsStatusHasChangedRefresh', { number: l.number })); continue; }
      done++; for (const u of to) { const n = notify.get(u) ?? { college: l.collegeName, numbers: [] }; n.numbers.push(l.number); notify.set(u, n); }
    }
    for (const [u, n] of notify) await notifyAfter(this.prisma, [u], { kind: 'EXAM_LETTER', title: n.numbers.length === 1 ? trLater('exams:newAssignmentLetter') : trLater('exams:newAssignmentLettersLength', { length: n.numbers.length }), body: trLater('exams:lettersAssigningExamQuestionPreparationHaveReached', { v0: n.college ?? trLater('exams:theCollege'), v1: n.numbers.slice(0, 15) }), link: '/exams/letters' });
    if (done) await this.audit(actor.id, `EXAM_LETTERS_${action}`, rows[0].id, { count: done, numbers: rows.map((l) => l.number), reason: reason || undefined });
    if (!done && failed.length === 1) throw new BadRequestException(failed[0]);
    return { done, failed };
  }
}
