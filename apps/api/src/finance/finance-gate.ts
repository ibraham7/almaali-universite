import { tr } from '../i18n/index.js';
import type { PrismaService } from '../prisma/prisma.service.js';
import { registrationCleared } from './finance-calc.js';

type Db = Pick<PrismaService, 'semesterInstallment' | 'studentPayment'>;

// شرط الدفعة لتثبيت التسجيل. فصل بلا خطة دفعات (أو بلا دفعة مشروطة) = لا قيد. تُرجع رقم الدفعات الناقصة.
export async function missingRequiredInstallments(db: Db, studentIds: string[], semesterId: string | null | undefined): Promise<Map<string, number[]>> {
  const out = new Map<string, number[]>();
  if (!semesterId || !studentIds.length) return out;
  const required = await db.semesterInstallment.findMany({ where: { semesterId, requiredForRegistration: true }, select: { number: true } });
  if (!required.length) return out;
  const paid = await db.studentPayment.findMany({ where: { semesterId, studentId: { in: studentIds }, status: 'ACTIVE' }, select: { studentId: true, installmentNo: true } });
  for (const id of studentIds) {
    const miss = required.filter((r) => !paid.some((p) => p.studentId === id && p.installmentNo === r.number)).map((r) => r.number);
    if (!registrationCleared(miss.length ? [{ requiredForRegistration: true, paid: false }] : [])) out.set(id, miss);
  }
  return out;
}

export interface UnpaidInstallment { number: number; dueDate: Date; overdue: boolean }

// دفعات التسجيل الناقصة مع موعدها، لتظهر للطالب والمرشد قبل بدء التسجيل (بلا مبالغ).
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
  const plan = await db.semesterInstallment.findMany({ where: { semesterId }, select: { number: true, dueDate: true, requiredForRegistration: true } });
  const due = plan.filter((p) => p.requiredForRegistration || p.dueDate < day);
  if (!due.length) return out;
  const paid = await db.studentPayment.findMany({ where: { semesterId, studentId: { in: studentIds }, status: 'ACTIVE' }, select: { studentId: true, installmentNo: true } });
  for (const id of studentIds) {
    const miss = due.filter((d) => !paid.some((p) => p.studentId === id && p.installmentNo === d.number)).map((d) => d.number);
    if (miss.length) out.set(id, miss);
  }
  return out;
}
