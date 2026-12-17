import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';
import { round2 } from './voucher-calc.js';

const num = (v: unknown) => Number(v ?? 0);
const dayStart = (d = new Date()) => new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()));
const KIND_AR: Record<string, string> = { RECEIPT: 'إيصال قبض', PAYMENT: 'سند صرف', DUE: 'مستحق', ADVANCE: 'سلفة' };

// لوحة موظف الشؤون المالية: أرقام حقيقية مجمّعة من الوحدات القائمة (قراءة فقط).
@Injectable()
export class FinanceDashboardService {
  constructor(private readonly prisma: PrismaService) {}

  async overview() {
    const today = dayStart(); const tomorrow = new Date(today.getTime() + 86400000);
    const sixAgo = new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth() - 5, 1));
    const soon = new Date(today.getTime() + 30 * 86400000);

    const [vAll, vToday, vMonths, spAll, spToday, spMonths, charges, adjusts, pendingOrders, expPending, expDue, custOverdue, contractsSoon, latest, students, colleges, unpaidInst] = await Promise.all([
      this.prisma.financeVoucher.groupBy({ by: ['kind'], where: { status: 'ACTIVE', date: { lt: tomorrow } }, _sum: { amount: true } }),
      this.prisma.financeVoucher.groupBy({ by: ['kind'], where: { status: 'ACTIVE', date: { gte: today, lt: tomorrow } }, _sum: { amount: true } }),
      this.prisma.financeVoucher.findMany({ where: { status: 'ACTIVE', kind: { in: ['RECEIPT', 'PAYMENT', 'ADVANCE'] }, date: { gte: sixAgo } }, select: { kind: true, amount: true, date: true } }),
      this.prisma.studentPayment.aggregate({ where: { status: 'ACTIVE', paidAt: { lt: tomorrow } }, _sum: { amount: true } }),
      this.prisma.studentPayment.aggregate({ where: { status: 'ACTIVE', paidAt: { gte: today, lt: tomorrow } }, _sum: { amount: true } }),
      this.prisma.studentPayment.findMany({ where: { status: 'ACTIVE', paidAt: { gte: sixAgo } }, select: { amount: true, paidAt: true } }),
      this.prisma.studentCharge.aggregate({ where: { status: 'ACTIVE' }, _sum: { amount: true } }),
      this.prisma.financialAdjustment.aggregate({ where: { status: 'APPLIED' }, _sum: { amount: true } }),
      this.prisma.paymentOrder.count({ where: { status: { in: ['PENDING', 'ACTIVATED'] } } }),
      this.prisma.expense.count({ where: { status: 'PENDING' } }),
      this.prisma.expense.count({ where: { status: { in: ['APPROVED'] }, dueDate: { lt: today } } }),
      this.prisma.custody.count({ where: { status: 'OPEN', dueDate: { lt: today } } }),
      this.prisma.contract.count({ where: { status: 'ACTIVE', endDate: { gte: today, lte: soon } } }),
      this.prisma.financeVoucher.findMany({ orderBy: { createdAt: 'desc' }, take: 8, select: { id: true, number: true, kind: true, partyName: true, description: true, amount: true, date: true, status: true } }),
      this.prisma.student.findMany({ select: { id: true, collegeId: true } }),
      this.prisma.college.findMany({ select: { id: true, nameAr: true } }),
      this.prisma.studentPayment.findMany({ where: { status: 'ACTIVE' }, select: { studentId: true, amount: true } }),
    ]);

    const vsum = (rows: typeof vAll, k: string) => num(rows.find((r) => r.kind === k)?._sum.amount);
    const inflowOf = (rows: typeof vAll) => vsum(rows, 'RECEIPT');
    const outflowOf = (rows: typeof vAll) => vsum(rows, 'PAYMENT') + vsum(rows, 'ADVANCE');

    const totalIn = round2(inflowOf(vAll) + num(spAll._sum.amount));
    const totalOut = round2(outflowOf(vAll));
    const inToday = round2(inflowOf(vToday) + num(spToday._sum.amount));
    const outToday = round2(outflowOf(vToday));
    const opening = round2(totalIn - inToday - (totalOut - outToday));
    const due = round2(num(charges._sum.amount) - num(adjusts._sum.amount) - num(spAll._sum.amount));

    // آخر 6 أشهر
    const months: Array<{ month: string; inflow: number; outflow: number }> = [];
    for (let i = 5; i >= 0; i--) { const d = new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth() - i, 1)); months.push({ month: `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`, inflow: 0, outflow: 0 }); }
    const slot = (d: Date) => months.find((m) => m.month === `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`);
    for (const v of vMonths) { const m = slot(v.date); if (!m) continue; if (v.kind === 'RECEIPT') m.inflow += num(v.amount); else m.outflow += num(v.amount); }
    for (const p of spMonths) { const m = slot(p.paidAt); if (m) m.inflow += num(p.amount); }
    months.forEach((m) => { m.inflow = round2(m.inflow); m.outflow = round2(m.outflow); });
    const mIn = months.reduce((a, m) => a + m.inflow, 0);
    const collectionPct = totalIn + due > 0 ? Math.round((totalIn / (totalIn + Math.max(due, 0))) * 100) : 0;

    // الإيرادات حسب الكلية (دفعات الطلاب فقط لأنها المرتبطة بالكلية)
    const stCollege = new Map(students.map((s) => [s.id, s.collegeId]));
    const byCol = new Map<string, number>();
    for (const p of unpaidInst) { const c = stCollege.get(p.studentId); if (c) byCol.set(c, (byCol.get(c) ?? 0) + num(p.amount)); }
    const byCollege = [...byCol.entries()].map(([id, amount]) => ({ id, name: colleges.find((c) => c.id === id)?.nameAr ?? 'كلية', amount: round2(amount) })).sort((a, b) => b.amount - a.amount).slice(0, 6);

    const urgent = [
      { key: 'orders', label: 'أوامر صرف بانتظار الإجراء', count: pendingOrders, tab: 9 },
      { key: 'expenses', label: 'طلبات مصروفات بانتظار الموافقة', count: expPending, tab: 15 },
      { key: 'expDue', label: 'مصروفات معتمدة متأخرة عن موعدها', count: expDue, tab: 15 },
      { key: 'custody', label: 'عُهد متجاوزة موعد التسوية', count: custOverdue, tab: 16 },
      { key: 'contracts', label: 'عقود تنتهي خلال 30 يومًا', count: contractsSoon, tab: 14 },
    ].filter((u) => u.count > 0);

    return {
      kpis: { due, totalIn, totalOut, pending: pendingOrders + expPending },
      cashbox: { opening, inflow: inToday, outflow: outToday, current: round2(opening + inToday - outToday) },
      months, monthsTotalIn: round2(mIn), collectionPct, byCollege,
      latest: latest.map((v) => ({ id: v.id, number: v.number, date: v.date, type: KIND_AR[v.kind] ?? v.kind, kind: v.kind, statement: v.description || v.partyName, party: v.partyName, amount: num(v.amount), status: v.status })),
      urgent,
    };
  }
}
