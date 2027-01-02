import type { PrismaService } from '../prisma/prisma.service.js';
import { balanceOf, resolvePrice, round2, type PriceRow } from './finance-account-calc.js';
import type { SemesterMoney } from './finance-calc.js';

export type TotalsDb = Pick<PrismaService, 'studentCharge' | 'financialAdjustment' | 'studentPayment' | 'studentEnrollment' | 'student' | 'semester' | 'creditHourPrice'>;

// رسوم كل طالب في الفصل وما سدّده. من لم تُحتسب رسوم ساعاته بعد تُقدَّر من تسجيله المعتمد بالسعر الساري، بالحساب نفسه.
export async function semesterMoney(db: TotalsDb, studentIds: string[], semesterId: string, today = new Date()): Promise<Map<string, SemesterMoney>> {
  const out = new Map<string, SemesterMoney>();
  if (!studentIds.length) return out;
  const where = { semesterId, studentId: { in: studentIds } };
  const [charges, adjustments, payments] = await Promise.all([
    db.studentCharge.findMany({ where: { ...where, status: 'ACTIVE' }, select: { studentId: true, kind: true, amount: true } }),
    db.financialAdjustment.findMany({ where: { ...where, status: 'APPLIED' }, select: { studentId: true, amount: true } }),
    db.studentPayment.findMany({ where: { ...where, status: 'ACTIVE' }, select: { studentId: true, amount: true } }),
  ]);
  const charged = new Set(charges.filter((row) => row.kind === 'TUITION').map((row) => row.studentId));
  const tuition = await expectedTuition(db, studentIds.filter((id) => !charged.has(id)), semesterId, today);
  const of = (rows: Array<{ studentId: string; amount: unknown }>, id: string) => rows.filter((row) => row.studentId === id).map((row) => Number(row.amount));
  for (const id of studentIds) {
    const expected = tuition.get(id);
    const sums = balanceOf({ charges: [...of(charges, id), ...(expected ? [expected] : [])], adjustments: of(adjustments, id), payments: of(payments, id) });
    out.set(id, { total: charged.has(id) || expected ? Math.max(0, round2(sums.due - sums.adjusted)) : null, paid: sums.paid });
  }
  return out;
}

async function expectedTuition(db: TotalsDb, studentIds: string[], semesterId: string, today: Date): Promise<Map<string, number>> {
  const out = new Map<string, number>();
  const enrollments = studentIds.length ? await db.studentEnrollment.findMany({
    where: { semesterId, studentId: { in: studentIds }, status: { in: ['APPROVED', 'CONFIRMED'] } },
    select: { studentId: true, items: { where: { status: 'ACTIVE' }, select: { course: { select: { credits: true } } } } },
  }) : [];
  if (!enrollments.length) return out;
  const [students, semester, prices] = await Promise.all([
    db.student.findMany({ where: { id: { in: enrollments.map((row) => row.studentId) } }, select: { id: true, collegeId: true, departmentId: true, programId: true } }),
    db.semester.findUnique({ where: { id: semesterId }, select: priceSemester }),
    db.creditHourPrice.findMany(),
  ]);
  if (!semester) return out;
  const rows = prices.map(priceRow);
  for (const enrollment of enrollments) {
    const student = students.find((row) => row.id === enrollment.studentId);
    const credits = enrollment.items.reduce((sum, item) => sum + item.course.credits, 0);
    const price = student && credits ? resolvePrice(rows, priceTarget(student, semester), today.toISOString().slice(0, 10)) : null;
    if (price) out.set(enrollment.studentId, credits * price.pricePerHour);
  }
  return out;
}

export const priceRow = (row: { id: string; scopeType: PriceRow['scopeType']; scopeId: string | null; levelNumber: number | null; pricePerHour: unknown; effectiveFrom: Date; cancelled: boolean }): PriceRow =>
  ({ id: row.id, scopeType: row.scopeType, scopeId: row.scopeId, levelNumber: row.levelNumber, pricePerHour: Number(row.pricePerHour), effectiveFrom: row.effectiveFrom.toISOString().slice(0, 10), cancelled: row.cancelled });

// ما يحدد سعر ساعة الطالب: كليته وقسمه وبرنامجه، وما نقص منها يؤخذ من خطة الفصل.
export const priceSemester = { academicYear: { select: { levelNumber: true, studyPlan: { select: { programId: true, program: { select: { departmentId: true, collegeId: true, department: { select: { collegeId: true } } } } } } } } } as const;
interface Placement { collegeId: string | null; departmentId: string | null; programId: string | null }
interface PriceSemester { academicYear: { levelNumber: number; studyPlan: { programId: string; program: { departmentId: string | null; collegeId: string | null; department: { collegeId: string } | null } } } }
export function priceTarget(student: Placement, semester: PriceSemester) {
  const { levelNumber, studyPlan: { programId, program } } = semester.academicYear;
  return { collegeId: student.collegeId ?? program.collegeId ?? program.department?.collegeId ?? null, departmentId: student.departmentId ?? program.departmentId, programId: student.programId ?? programId, levelNumber };
}
