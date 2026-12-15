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

export const UNPAID_MESSAGE = (nums: number[]) => `لم يسدّد الطالب الدفعة رقم ${nums.join(' و')} المطلوبة لتثبيت التسجيل، فلا يحقّ له تسجيل المقررات.`;
