import type { PrismaService } from '../prisma/prisma.service.js';
import { HR_TYPES } from '../hr-requests/hr-defs.js';
import { TYPES } from '../requests/requests-defs.js';
import { numberOf } from '../letters/letters.service.js';
import type { ModuleKey } from './central-calc.js';

// معاملة واحدة بشكل موحّد مهما كانت وحدتها. tracked=false: سجل للعدّ فقط (سند، دفعة، وثيقة) لا يدخل نسبة الإنجاز.
export interface Fact {
  id: string; source: string; number: string; title: string; person: string; status: string; done: boolean; cancelled: boolean; tracked: boolean;
  createdAt: Date; closedAt: Date | null; dueAt: Date | null;
}
export type FactModule = Exclude<ModuleKey, 'system'>;
type Label = Record<string, string>;
type Table = 'expense' | 'studentPayment' | 'financeVoucher' | 'gradeSheet' | 'gradeAppeal' | 'studentRequest' | 'studentForm' | 'issuedDocument' | 'studentEnrollment' | 'hrLeaveRequest' | 'hrRequest' | 'libraryLoan' | 'libraryRequest' | 'storeRequest' | 'letter' | 'supportTicket' | 'siteContactMessage' | 'qaAssessment' | 'qaAction';
const DROPPED = ['CANCELLED', 'WITHDRAWN', 'VOIDED', 'REVOKED'];
interface Source { key: string; label: string; tracked: boolean; statuses: Label; done: string[]; table: Table; load: (p: PrismaService, from: Date | null, to: Date) => Promise<Fact[]> }

const REQ: Label = { SUBMITTED: 'قيد الدراسة', APPROVED: 'موافَق عليه', REJECTED: 'مرفوض', CANCELLED: 'ملغى', RETURNED: 'معاد للاستكمال' };
const S = { select: { fullName: true, firstName: true, middleName: true, familyName: true } } as const;
type Named = { fullName: string | null; firstName: string; middleName: string | null; familyName: string };
const nameOf = (s: Named) => s.fullName?.trim() || [s.firstName, s.middleName, s.familyName].filter(Boolean).join(' ');
const when = (from: Date | null, to: Date) => ({ createdAt: { ...(from ? { gte: from } : {}), lt: to } });

// بناء مصدر: القائمة done للحالات المنتهية، والملغاة لا تُحسب.
function make<T extends { id: string; createdAt: Date; status: string }>(key: string, table: Table, label: string, statuses: Label, done: string[], load: (p: PrismaService, w: ReturnType<typeof when>) => Promise<T[]>, map: (r: T) => { number?: string | null; title: string; person?: string | null; closedAt?: Date | null; dueAt?: Date | null }, tracked = true): Source {
  return {
    key, label, tracked, statuses, done, table,
    load: async (p, from, to) => (await load(p, when(from, to))).map((r) => {
      const m = map(r); const isDone = done.includes(r.status);
      return { id: r.id, source: key, number: m.number ?? '', title: m.title, person: m.person ?? '', status: r.status, done: isDone, cancelled: DROPPED.includes(r.status), tracked, createdAt: r.createdAt, closedAt: isDone ? m.closedAt ?? null : null, dueAt: m.dueAt ?? null };
    }),
  };
}
// موعد بتاريخ فقط: ينتهي بنهاية ذلك اليوم بتوقيت دمشق.
const endOf = (d: Date | null) => (d ? new Date(+d + 21 * 3_600_000) : null);

export const SOURCES: Record<FactModule, Source[]> = {
  // المالية: أعداد وحالات فقط، بلا مبالغ ولا أسماء مستفيدين.
  finance: [
    make('expense', 'expense', 'طلبات الصرف', { PENDING: 'بانتظار الاعتماد', APPROVED: 'معتمد', REJECTED: 'مرفوض', PAID: 'مصروف', CANCELLED: 'ملغى' }, ['APPROVED', 'REJECTED', 'PAID'],
      (p, where) => p.expense.findMany({ where, select: { id: true, number: true, category: true, status: true, createdAt: true, decidedAt: true, dueDate: true } }), (r) => ({ number: r.number, title: r.category, closedAt: r.decidedAt, dueAt: r.dueDate })),
    make('payment', 'studentPayment', 'دفعات الطلاب', { ACTIVE: 'مسجّلة', VOIDED: 'ملغاة' }, ['ACTIVE'],
      (p, where) => p.studentPayment.findMany({ where, select: { id: true, receiptNo: true, installmentNo: true, status: true, createdAt: true } }), (r) => ({ number: r.receiptNo, title: `القسط ${r.installmentNo}`, closedAt: r.createdAt }), false),
    make('voucher', 'financeVoucher', 'السندات', { ACTIVE: 'مسجّل', VOIDED: 'ملغى' }, ['ACTIVE'],
      (p, where) => p.financeVoucher.findMany({ where, select: { id: true, number: true, kind: true, status: true, createdAt: true } }), (r) => ({ number: r.number, title: { DUE: 'مستحق', ADVANCE: 'سلفة', PAYMENT: 'سند دفع', RECEIPT: 'سند قبض' }[r.kind as string] ?? 'سند', closedAt: r.createdAt }), false),
  ],
  exams: [
    make('sheet', 'gradeSheet', 'كشوف العلامات', { DRAFT: 'قيد الإدخال', SUBMITTED: 'مرفوع للاعتماد', DEPT_APPROVED: 'اعتمده القسم', DEAN_APPROVED: 'اعتمدته العمادة', FINAL_APPROVED: 'معتمد نهائياً', PUBLISHED: 'منشور', RETURNED: 'معاد للمدرّس' }, ['PUBLISHED'],
      (p, where) => p.gradeSheet.findMany({ where, select: { id: true, status: true, createdAt: true, publishedAt: true, entryDeadline: true, section: { select: { sectionNumber: true, course: { select: { nameAr: true } }, teacher: { select: { name: true } } } } } }), (r) => ({ number: r.section.sectionNumber, title: r.section.course.nameAr, person: r.section.teacher?.name, closedAt: r.publishedAt, dueAt: ['DRAFT', 'RETURNED'].includes(r.status) ? r.entryDeadline : null })),
    make('appeal', 'gradeAppeal', 'تظلّمات الطلاب', { SUBMITTED: 'مقدَّم', UNDER_REVIEW: 'قيد المراجعة', ACCEPTED: 'مقبول', REJECTED: 'مرفوض', WITHDRAWN: 'مسحوب' }, ['ACCEPTED', 'REJECTED'],
      (p, where) => p.gradeAppeal.findMany({ where, select: { id: true, status: true, createdAt: true, decidedAt: true, student: S } }), (r) => ({ title: 'تظلّم على نتيجة', person: nameOf(r.student), closedAt: r.decidedAt })),
  ],
  affairs: [
    make('request', 'studentRequest', 'طلبات الخدمات', { NEW: 'جديد', ASSIGNED: 'مُسند', IN_PROGRESS: 'قيد المعالجة', WAITING_COMPLETION: 'بانتظار استكمال', REFERRED: 'محال', ACCEPTED: 'مقبول', COMPLETED: 'مكتمل', REJECTED: 'مرفوض', CANCELLED: 'ملغى' }, ['COMPLETED', 'REJECTED'],
      (p, where) => p.studentRequest.findMany({ where, select: { id: true, number: true, status: true, createdAt: true, closedAt: true, dueAt: true, service: { select: { nameAr: true } }, student: S } }), (r) => ({ number: r.number, title: r.service.nameAr, person: nameOf(r.student), closedAt: r.closedAt, dueAt: r.dueAt })),
    make('form', 'studentForm', 'نماذج الطلاب', REQ, ['APPROVED', 'REJECTED'], async (p, where) => {
      const rows = await p.studentForm.findMany({ where, select: { id: true, number: true, type: true, status: true, createdAt: true, decidedAt: true, studentId: true } });
      const names = new Map((await p.student.findMany({ where: { id: { in: [...new Set(rows.map((r) => r.studentId))] } }, select: { id: true, ...S.select } })).map((s) => [s.id, nameOf(s)])); return rows.map((r) => ({ ...r, person: names.get(r.studentId) }));
    }, (r) => ({ number: r.number, title: TYPES[r.type]?.label ?? 'طلب', person: r.person, closedAt: r.decidedAt })),
    make('document', 'issuedDocument', 'الوثائق الصادرة', { ACTIVE: 'سارية', REVOKED: 'ملغاة' }, ['ACTIVE'],
      (p, where) => p.issuedDocument.findMany({ where, select: { id: true, number: true, status: true, createdAt: true, issuedAt: true, type: { select: { nameAr: true } }, student: S } }), (r) => ({ number: r.number, title: r.type.nameAr, person: nameOf(r.student), closedAt: r.issuedAt }), false),
  ],
  academic: [
    make('enrollment', 'studentEnrollment', 'تسجيلات الطلاب', { DRAFT: 'مسودة', PENDING: 'بانتظار المرشد', APPROVED: 'بانتظار تأكيد الطالب', REJECTED: 'معاد من المرشد', CONFIRMED: 'مؤكَّد', DROPPED: 'منسحب', CANCELLED: 'ملغى' }, ['CONFIRMED', 'DROPPED'],
      (p, where) => p.studentEnrollment.findMany({ where, select: { id: true, status: true, createdAt: true, updatedAt: true, student: { select: { universityId: true, ...S.select } } } }), (r) => ({ number: r.student.universityId, title: 'تسجيل مقررات الفصل', person: nameOf(r.student), closedAt: r.updatedAt })),
  ],
  hr: [
    make('leave', 'hrLeaveRequest', 'الإجازات', REQ, ['APPROVED', 'REJECTED'],
      (p, where) => p.hrLeaveRequest.findMany({ where, select: { id: true, number: true, status: true, createdAt: true, updatedAt: true, type: { select: { nameAr: true } }, employee: { select: { fullName: true } } } }), (r) => ({ number: r.number, title: r.type.nameAr, person: r.employee.fullName, closedAt: r.updatedAt })),
    make('hrRequest', 'hrRequest', 'طلبات الموظفين', REQ, ['APPROVED', 'REJECTED'],
      (p, where) => p.hrRequest.findMany({ where, select: { id: true, number: true, type: true, userName: true, status: true, createdAt: true, decidedAt: true } }), (r) => ({ number: r.number, title: HR_TYPES[r.type]?.label ?? 'طلب', person: r.userName, closedAt: r.decidedAt })),
  ],
  stores: [
    make('loan', 'libraryLoan', 'إعارات الكتب', { ACTIVE: 'معار', RETURNED: 'أُعيد', LOST: 'مفقود' }, ['RETURNED', 'LOST'],
      (p, where) => p.libraryLoan.findMany({ where, select: { id: true, status: true, createdAt: true, closedOn: true, dueOn: true, borrowerName: true, item: { select: { title: true } } } }), (r) => ({ title: r.item.title, person: r.borrowerName, closedAt: r.closedOn, dueAt: endOf(r.dueOn) }), false),
    make('libraryRequest', 'libraryRequest', 'حجوزات وطلبات المكتبة', { PENDING: 'بانتظار الرد', READY: 'جاهز للاستلام', DONE: 'منفَّذ', REJECTED: 'مرفوض', CANCELLED: 'ملغى', EXPIRED: 'انتهت مدته' }, ['DONE', 'REJECTED', 'EXPIRED'],
      (p, where) => p.libraryRequest.findMany({ where, select: { id: true, status: true, createdAt: true, decidedAt: true, borrowerName: true, item: { select: { title: true } } } }), (r) => ({ title: r.item.title, person: r.borrowerName, closedAt: r.decidedAt })),
    make('storeRequest', 'storeRequest', 'طلبات المستودع', { PENDING: 'بانتظار الموافقة', APPROVED: 'موافَق عليه', ISSUED: 'مصروف', REJECTED: 'مرفوض', CANCELLED: 'ملغى' }, ['ISSUED', 'REJECTED'],
      (p, where) => p.storeRequest.findMany({ where, select: { id: true, number: true, status: true, createdAt: true, decidedAt: true, requesterName: true, purpose: true } }), (r) => ({ number: String(r.number), title: r.purpose, person: r.requesterName, closedAt: r.decidedAt })),
  ],
  letters: [
    make('letter', 'letter', 'الكتب الرسمية', { OPEN: 'مفتوح', ARCHIVED: 'مؤرشف' }, ['ARCHIVED'],
      // الكتاب السري يظهر عدداً فقط، بلا موضوع ولا جهة.
      (p, where) => p.letter.findMany({ where, select: { id: true, direction: true, year: true, seq: true, subject: true, party: true, confidential: true, status: true, createdAt: true, closedAt: true, dueOn: true } }), (r) => ({ number: numberOf(r), title: r.confidential ? 'كتاب سري' : r.subject, person: r.confidential ? '' : r.party, closedAt: r.closedAt, dueAt: endOf(r.dueOn) })),
  ],
  support: [
    make('ticket', 'supportTicket', 'المشكلات والاقتراحات', { NEW: 'جديد', IN_REVIEW: 'قيد المراجعة', ANSWERED: 'أُجيب عنه' }, ['ANSWERED'],
      (p, where) => p.supportTicket.findMany({ where, select: { id: true, title: true, status: true, createdAt: true, updatedAt: true } }), (r) => ({ title: r.title, closedAt: r.updatedAt })),
    make('message', 'siteContactMessage', 'رسائل الموقع', { NEW: 'جديدة', READ: 'مقروءة', REPLIED: 'تم الرد', ARCHIVED: 'مؤرشفة' }, ['REPLIED', 'ARCHIVED'],
      (p, where) => p.siteContactMessage.findMany({ where, select: { id: true, subject: true, name: true, status: true, createdAt: true, repliedAt: true, handledAt: true } }), (r) => ({ title: r.subject || 'رسالة تواصل', person: r.name, closedAt: r.repliedAt ?? r.handledAt })),
  ],
  // الجودة: التقييمات وخطط التحسين. الشكاوى سرية فلا تُعرض هنا.
  quality: [
    make('assessment', 'qaAssessment', 'تقييمات الوحدات', { OPEN: 'قيد الاستكمال', UNIT_REVIEW: 'لدى مدير الوحدة', SUBMITTED: 'قيد مراجعة المكتب', RETURNED: 'معادة لاستكمال النواقص', REVIEWED: 'بانتظار الاعتماد', APPROVED: 'معتمدة' }, ['APPROVED'],
      (p, where) => p.qaAssessment.findMany({ where, select: { id: true, status: true, createdAt: true, approvedAt: true, dueOn: true, unit: { select: { nameAr: true } }, cycle: { select: { number: true, title: true } } } }), (r) => ({ number: r.cycle.number, title: `${r.unit.nameAr} — ${r.cycle.title}`, closedAt: r.approvedAt, dueAt: endOf(r.dueOn) })),
    make('action', 'qaAction', 'خطط التحسين', { PLANNED: 'لم تبدأ', IN_PROGRESS: 'قيد التنفيذ', DONE: 'بانتظار التحقق', EFFECTIVE: 'فعّالة', INEFFECTIVE: 'غير فعّالة' }, ['DONE', 'EFFECTIVE', 'INEFFECTIVE'],
      (p, where) => p.qaAction.findMany({ where, select: { id: true, title: true, ownerName: true, status: true, createdAt: true, doneAt: true, dueOn: true, finding: { select: { number: true } } } }), (r) => ({ number: r.finding.number, title: r.title, person: r.ownerName, closedAt: r.doneAt, dueAt: endOf(r.dueOn) })),
  ],
};
export const FACT_MODULES = Object.keys(SOURCES) as FactModule[];
export const isFactModule = (k: string): k is FactModule => Object.hasOwn(SOURCES, k);
export const statusLabel = (m: FactModule, f: Pick<Fact, 'source' | 'status'>) => SOURCES[m].find((s) => s.key === f.source)?.statuses[f.status] ?? 'حالة أخرى';
export const sourceLabel = (m: FactModule, key: string) => SOURCES[m].find((s) => s.key === key)?.label ?? '';
export const loadFacts = async (p: PrismaService, m: FactModule, from: Date | null, to: Date) => (await Promise.all(SOURCES[m].map((s) => s.load(p, from, to)))).flat();

// عدّ سريع بالحالة دون تحميل السجلات: [الإجمالي دون الملغى، المنجز، ما أُنشئ منذ since].
type Counter = { groupBy(a: { by: ['status']; _count: { _all: true }; where?: object }): Promise<Array<{ status: string; _count: { _all: number } }>>; count(a: { where: object }): Promise<number> };
export async function countModule(p: PrismaService, m: FactModule, since: Date) {
  const all = await Promise.all(SOURCES[m].map(async (s) => {
    const t = p[s.table] as unknown as Counter; const [groups, recent] = await Promise.all([s.tracked ? t.groupBy({ by: ['status'], _count: { _all: true } }) : [], t.count({ where: { createdAt: { gte: since } } })]);
    const sum = (ok: (status: string) => boolean) => groups.reduce((a, g) => a + (ok(g.status) ? g._count._all : 0), 0);
    return [sum((x) => !DROPPED.includes(x)), sum((x) => s.done.includes(x)), recent];
  }));
  const add = (i: number) => all.reduce((a, x) => a + x[i], 0);
  return { key: m, total: add(0), done: add(1), recent: add(2) };
}
