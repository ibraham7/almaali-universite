// أدوات البيانات التجريبية: معرّفات مميزة لكل سجل، وإدراج مجمّع، وحذف آمن يتبع كل الارتباطات.
import { Prisma, type PrismaClient } from '../../src/generated/prisma/client.js';
import { rng } from '../../src/scheduling/scheduling.engine.js';

export type Tx = Prisma.TransactionClient;
export type Row = Record<string, unknown> & { id: string };
// كل سجل تجريبي يبدأ معرّفه بهذه البادئة، وعليها يعتمد الحذف لاحقاً.
export const MARK = 'de300000-';
export const DAY = 86_400_000;

const hash4 = (s: string) => { let h = 7; for (const c of s) h = (h * 31 + c.charCodeAt(0)) >>> 0; return (h & 0xffff).toString(16).padStart(4, '0'); };
export const q = (name: string) => Prisma.raw(`"${name.replaceAll('"', '""')}"`);
export const pad = (n: number, w: number) => String(n).padStart(w, '0');
export const isoDay = (d: Date) => d.toISOString().slice(0, 10);

export class Store {
  readonly now = new Date();
  readonly today = new Date(`${isoDay(new Date())}T00:00:00.000Z`);
  private readonly random = rng(20262027);
  private readonly counts = new Map<string, number>();
  private readonly buffer = new Map<string, Row[]>();
  private columns = new Map<string, Set<string>>();
  readonly totals = new Map<string, number>();
  constructor(readonly tx: Tx) {}

  async init() {
    const rows = await this.tx.$queryRaw<Array<{ t: string; c: string }>>`SELECT table_name::text AS t, column_name::text AS c FROM information_schema.columns WHERE table_schema = 'public'`;
    for (const r of rows) this.columns.set(r.t, (this.columns.get(r.t) ?? new Set()).add(r.c));
  }

  /* ---------- قيم ---------- */
  int(min: number, max: number) { return min + Math.floor(this.random() * (max - min + 1)); }
  chance(p: number) { return this.random() < p; }
  pick<T>(list: readonly T[]): T { return list[Math.floor(this.random() * list.length)]; }
  // يوم بعيد عن اليوم بعدد أيام (سالب = ماضٍ)، بلا وقت أو بوقت محدد.
  day(offset: number) { return new Date(this.today.getTime() + offset * DAY); }
  at(offset: number, hour = 9, minute = this.int(0, 59)) { return new Date(this.today.getTime() + offset * DAY + hour * 3_600_000 + minute * 60_000); }
  // أقرب يوم دوام (الأحد–الخميس) في الماضي أو نفس اليوم.
  workday(offset: number) { let o = offset; while ([5, 6].includes(this.day(o).getUTCDay())) o -= 1; return o; }

  /* ---------- إدراج ---------- */
  id(model: string) { const n = (this.counts.get(model) ?? 0) + 1; this.counts.set(model, n); return `${MARK}${hash4(model)}-4000-8000-${n.toString(16).padStart(12, '0')}`; }
  // إضافة لاحقة فوق بيانات موجودة: يكمل الترقيم من آخر معرّف تجريبي في الجدول.
  async resume(...models: string[]) {
    for (const m of models) { const [r] = await this.tx.$queryRaw<Array<{ v: string | null }>>`SELECT max(right(x.id, 12)) AS v FROM ${q(m)} x WHERE x.id LIKE ${`${MARK}${hash4(m)}-%`}`; this.counts.set(m, r?.v ? parseInt(r.v, 16) : 0); }
  }
  add(model: string, row: Record<string, unknown>): Row {
    const cols = this.columns.get(model); if (!cols) throw new Error(`جدول غير معروف: ${model}`);
    const out = { ...(cols.has('id') ? { id: this.id(model) } : {}), ...row } as Row; if (!cols.has('createdAt')) delete out.createdAt;
    // تاريخ التعديل يتبع تاريخ الإنشاء حتى تبدو السجلات القديمة قديمة فعلاً.
    if (out.createdAt && cols.has('updatedAt') && !out.updatedAt) out.updatedAt = out.closedAt ?? out.decidedAt ?? out.createdAt;
    // لا سجل بوقت لم يأتِ بعد مهما كانت ساعة التشغيل.
    for (const k of ['createdAt', 'updatedAt', 'paidAt', 'lastLoginAt', 'closedAt', 'decidedAt', 'issuedAt', 'respondedAt', 'submittedAt']) if (out[k] instanceof Date && (out[k] as Date) > this.now) out[k] = this.now;
    const list = this.buffer.get(model); if (list) list.push(out); else this.buffer.set(model, [out]);
    return out;
  }
  // تعديل سجل لم يُدرج بعد.
  patch(model: string, id: string, data: Record<string, unknown>) { const r = this.buffer.get(model)?.find((x) => x.id === id); if (r) Object.assign(r, data); }
  has(...models: string[]) { return models.some((m) => this.buffer.get(m)?.length); }
  async flush() {
    // الآباء قبل الأبناء بحسب الارتباطات الفعلية في قاعدة البيانات.
    const fks = (await this.tx.$queryRaw<Fk[]>`SELECT conrelid::regclass::text AS t, ''::text AS c, confrelid::regclass::text AS ref FROM pg_constraint WHERE contype = 'f' AND connamespace = 'public'::regnamespace`).map((f) => ({ t: f.t.replaceAll('"', ''), ref: f.ref.replaceAll('"', '') }));
    const order: string[] = []; const left = new Set(this.buffer.keys());
    while (left.size) { const ready = [...left].filter((t) => !fks.some((f) => f.t === t && f.ref !== t && left.has(f.ref))); if (!ready.length) throw new Error(`تعذّر ترتيب الإدراج: ${[...left].join(', ')}`); for (const t of ready) { order.push(t); left.delete(t); } }
    for (const model of order) {
      const rows = this.buffer.get(model)!;
      const delegate = (this.tx as unknown as Record<string, { createMany(a: { data: unknown[] }): Promise<unknown> }>)[model[0].toLowerCase() + model.slice(1)];
      for (let i = 0; i < rows.length; i += 500) {
        try { await delegate.createMany({ data: rows.slice(i, i + 500) }); } catch (e) { throw new Error(`${model}: ${e instanceof Error ? e.message.slice(-400) : String(e)}`); }
      }
      this.totals.set(model, (this.totals.get(model) ?? 0) + rows.length);
    }
    this.buffer.clear();
  }
  // أرقام متسلسلة تكمل الموجود فلا تتعارض مع أي سند حقيقي.
  async numbers(table: string, prefix: string, width: number, column = 'number') {
    const rows = await this.tx.$queryRaw<Array<{ v: string }>>`SELECT x.${q(column)}::text AS v FROM ${q(table)} x WHERE x.${q(column)}::text LIKE ${`${prefix}%`}`;
    let n = rows.reduce((m, r) => { const v = Number(r.v.slice(prefix.length)); return Number.isInteger(v) && v > m ? v : m; }, 0);
    return () => `${prefix}${pad(++n, width)}`;
  }
}

/* ---------- الحذف التابع للارتباطات ---------- */
interface Column { t: string; c: string; nullable: boolean; kind: string }
interface Fk { t: string; c: string; ref: string }
export interface Plan { rows: Map<string, Set<string>>; nulls: Array<{ t: string; c: string; count: number }>; arrays: Array<{ t: string; c: string }> }

// سجل العمليات يبقى كما هو، والإعدادات الأكاديمية نسخ ثابتة لا يُعدَّل منشئها.
const UNTOUCHED = new Set(['AuditLog', 'AcademicSettingValue', 'CalendarNotificationLog', '_prisma_migrations']);
// نطاق الدور أو الصلاحية: لو أُفرغ صار الدور على الجامعة كلها، فيُحذف السجل بدلاً من ذلك. ومثله ما يتبع أصلاً تجريبياً في الجودة (محور، هدف فرعي، دليل، فجوة).
const HARD = new Set(['RoleAssignment.scopeId', 'UserPermissionOverride.scopeId', 'Delegation.scopeId', 'CreditHourPrice.scopeId', 'QaStandard.parentId', 'QaGoal.parentId', 'QaDocument.assessmentId', 'QaDocument.actionId', 'QaFinding.assessmentId']);
const refTo = (x: { t: string; c: string }) => `${x.t}.${x.c}`;

// يجد كل ما يتبع السجلات المطلوب حذفها: الحقل الإلزامي يحذف سجله معه، والاختياري يُفرَّغ فقط.
export async function planRemoval(tx: Tx, seeds: Record<string, string[]>): Promise<Plan> {
  const columns = await tx.$queryRaw<Column[]>`
    SELECT c.table_name::text AS t, c.column_name::text AS c, (c.is_nullable = 'YES') AS nullable, c.data_type::text AS kind FROM information_schema.columns c JOIN information_schema.tables b USING (table_schema, table_name)
    WHERE c.table_schema = 'public' AND b.table_type = 'BASE TABLE' AND ((c.data_type = 'text' AND c.column_name ~ '(Id|By)$') OR (c.data_type = 'ARRAY' AND c.udt_name = '_text' AND c.column_name ~ '(Ids|Path)$'))`;
  const live = columns.filter((x) => !UNTOUCHED.has(x.t)); const text = live.filter((x) => x.kind === 'text'); const arrays = live.filter((x) => x.kind === 'ARRAY');
  const rows = new Map<string, Set<string>>(); let fresh = new Set<string>();
  const put = (t: string, id: string) => { const s = rows.get(t) ?? new Set(); if (!s.has(id)) { s.add(id); rows.set(t, s); return true; } return false; };
  for (const [t, ids] of Object.entries(seeds)) for (const id of ids) if (put(t, id)) fresh.add(id);
  const withId = new Set((await tx.$queryRaw<Array<{ t: string }>>`SELECT table_name::text AS t FROM information_schema.columns WHERE table_schema = 'public' AND column_name = 'id'`).map((r) => r.t));
  const all = new Set(fresh);
  while (fresh.size) {
    const next = new Set<string>(); const ids = [...fresh];
    for (const x of text.filter((c) => (!c.nullable || HARD.has(refTo(c))) && withId.has(c.t))) {
      const hit = await tx.$queryRaw<Array<{ id: string }>>`SELECT x.id::text AS id FROM ${q(x.t)} x WHERE x.${q(x.c)} = ANY(${ids}::text[])`;
      for (const h of hit) if (put(x.t, h.id)) { next.add(h.id); all.add(h.id); }
    }
    fresh = next;
  }
  const ids = [...all]; const nulls: Plan['nulls'] = [];
  for (const x of text.filter((c) => c.nullable && !HARD.has(refTo(c)))) {
    const [{ n }] = await tx.$queryRaw<Array<{ n: number }>>`SELECT count(*)::int AS n FROM ${q(x.t)} x WHERE x.${q(x.c)} = ANY(${ids}::text[])${withId.has(x.t) ? Prisma.sql` AND NOT (x.id::text = ANY(${[...(rows.get(x.t) ?? [])]}::text[]))` : Prisma.empty}`;
    if (n) nulls.push({ t: x.t, c: x.c, count: n });
  }
  // جداول الربط بلا معرّف تُحذف صفوفها عند التنفيذ.
  for (const x of text.filter((c) => !c.nullable && !withId.has(c.t))) {
    const [{ n }] = await tx.$queryRaw<Array<{ n: number }>>`SELECT count(*)::int AS n FROM ${q(x.t)} x WHERE x.${q(x.c)} = ANY(${ids}::text[])`;
    if (n) rows.set(x.t, new Set([...(rows.get(x.t) ?? []), ...Array.from({ length: n }, (_, i) => `${x.c}#${i}`)]));
  }
  return { rows, nulls, arrays };
}

export async function executeRemoval(tx: Tx, plan: Plan) {
  const real = new Map([...plan.rows].map(([t, s]) => [t, [...s].filter((i) => !i.includes('#'))])); const ids = [...real.values()].flat();
  if (!ids.length) return;
  await tx.$executeRaw`SELECT set_config('app.allow_hard_delete', 'on', true)`;
  for (const x of plan.arrays) await tx.$executeRaw`UPDATE ${q(x.t)} SET ${q(x.c)} = ARRAY(SELECT v FROM unnest(${q(x.c)}) v WHERE NOT (replace(v, 'USER:', '') = ANY(${ids}::text[]))) WHERE ${q(x.c)} && (SELECT array_agg(i) || array_agg('USER:' || i) FROM unnest(${ids}::text[]) i)`;
  const fks = await tx.$queryRaw<Fk[]>`
    SELECT c.conrelid::regclass::text AS t, a.attname::text AS c, c.confrelid::regclass::text AS ref FROM pg_constraint c JOIN pg_attribute a ON a.attrelid = c.conrelid AND a.attnum = ANY(c.conkey)
    WHERE c.contype = 'f' AND c.connamespace = 'public'::regnamespace`;
  const bare = (s: string) => s.replaceAll('"', '');
  // البرنامج يلزمه قسم أو كلية: إن رُبط بقسم تجريبي يعود إلى كليته.
  await tx.$executeRaw`UPDATE "Program" p SET "collegeId" = d."collegeId" FROM "Department" d WHERE d.id = p."departmentId" AND p."collegeId" IS NULL AND d.id = ANY(${ids}::text[])`;
  // سنة المقرر وفصله يُفرَّغان معاً (قيد في القاعدة)، فيعود المقرر الحقيقي إلى «بلا فصل».
  await tx.$executeRaw`UPDATE "StudyPlanCourse" SET "academicYearId" = NULL, "semesterId" = NULL WHERE "academicYearId" = ANY(${ids}::text[]) OR "semesterId" = ANY(${ids}::text[])`;
  // الحقول الاختيارية أولاً (وتشمل سجلات ستُحذف، حتى لا يعيق بعضها بعضاً).
  const optional = await tx.$queryRaw<Array<{ t: string; c: string }>>`SELECT table_name::text AS t, column_name::text AS c FROM information_schema.columns WHERE table_schema = 'public' AND is_nullable = 'YES' AND data_type = 'text' AND column_name ~ '(Id|By)$'`;
  for (const x of optional) if (!UNTOUCHED.has(x.t) && !HARD.has(refTo(x))) await tx.$executeRaw`UPDATE ${q(x.t)} SET ${q(x.c)} = NULL WHERE ${q(x.c)} = ANY(${ids}::text[])`;
  const links = await tx.$queryRaw<Array<{ t: string; c: string }>>`SELECT c.table_name::text AS t, c.column_name::text AS c FROM information_schema.columns c JOIN information_schema.tables b USING (table_schema, table_name) WHERE c.table_schema = 'public' AND b.table_type = 'BASE TABLE' AND c.is_nullable = 'NO' AND c.data_type = 'text' AND c.column_name ~ 'Id$' AND NOT EXISTS (SELECT 1 FROM information_schema.columns i WHERE i.table_schema = 'public' AND i.table_name = c.table_name AND i.column_name = 'id')`;
  for (const x of links) await tx.$executeRaw`DELETE FROM ${q(x.t)} WHERE ${q(x.c)} = ANY(${ids}::text[])`;
  // الأبناء قبل الآباء.
  const pending = new Set([...real].filter(([, l]) => l.length).map(([t]) => t));
  while (pending.size) {
    const ready = [...pending].filter((t) => !fks.some((f) => bare(f.ref) === t && bare(f.t) !== t && pending.has(bare(f.t))));
    if (!ready.length) throw new Error(`تعذّر ترتيب الحذف: ${[...pending].join(', ')}`);
    for (const t of ready) { await tx.$executeRaw`DELETE FROM ${q(t)} WHERE id::text = ANY(${real.get(t)!}::text[])`; pending.delete(t); }
  }
}

// كل السجلات التي تحمل بادئة البيانات التجريبية.
export async function demoRows(tx: Tx | PrismaClient) {
  const tables = await tx.$queryRaw<Array<{ t: string }>>`SELECT c.table_name::text AS t FROM information_schema.columns c JOIN information_schema.tables b USING (table_schema, table_name) WHERE c.table_schema = 'public' AND b.table_type = 'BASE TABLE' AND c.column_name = 'id' AND c.data_type = 'text'`;
  const out: Record<string, string[]> = {};
  for (const { t } of tables) { const rows = await tx.$queryRaw<Array<{ id: string }>>`SELECT id FROM ${q(t)} WHERE id LIKE ${`${MARK}%`}`; if (rows.length) out[t] = rows.map((r) => r.id); }
  return out;
}
