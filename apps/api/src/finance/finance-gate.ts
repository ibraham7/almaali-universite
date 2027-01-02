import { tr } from '../i18n/index.js';
import type { PrismaService } from '../prisma/prisma.service.js';
import { registrationCleared, withRegistrationRule } from './finance-calc.js';
import { semesterMoney, type TotalsDb } from './finance-totals.js';

type Db = Pick<PrismaService, 'semesterInstallment' | 'studentPaymentException'> & TotalsDb;

// الدفعة الأولى وحدها يشملها الاستثناء. لا استثناء لما بعدها.
export const firstInstallment = (plan: Array<{ number: number }>): number | null => (plan.length ? Math.min(...plan.map((row) => row.number)) : null);

// من وافقت المالية على استثنائه في الفصل («حالة خاصة»).
export async function exceptedStudents(db: Pick<Db, 'studentPaymentException'>, studentIds: string[], semesterId: string): Promise<Set<string>> {
  const rows = await db.studentPaymentException.findMany({ where: { semesterId, studentId: { in: studentIds }, status: 'APPROVED' }, select: { studentId: true } });
  return new Set(rows.map((row) => row.studentId));
}

// من سدّد كل رسوم الفصل (ولو بدفعة واحدة) أو أُعفي منها لا تنقصه دفعة.
async function withoutSettled(db: Db, missing: Map<string, number[]>, semesterId: string) {
  for (const [id, { total, paid }] of await semesterMoney(db, [...missing.keys()], semesterId)) if (total !== null && paid >= total) missing.delete(id);
  return missing;
}

// المستثنى يُعامل كمن سدّد الدفعة الأولى.
async function withoutExcepted(db: Db, missing: Map<string, number[]>, first: number | null, semesterId: string) {
  const waiting = [...missing].filter(([, numbers]) => first !== null && numbers.includes(first)).map(([id]) => id);
  if (!waiting.length) return missing;
  for (const id of await exceptedStudents(db, waiting, semesterId)) {
    const rest = missing.get(id)!.filter((number) => number !== first);
    if (rest.length) missing.set(id, rest); else missing.delete(id);
  }
  return missing;
}

// شرط الدفعة لتثبيت التسجيل. فصل بلا خطة دفعات = لا قيد. تُرجع رقم الدفعات الناقصة.
export async function missingRequiredInstallments(db: Db, studentIds: string[], semesterId: string | null | undefined): Promise<Map<string, number[]>> {
  const out = new Map<string, number[]>();
  if (!semesterId || !studentIds.length) return out;
  const plan = await db.semesterInstallment.findMany({ where: { semesterId }, select: { number: true, requiredForRegistration: true } });
  if (!plan.length) return out;
  const required = withRegistrationRule(plan).filter((row) => row.requiredForRegistration);
  const paid = await db.studentPayment.findMany({ where: { semesterId, studentId: { in: studentIds }, status: 'ACTIVE' }, select: { studentId: true, installmentNo: true } });
  for (const id of studentIds) {
    const miss = required.filter((r) => !paid.some((p) => p.studentId === id && p.installmentNo === r.number)).map((r) => r.number);
    if (!registrationCleared(miss.length ? [{ requiredForRegistration: true, paid: false }] : [])) out.set(id, miss);
  }
  return withoutExcepted(db, await withoutSettled(db, out, semesterId), firstInstallment(plan), semesterId);
}

export interface UnpaidInstallment { number: number; dueDate: Date; overdue: boolean }

// دفعات التسجيل الناقصة مع موعدها، لتظهر للطالب والمشرف قبل بدء التسجيل (بلا مبالغ).
export async function unpaidForRegistration(db: Db, studentId: string, semesterId: string | null | undefined, today = new Date()): Promise<UnpaidInstallment[]> {
  const missing = (await missingRequiredInstallments(db, [studentId], semesterId)).get(studentId);
  if (!missing) return [];
  const day = new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate()));
  const rows = await db.semesterInstallment.findMany({ where: { semesterId: semesterId!, number: { in: missing } }, select: { number: true, dueDate: true }, orderBy: { number: 'asc' } });
  return rows.map((row) => ({ ...row, overdue: row.dueDate < day }));
}

export const UNPAID_MESSAGE = (nums: number[]) => tr('finance:theStudentHasNotPaidInstallmentV0', { v0: nums.join(tr('common:and')) });

// دفعات انتهى موعدها ولم تُسدَّد: تمنع دخول الامتحان. فصل بلا خطة = لا منع.
export async function overdueInstallments(db: Db, studentIds: string[], semesterId: string, today = new Date()): Promise<Map<string, number[]>> {
  const out = new Map<string, number[]>();
  if (!studentIds.length) return out;
  const day = new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate()));
  const plan = withRegistrationRule(await db.semesterInstallment.findMany({ where: { semesterId }, select: { number: true, dueDate: true, requiredForRegistration: true } }));
  const due = plan.filter((p) => p.requiredForRegistration || p.dueDate < day);
  if (!due.length) return out;
  const paid = await db.studentPayment.findMany({ where: { semesterId, studentId: { in: studentIds }, status: 'ACTIVE' }, select: { studentId: true, installmentNo: true } });
  for (const id of studentIds) {
    const miss = due.filter((d) => !paid.some((p) => p.studentId === id && p.installmentNo === d.number)).map((d) => d.number);
    if (miss.length) out.set(id, miss);
  }
  return withoutExcepted(db, await withoutSettled(db, out, semesterId), firstInstallment(plan), semesterId);
}

// الفصول التي تُحجب علاماتها عن الطالب: عليه فيها دفعة مستحقة لم يسدّدها.
// فصل الخطة نفسه يتكرر كل سنة، فلا تُحجب فصول درسها قبل أن توضع خطة دفعاتها (لا سداد مسجلاً لها أصلاً).
export async function hiddenMarkSemesters(db: Db & Pick<PrismaService, 'student' | 'studentEnrollment'>, studentId: string): Promise<Set<string>> {
  const [student, enrollments] = await Promise.all([
    db.student.findUnique({ where: { id: studentId }, select: { semesterId: true } }),
    db.studentEnrollment.findMany({ where: { studentId, status: { not: 'CANCELLED' } }, select: { semesterId: true, createdAt: true } }),
  ]);
  const ids = [...new Set([...(student?.semesterId ? [student.semesterId] : []), ...enrollments.map((row) => row.semesterId)])];
  const plans = ids.length ? await db.semesterInstallment.findMany({ where: { semesterId: { in: ids } }, select: { semesterId: true, createdAt: true } }) : [];
  const due = ids.filter((id) => {
    const since = plans.filter((row) => row.semesterId === id).map((row) => row.createdAt.getTime());
    return since.length > 0 && (id === student?.semesterId || enrollments.some((row) => row.semesterId === id && row.createdAt.getTime() >= Math.min(...since)));
  });
  const unpaid = await Promise.all(due.map(async (id) => ((await overdueInstallments(db, [studentId], id)).has(studentId) ? id : null)));
  return new Set(unpaid.filter((id): id is string => id !== null));
}
