import { tr, trTerm } from '../i18n/index.js';
import { BadRequestException, ConflictException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import type { Prisma } from '../generated/prisma/client.js';
import { AccessControlService, type Actor } from '../access-control/access-control.service.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { MAX_BYTES, detect, safe } from '../finance/finance-attachment.service.js';
import type { UploadedBinary } from '../site/site-media.service.js';
import { localToday } from '../teaching/attendance-calc.js';
import { PARTIES, STEPS, rateOf, ratesBy, stepOf, stepState, trackState, type StepKey } from './tracking-calc.js';
import { TeachingDirectoryService, scopeGate, type DirectoryRow } from './teaching-directory.js';

export const TRACK = { view: 'results.exam_tracking.view', update: 'results.exam_tracking.update' };
export const FILES = 'results.exam_files.manage';
const VIEW = Object.values(TRACK);
export const isDate = (v: unknown): v is string => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(Date.parse(v)) && new Date(`${v}T00:00:00Z`).toISOString().slice(0, 10) === v;
export const day = (v: string) => new Date(`${v}T00:00:00.000Z`);
export const iso = (d: Date) => d.toISOString().slice(0, 10);
type By = { id: string; name: string | null };
type Tx = Prisma.TransactionClient;

@Injectable()
export class ExamTrackingService {
  constructor(private readonly prisma: PrismaService, private readonly access: AccessControlService, private readonly directory: TeachingDirectoryService) {}

  async nameOf(userId: string) { const u = await this.prisma.user.findUnique({ where: { id: userId }, select: { displayName: true, username: true } }); return u?.displayName ?? u?.username ?? null; }

  async terms() {
    const [rows, now] = await Promise.all([this.prisma.universityTerm.findMany({ orderBy: { startDate: 'desc' }, select: { id: true, nameAr: true, yearLabel: true, status: true } }), this.directory.current()]);
    return rows.map((t) => ({ id: t.id, yearLabel: t.yearLabel, label: t.nameAr.includes(t.yearLabel) ? t.nameAr : `${t.nameAr} ${t.yearLabel}`, current: t.id === now?.id, locked: t.status === 'ARCHIVED' }));
  }
  async term(id: unknown, write = false) {
    const t = id ? await this.prisma.universityTerm.findUnique({ where: { id: String(id) }, select: { id: true, nameAr: true, yearLabel: true, status: true } }) : null;
    if (!t) throw new NotFoundException(tr('exams:chooseTheSemester')); if (write && t.status === 'ARCHIVED') throw new ConflictException(tr('exams:theSemesterIsArchivedSoItCannot')); return t;
  }

  /* ---------- إضافة المواد ---------- */
  private async ensure(tx: Tx, termId: string, rows: DirectoryRow[], by: By) {
    await tx.examTrack.createMany({ skipDuplicates: true, data: rows.map((r) => ({ termId, rowKey: r.key, collegeId: r.collegeId, collegeName: r.college, departmentId: r.departmentId, specialty: r.specialty, yearLevel: r.year, studyTrack: r.track, teacherName: r.teacher!, courseName: r.course, courseCode: r.code, courseId: r.courseId, createdByName: by.name })) });
    const tracks = await tx.examTrack.findMany({ where: { termId, rowKey: { in: rows.map((r) => r.key) } }, select: { id: true } });
    await tx.examTrackStep.createMany({ skipDuplicates: true, data: tracks.flatMap((t) => STEPS.map((s) => ({ trackId: t.id, kind: s.key }))) });
    return tracks.map((t) => t.id);
  }

  // إصدار الخطاب يفتح سجل المادة ويضع موعد تسليم نموذجي الأسئلة.
  async attachLetter(tx: Tx, p: { termId: string; rows: DirectoryRow[]; letterId: string; number: number; dueDate: string; by: By }) {
    const ids = await this.ensure(tx, p.termId, p.rows, p.by); await tx.examTrack.updateMany({ where: { id: { in: ids } }, data: { letterId: p.letterId } });
    const steps = await tx.examTrackStep.findMany({ where: { trackId: { in: ids }, kind: { in: ['QUESTIONS_1', 'QUESTIONS_2'] }, doneDate: null, skipped: false } });
    for (const s of steps) if (!s.dueDate || iso(s.dueDate) !== p.dueDate) await this.write(tx, s, { dueDate: p.dueDate }, `خطاب التكليف رقم ${p.number}`, p.by);
  }

  async importRows(actor: Actor, b: Record<string, unknown>) {
    const term = await this.term(b.termId, true); const d = await this.directory.list(actor, term.id, [TRACK.update]); const rows = d.rows.filter((r) => r.teacher && (!b.collegeId || r.collegeId === b.collegeId));
    const before = await this.prisma.examTrack.count({ where: { termId: term.id } }); const by = { id: actor.id, name: await this.nameOf(actor.id) };
    await this.prisma.$transaction((tx) => this.ensure(tx, term.id, rows, by), { timeout: 60_000 }); const added = (await this.prisma.examTrack.count({ where: { termId: term.id } })) - before;
    if (added) await this.prisma.auditLog.create({ data: { action: 'EXAM_TRACKS_ADDED', entity: 'ExamTrack', entityId: term.id, userId: actor.id, details: JSON.stringify({ added }) } });
    return { added, existing: rows.length - added, withoutTeacher: d.rows.length - d.rows.filter((r) => r.teacher).length };
  }

  /* ---------- القراءة ---------- */
  private async load(actor: Actor, q: Record<string, string>) {
    let termIds: string[]; const terms = new Map((await this.terms()).map((t) => [t.id, t]));
    if (q.year) termIds = [...terms.values()].filter((t) => t.yearLabel === q.year).map((t) => t.id); else termIds = [(await this.term(q.termId)).id];
    return this.shape(actor, { termId: { in: termIds }, ...(q.collegeId ? { collegeId: q.collegeId } : {}), ...(q.specialty ? { specialty: q.specialty } : {}), ...(q.yearLevel ? { yearLevel: Number(q.yearLevel) || 0 } : {}) }, terms);
  }
  private async shape(actor: Actor, where: Prisma.ExamTrackWhereInput, terms: Map<string, Awaited<ReturnType<ExamTrackingService['terms']>>[number]>) {
    const gate = scopeGate(this.access, actor, VIEW); const update = scopeGate(this.access, actor, [TRACK.update]); const today = localToday(); const out = [];
    const rows = await this.prisma.examTrack.findMany({ where, include: { steps: true, letter: { select: { number: true } } }, orderBy: [{ collegeName: 'asc' }, { yearLevel: 'asc' }, { courseName: 'asc' }, { id: 'asc' }] });
    for (const { steps, letter, rowKey: _r, ...t } of rows) {
      if (!(await gate(t.departmentId, t.collegeId))) continue; const byKind = new Map(steps.map((s) => [s.kind, s]));
      const list = STEPS.map((d) => { const s = byKind.get(d.key); const x = { kind: d.key, dueDate: s?.dueDate ? iso(s.dueDate) : null, doneDate: s?.doneDate ? iso(s.doneDate) : null, skipped: s?.skipped ?? false }; return { ...x, note: s?.note ?? null, ...stepState(x, today) }; });
      const term = terms.get(t.termId); out.push({ ...t, term: term?.label ?? '', letter: letter?.number ?? null, steps: list, ...trackState(list), canUpdate: !term?.locked && (await update(t.departmentId, t.collegeId)) });
    }
    return out;
  }

  // اعتراضات الطلاب المسجّلة إلكترونياً لكل مقرر في الفصل.
  private async appeals(tracks: Array<{ termId: string; courseId: string | null }>) {
    const links = await this.prisma.universityTermSemester.findMany({ where: { termId: { in: [...new Set(tracks.map((t) => t.termId))] } } }); const termOf = new Map(links.map((l) => [l.semesterId, l.termId]));
    const rows = links.length ? await this.prisma.gradeAppeal.groupBy({ by: ['courseId', 'semesterId', 'status'], _count: { _all: true as const }, where: { semesterId: { in: [...termOf.keys()] }, courseId: { in: [...new Set(tracks.map((t) => t.courseId).filter((x): x is string => Boolean(x)))] }, status: { not: 'WITHDRAWN' } } }) : [];
    const map = new Map<string, { total: number; open: number }>();
    for (const r of rows) { const k = `${termOf.get(r.semesterId)}|${r.courseId}`; const x = map.get(k) ?? { total: 0, open: 0 }; x.total += r._count._all; if (r.status === 'SUBMITTED' || r.status === 'UNDER_REVIEW') x.open += r._count._all; map.set(k, x); }
    return map;
  }

  private defs() { return STEPS.map((s) => ({ key: s.key, label: s.label, party: PARTIES[s.party] })); }
  async list(actor: Actor, q: Record<string, string>) { return { steps: this.defs(), canImport: await this.access.has(actor, [TRACK.update]), today: localToday(), rows: await this.load(actor, q) }; }

  private async open(actor: Actor, ids: string[], key = TRACK.update) {
    const rows = await this.prisma.examTrack.findMany({ where: { id: { in: ids } }, include: { steps: true } }); if (!rows.length || rows.length !== new Set(ids).size) throw new NotFoundException(tr('exams:theCourseRecordDoesNotExist'));
    const gate = scopeGate(this.access, actor, key === TRACK.view ? VIEW : [key]); for (const r of rows) if (!(await gate(r.departmentId, r.collegeId))) throw new ForbiddenException(tr('exams:theCourseIsOutsideYourPermissionScope'));
    return rows;
  }

  /* ---------- صفحة المادة الواحدة ---------- */
  async detail(actor: Actor, id: string) {
    await this.open(actor, [id], TRACK.view); const terms = await this.terms(); const [t] = await this.shape(actor, { id }, new Map(terms.map((x) => [x.id, x]))); const term = terms.find((x) => x.id === t.termId);
    const canFiles = await scopeGate(this.access, actor, [FILES])(t.departmentId, t.collegeId);
    const [logs, files, appeals, previous] = await Promise.all([
      this.prisma.examTrackLog.findMany({ where: { trackId: id }, orderBy: { createdAt: 'desc' }, take: 500 }),
      this.prisma.examTrackFile.findMany({ where: { trackId: id }, orderBy: { createdAt: 'desc' }, select: { id: true, kind: true, fileName: true, sizeBytes: true, uploadedByName: true, createdAt: true } }),
      this.courseAppeals(t), this.previous(t),
    ]);
    // من لا يملك صلاحية الملفات يعرف أن المرحلة لها وثيقة، دون اسمها ولا تنزيلها.
    return { track: t, letterId: t.letterId, steps: this.defs(), today: localToday(), linked: Boolean(t.courseId), appeals, previous, canFiles, canEditFiles: canFiles && !term?.locked, files: canFiles ? files : [], fileCount: files.length, logs: logs.map((l) => ({ id: l.id, kind: l.kind, step: stepOf(l.kind)?.label ?? 'وثائق أخرى', field: l.field, oldValue: l.field === 'file' && !canFiles && l.oldValue ? 'ملف' : l.oldValue, newValue: l.field === 'file' && !canFiles && l.newValue ? 'ملف' : l.newValue, reason: l.reason, byName: l.byName, createdAt: l.createdAt })) };
  }
  // بلا أسماء الطلاب: التفاصيل الشخصية تبقى في صفحة التظلمات لمن يملك صلاحيتها.
  private async courseAppeals(t: { termId: string; courseId: string | null }) {
    if (!t.courseId) return []; const links = await this.prisma.universityTermSemester.findMany({ where: { termId: t.termId }, select: { semesterId: true } });
    return this.prisma.gradeAppeal.findMany({ where: { courseId: t.courseId, semesterId: { in: links.map((l) => l.semesterId) }, status: { not: 'WITHDRAWN' } }, select: { id: true, status: true, createdAt: true, decidedAt: true }, orderBy: { createdAt: 'desc' }, take: 500 });
  }
  // التزام المادة نفسها في أقرب فصل سابق له سجل؛ فارغ إن لم يوجد ما يُقارن به.
  private async previous(t: { id: string; termId: string; courseName: string; courseId: string | null; departmentId: string | null; collegeId: string | null }) {
    const now = await this.prisma.universityTerm.findUnique({ where: { id: t.termId }, select: { startDate: true } }); const older = await this.prisma.universityTerm.findMany({ where: { startDate: { lt: now!.startDate } }, orderBy: { startDate: 'desc' }, select: { id: true, nameAr: true } });
    if (!older.length) return null; const rows = await this.prisma.examTrack.findMany({ where: { termId: { in: older.map((o) => o.id) }, departmentId: t.departmentId, collegeId: t.collegeId, ...(t.courseId ? { courseId: t.courseId } : { courseName: t.courseName }) }, include: { steps: true } }); const today = localToday();
    for (const o of older) {
      const ops = rows.filter((r) => r.termId === o.id).flatMap((r) => r.steps.map((s) => stepState({ kind: s.kind, dueDate: s.dueDate ? iso(s.dueDate) : null, doneDate: s.doneDate ? iso(s.doneDate) : null, skipped: s.skipped }, today))); const rate = rateOf('', ops).rate;
      if (rate !== null) return { term: o.nameAr, rate };
    }
    return null;
  }

  /* ---------- وثائق المادة ---------- */
  async addFile(actor: Actor, id: string, kind: unknown, f: UploadedBinary | undefined) {
    const [t] = await this.open(actor, [id], FILES); await this.term(t.termId, true); const k = String(kind ?? ''); if (k !== 'OTHER' && !stepOf(k)) throw new BadRequestException(tr('exams:chooseTheStageTheDocumentBelongsTo'));
    if (!f?.buffer?.length) throw new BadRequestException(tr('common:chooseAFile')); if (f.buffer.length > MAX_BYTES) throw new BadRequestException(tr('common:theFileIsLargerThan8Mb'));
    const type = detect(f); if (!type) throw new BadRequestException(tr('common:fileTypeNotAllowedPdfImageWord')); const name = await this.nameOf(actor.id); const fileName = safe(f.originalname, type.ext);
    return this.prisma.$transaction(async (tx) => {
      if ((await tx.examTrackFile.count({ where: { trackId: id } })) >= 40) throw new BadRequestException(tr('exams:theCourseHasReachedTheMaximumNumber'));
      const row = await tx.examTrackFile.create({ data: { trackId: id, kind: k, fileName, mimeType: type.mime, sizeBytes: f.buffer.length, data: new Uint8Array(f.buffer), uploadedById: actor.id, uploadedByName: name }, select: { id: true, fileName: true } });
      await tx.examTrackLog.create({ data: { trackId: id, kind: k, field: 'file', newValue: fileName, byId: actor.id, byName: name } }); await this.fileAudit(tx, 'EXAM_FILE_ADDED', actor, t, k); return row;
    });
  }
  async readFile(actor: Actor, fid: string) {
    const f = await this.prisma.examTrackFile.findUnique({ where: { id: fid } }); if (!f) throw new NotFoundException(tr('common:theFileDoesNotExist')); const [t] = await this.open(actor, [f.trackId], FILES);
    await this.fileAudit(this.prisma, 'EXAM_FILE_DOWNLOADED', actor, t, f.kind); return f;
  }
  async removeFile(actor: Actor, fid: string, b: Record<string, unknown>) {
    const f = await this.prisma.examTrackFile.findUnique({ where: { id: fid }, select: { id: true, trackId: true, kind: true, fileName: true } }); if (!f) throw new NotFoundException(tr('common:theFileDoesNotExist')); const [t] = await this.open(actor, [f.trackId], FILES); await this.term(t.termId, true);
    const reason = String(b.reason ?? '').trim().slice(0, 500); if (reason.length < 3) throw new BadRequestException(tr('exams:enterTheDeletionReason')); const name = await this.nameOf(actor.id);
    await this.prisma.$transaction(async (tx) => { const r = await tx.examTrackFile.deleteMany({ where: { id: fid } }); if (!r.count) throw new NotFoundException(tr('common:theFileDoesNotExist')); await tx.examTrackLog.create({ data: { trackId: f.trackId, kind: f.kind, field: 'file', oldValue: f.fileName, reason, byId: actor.id, byName: name } }); await this.fileAudit(tx, 'EXAM_FILE_REMOVED', actor, t, f.kind); }); return { ok: true };
  }
  private fileAudit(db: Tx, action: string, actor: Actor, t: { id: string; courseName: string; teacherName: string }, kind: string) { return db.auditLog.create({ data: { action, entity: 'ExamTrack', entityId: t.id, userId: actor.id, details: JSON.stringify({ course: t.courseName, teacher: t.teacherName, step: stepOf(kind)?.label ?? 'وثائق أخرى' }) } }); }

  /* ---------- التعديل: كل تغيير يُسجَّل بمن وماذا ومتى ---------- */
  private async write(tx: Tx, s: { id: string; trackId: string; kind: string; dueDate: Date | null; doneDate: Date | null; skipped: boolean; note: string | null }, c: { dueDate?: string | null; doneDate?: string | null; skipped?: boolean; note?: string | null }, reason: string | null, by: By) {
    const old = { dueDate: s.dueDate ? iso(s.dueDate) : null, doneDate: s.doneDate ? iso(s.doneDate) : null, skipped: s.skipped, note: s.note }; const logs: Array<{ field: string; oldValue: string | null; newValue: string | null }> = [];
    const str = (v: unknown) => (v === null || v === undefined ? null : v === true ? 'نعم' : v === false ? 'لا' : String(v));
    for (const f of ['dueDate', 'doneDate', 'skipped', 'note'] as const) if (c[f] !== undefined && c[f] !== old[f]) logs.push({ field: f, oldValue: str(old[f]), newValue: str(c[f]) });
    if (!logs.length) return false;
    // المقارنة بالقيمة القديمة: إن سبقنا تعديل آخر يُرفض هذا بدل أن يطمسه.
    const r = await tx.examTrackStep.updateMany({ where: { id: s.id, dueDate: s.dueDate, doneDate: s.doneDate, skipped: s.skipped }, data: { ...(c.dueDate !== undefined ? { dueDate: c.dueDate ? day(c.dueDate) : null } : {}), ...(c.doneDate !== undefined ? { doneDate: c.doneDate ? day(c.doneDate) : null } : {}), ...(c.skipped !== undefined ? { skipped: c.skipped } : {}), ...(c.note !== undefined ? { note: c.note } : {}) } });
    if (!r.count) throw new ConflictException(tr('exams:someoneElseHasJustEditedThisStage'));
    await tx.examTrackLog.createMany({ data: logs.map((l) => ({ ...l, trackId: s.trackId, kind: s.kind, reason, byId: by.id, byName: by.name })) }); return true;
  }

  async save(actor: Actor, b: Record<string, unknown>) {
    const ids = [...new Set((Array.isArray(b.ids) ? b.ids : []).map(String))].slice(0, 1000); const changes = Array.isArray(b.changes) ? (b.changes as Array<Record<string, unknown>>) : []; const reason = String(b.reason ?? '').trim().slice(0, 500) || null;
    if (!ids.length) throw new BadRequestException(tr('exams:chooseAtLeastOneCourse')); if (!changes.length) throw new BadRequestException(tr('exams:thereAreNoChangesToSave'));
    const today = localToday(); const parsed = changes.map((c) => {
      const step = stepOf(c.kind); if (!step) throw new BadRequestException(tr('exams:unknownStage'));
      for (const f of ['dueDate', 'doneDate'] as const) if (c[f] !== undefined && c[f] !== null && !isDate(c[f])) throw new BadRequestException(tr('exams:theDateInLabelIsNotValid', { label: trTerm(step.label) }));
      if (c.doneDate && String(c.doneDate) > today) throw new BadRequestException(tr('exams:theCompletionDateOfLabelCannotBe', { label: trTerm(step.label) }));
      return { step, dueDate: c.dueDate as string | null | undefined, doneDate: c.doneDate as string | null | undefined, skipped: typeof c.skipped === 'boolean' ? c.skipped : undefined, note: c.note === undefined ? undefined : String(c.note ?? '').trim().slice(0, 500) || null };
    });
    const tracks = await this.open(actor, ids); for (const id of new Set(tracks.map((t) => t.termId))) await this.term(id, true);
    const by = { id: actor.id, name: await this.nameOf(actor.id) }; let changed = 0;
    await this.prisma.$transaction(async (tx) => {
      for (const t of tracks) for (const { step, ...c } of parsed) {
        const s = t.steps.find((x) => x.kind === (step.key as StepKey)); if (!s) throw new NotFoundException(tr('exams:theStageDoesNotExist'));
        const where = tr('exams:labelForTheCourseCoursenameTeachername', { label: trTerm(step.label), courseName: t.courseName, teacherName: t.teacherName }); const due = c.dueDate !== undefined ? c.dueDate : s.dueDate ? iso(s.dueDate) : null; const done = c.doneDate !== undefined ? c.doneDate : s.doneDate ? iso(s.doneDate) : null; const skipped = c.skipped ?? s.skipped;
        if (done && !due) throw new BadRequestException(tr('exams:setTheDateOfWhereBeforeRecording', { where }));
        if (done && skipped) throw new BadRequestException(tr('exams:whereIsRecordedAsNotRequiredSo', { where }));
        const moved = s.dueDate && due !== iso(s.dueDate); const undone = s.doneDate && done !== iso(s.doneDate);
        if ((moved || undone) && !reason) throw new BadRequestException(tr('exams:enterTheReasonForChangingTheV0', { v0: moved ? tr('exams:date') : tr('exams:completion'), where }));
        if (await this.write(tx, s, c, reason, by)) changed++;
      }
    }, { timeout: 60_000 });
    if (changed) await this.prisma.auditLog.create({ data: { action: 'EXAM_TRACK_UPDATED', entity: 'ExamTrack', entityId: ids[0], userId: actor.id, details: JSON.stringify({ tracks: ids.length, changed, reason }) } });
    return { changed };
  }

  // حذف سجل أضيف بالخطأ فقط: بلا خطاب وبلا أي تنفيذ.
  async remove(actor: Actor, id: string) {
    const [t] = await this.open(actor, [id]); await this.term(t.termId, true);
    if (t.letterId || t.steps.some((s) => s.doneDate)) throw new ConflictException(tr('exams:aRecordThatHasAnIssuedLetter'));
    if (await this.prisma.examTrackFile.count({ where: { trackId: id } })) throw new ConflictException(tr('exams:thisCourseHasSavedDocumentsDeleteThem'));
    await this.prisma.$transaction([this.prisma.examTrack.delete({ where: { id } }), this.prisma.auditLog.create({ data: { action: 'EXAM_TRACK_REMOVED', entity: 'ExamTrack', entityId: id, userId: actor.id, details: JSON.stringify({ course: t.courseName, teacher: t.teacherName }) } })]); return { ok: true };
  }

  /* ---------- التقارير ---------- */
  async report(actor: Actor, q: Record<string, string>) {
    const rows = await this.load(actor, q); const map = await this.appeals(rows);
    const ops = rows.flatMap((t) => t.steps.map((s) => ({ t, s, step: stepOf(s.kind)!, state: s.state, lateDays: s.lateDays }))); const by = (f: (o: (typeof ops)[number]) => string) => ratesBy(ops.map((o) => ({ group: f(o), state: o.state, lateDays: o.lateDays })));
    const order = (list: ReturnType<typeof by>, labels: string[]) => labels.map((l) => list.find((r) => r.label === l)!).filter(Boolean); const appeals = [...map.entries()].map(([k, v]) => ({ course: rows.find((t) => `${t.termId}|${t.courseId}` === k)!.courseName, ...v })).sort((a, b) => b.open - a.open || b.total - a.total);
    return {
      total: { ...rateOf('الإجمالي', ops), tracks: rows.length }, tracks: Object.fromEntries((['LATE', 'FOLLOW', 'WAITING', 'NO_DATE', 'DONE', 'DONE_LATE'] as const).map((s) => [s, rows.filter((t) => t.state === s).length])),
      byStep: order(by((o) => o.step.label), STEPS.map((s) => s.label)), byParty: order(by((o) => PARTIES[o.step.party]), Object.values(PARTIES)),
      byCollege: by((o) => o.t.collegeName ?? o.t.specialty ?? 'غير محدد'), byTeacher: by((o) => o.t.teacherName), byCourse: by((o) => `${o.t.courseName} (${o.t.specialty ?? '—'})`), byTerm: by((o) => o.t.term),
      overdue: ops.filter((o) => o.state === 'LATE').sort((a, b) => b.lateDays - a.lateDays).map((o) => ({ id: `${o.t.id}-${o.s.kind}`, college: o.t.collegeName, specialty: o.t.specialty, teacher: o.t.teacherName, course: o.t.courseName, step: o.step.label, party: PARTIES[o.step.party], dueDate: o.s.dueDate, lateDays: o.lateDays })),
      appeals: { total: appeals.reduce((a, x) => a + x.total, 0), open: appeals.reduce((a, x) => a + x.open, 0), rows: appeals },
    };
  }
}
