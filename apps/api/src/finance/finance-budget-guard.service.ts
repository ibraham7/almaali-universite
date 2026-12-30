import { tr, trLater } from '../i18n/index.js';
import { BadRequestException, Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';
import { AccessControlService, type Actor } from '../access-control/access-control.service.js';
import { activeUsersWithRoles, notifyUsers } from '../notifications/notify.js';
import { alertLevelOf, budgetHealth } from './budget-calc.js';
import { round2 } from './voucher-calc.js';

const num = (v: unknown) => Number(v ?? 0);
export interface SpendCheck { kind: string; category: string; amount: number; date: Date; unitId?: string | null; overBudget?: boolean }

// حارس الموازنة: يمنع الصرف الذي يتجاوز سقف بند معتمد ما لم يأذن صاحب صلاحية اعتماد الموازنة، وينبّه عند الاقتراب أو التجاوز.
@Injectable()
export class FinanceBudgetGuardService {
  constructor(private readonly prisma: PrismaService, private readonly access: AccessControlService) {}

  private async spent(year: number, category: string, unitId: string | null) {
    const r = await this.prisma.financeVoucher.aggregate({ _sum: { amount: true }, where: { status: 'ACTIVE', kind: 'PAYMENT', category, unitId, date: { gte: new Date(`${year}-01-01T00:00:00Z`), lte: new Date(`${year}-12-31T23:59:59.999Z`) } } });
    return num(r._sum.amount);
  }

  private async line(c: SpendCheck) {
    if (c.kind !== 'PAYMENT') return null;
    const year = c.date.getUTCFullYear();
    const by = await this.prisma.budgetYear.findUnique({ where: { year } });
    if (!by || by.status !== 'APPROVED') return null;
    const line = await this.prisma.budgetLine.findUnique({ where: { year_kind_category_unitId: { year, kind: 'EXPENSE', category: c.category, unitId: c.unitId ?? '' } } });
    return line ? { year, line, alertPercent: by.alertPercent } : null;
  }

  async assertWithinCeiling(actor: Actor, c: SpendCheck) {
    const f = await this.line(c); if (!f) return;
    const ceiling = num(f.line.ceiling ?? f.line.planned);
    const after = round2((await this.spent(f.year, c.category, c.unitId ?? null)) + c.amount);
    if (after <= ceiling + 0.0001) return;
    if (c.overBudget && (await this.access.has(actor, ['finance.budget.approve']))) return;
    throw new BadRequestException(tr('finance:thisSpendingExceedsTheCeilingOfThe', { category: c.category, year: f.year, ceiling, after }));
  }

  async afterSpend(c: SpendCheck) {
    try {
      const f = await this.line(c); if (!f) return;
      const ceiling = num(f.line.ceiling ?? f.line.planned);
      const actual = await this.spent(f.year, c.category, c.unitId ?? null);
      const health = budgetHealth(actual, ceiling, f.alertPercent); const level = alertLevelOf(health);
      if (level <= f.line.alertLevel) return;
      const claimed = await this.prisma.budgetLine.updateMany({ where: { id: f.line.id, alertLevel: { lt: level } }, data: { alertLevel: level } });
      if (!claimed.count) return;
      const grants = await this.prisma.jobRolePermission.findMany({ where: { permission: { key: 'finance.budget.view' } }, select: { jobRole: { select: { assignments: { select: { userId: true } } } } } });
      const admins = await activeUsersWithRoles(this.prisma, ['SYSTEM_ADMIN']);
      const ids = [...new Set([...grants.flatMap((g) => g.jobRole.assignments.map((a) => a.userId)), ...admins])];
      await notifyUsers(this.prisma, ids, { kind: 'BUDGET', title: level === 2 ? trLater('finance:theCeilingOfTheItemCategoryHas', { category: c.category }) : trLater('finance:theItemCategoryIsCloseToIts', { category: c.category, v1: Math.round((actual / ceiling) * 100) }), body: trLater('finance:yearBudgetSpentActualOfCeiling', { year: f.year, actual: round2(actual), ceiling }), link: '/finance' });
    } catch { /* التنبيه لا يُفشل السند */ }
  }
}
