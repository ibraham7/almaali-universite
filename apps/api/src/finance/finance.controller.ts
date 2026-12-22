import { Body, Controller, Delete, Get, Param, Post, Put, Query, Req, UseGuards } from '@nestjs/common';
import { JwtGuard } from '../auth/guards/jwt/jwt.guard.js';
import { RolesGuard } from '../auth/guards/roles/roles.guard.js';
import { PermissionGuard, RequirePermission } from '../access-control/require-permission.js';
import { FinanceService, type RecordBody } from './finance.service.js';
import { FinanceAccountService } from './finance-account.service.js';
import { FinanceAssetService, type AssetBody } from './finance-asset.service.js';
import { FinanceBudgetService } from './finance-budget.service.js';
import { FinanceDashboardService } from './finance-dashboard.service.js';
import { FinanceOrderService } from './finance-order.service.js';
import { FinanceVoucherService, type VoucherBody } from './finance-voucher.service.js';
import type { InstallmentDef } from './finance-calc.js';
import { FINANCE_INDICATORS, FinanceStaffGuard, financeAccess } from './finance-staff.guard.js';
import { AccessControlService } from '../access-control/access-control.service.js';

interface AuthRequest { user: { id: string; role: string; roles?: string[] } }

// الدفعات المالية: خطة الدفعات لكل فصل، تسجيل السداد، وربط تثبيت التسجيل بها.
@Controller('finance')
@UseGuards(JwtGuard, RolesGuard, FinanceStaffGuard, PermissionGuard)
export class FinanceController {
  constructor(private readonly finance: FinanceService, private readonly account: FinanceAccountService, private readonly vouchers: FinanceVoucherService, private readonly orders: FinanceOrderService, private readonly budget: FinanceBudgetService, private readonly assets: FinanceAssetService, private readonly dashboard: FinanceDashboardService, private readonly access: AccessControlService) {}

  // ما يملكه المستخدم من الشؤون المالية (لإظهار القائمة والأقسام). متاح لكل مستخدم مسجّل.
  @Get('access') async myAccess(@Req() req: AuthRequest) {
    const { staff, keys } = await financeAccess(this.access, req.user);
    return { staff, keys: [...keys] };
  }

  @Get('dashboard') @RequirePermission('finance.vouchers.view', 'finance.reports.view', 'finance.payments.view', 'finance.expenses.view', 'finance.budget.view', FINANCE_INDICATORS)
  async dashboardOverview(@Req() req: AuthRequest) {
    const data = await this.dashboard.overview();
    // من يطّلع على المؤشرات فقط لا يرى تفاصيل العمليات.
    const { staff, keys } = await financeAccess(this.access, req.user);
    return staff || keys.has('finance.vouchers.view') ? data : { ...data, latest: [] };
  }

  @Get('mine') mine(@Req() req: AuthRequest) { return this.finance.mine(req.user.id); }

  @Get('semesters') @RequirePermission('finance.payments.view', 'finance.installments.manage')
  semesters() { return this.finance.semesters(); }

  @Get('plan/:semesterId') @RequirePermission('finance.payments.view', 'finance.installments.manage')
  plan(@Param('semesterId') id: string) { return this.finance.plan(id); }

  @Put('plan') @RequirePermission('finance.installments.manage')
  savePlan(@Body() b: { semesterIds: string[]; installments: InstallmentDef[] }, @Req() req: AuthRequest) { return this.finance.savePlan(req.user.id, b.semesterIds, b.installments); }

  @Get('students/search') @RequirePermission('finance.payments.view')
  find(@Query('q') q = '') { return this.finance.findStudents(q); }

  @Get('students/:studentId/:semesterId') @RequirePermission('finance.payments.view')
  clearance(@Param('studentId') s: string, @Param('semesterId') sem: string) { return this.finance.clearance(s, sem); }

  @Get('payments') @RequirePermission('finance.payments.view')
  list(@Query() q: { semesterId?: string; installmentNo?: string; status?: string; search?: string; page?: string }) {
    return this.finance.list({ semesterId: q.semesterId, installmentNo: q.installmentNo ? Number(q.installmentNo) : undefined, status: q.status, search: q.search, page: q.page ? Number(q.page) : 0 });
  }

  @Post('payments') @RequirePermission('finance.payments.create')
  record(@Body() b: RecordBody, @Req() req: AuthRequest) { return this.finance.record(req.user, b); }

  @Get('payments/:id/receipt') @RequirePermission('finance.payments.view')
  receipt(@Param('id') id: string) { return this.finance.receipt(id); }

  @Post('payments/:id/void') @RequirePermission('finance.payments.create')
  voidPayment(@Param('id') id: string, @Body() b: { reason?: string }, @Req() req: AuthRequest) { return this.finance.voidPayment(req.user.id, id, b?.reason); }

  /* ---- أسعار الساعات ---- */
  @Get('prices/options') @RequirePermission('finance.prices.view')
  priceOptions() { return this.account.priceOptions(); }
  @Get('prices') @RequirePermission('finance.prices.view')
  prices() { return this.account.prices(); }
  @Post('prices') @RequirePermission('finance.prices.manage')
  createPrice(@Body() b: Parameters<FinanceAccountService['createPrice']>[1], @Req() req: AuthRequest) { return this.account.createPrice(req.user.id, b); }
  @Post('prices/:id/cancel') @RequirePermission('finance.prices.manage')
  cancelPrice(@Param('id') id: string, @Body() b: { reason?: string }, @Req() req: AuthRequest) { return this.account.cancelPrice(req.user.id, id, b?.reason); }

  /* ---- الاستحقاقات ---- */
  @Post('charges/tuition') @RequirePermission('finance.charges.manage')
  tuition(@Body() b: { studentId: string; semesterId: string }, @Req() req: AuthRequest) { return this.account.generateTuition(req.user.id, b.studentId, b.semesterId); }
  @Post('charges/tuition-bulk') @RequirePermission('finance.charges.manage')
  tuitionBulk(@Body() b: { semesterId: string }, @Req() req: AuthRequest) { return this.account.generateTuitionBulk(req.user.id, b.semesterId); }
  @Post('charges') @RequirePermission('finance.charges.manage')
  addCharge(@Body() b: Parameters<FinanceAccountService['addCharge']>[1], @Req() req: AuthRequest) { return this.account.addCharge(req.user.id, b); }
  @Post('charges/:id/void') @RequirePermission('finance.charges.manage')
  voidCharge(@Param('id') id: string, @Body() b: { reason?: string }, @Req() req: AuthRequest) { return this.account.voidCharge(req.user.id, id, b?.reason); }

  /* ---- الحساب المالي ---- */
  @Get('account/mine') accountMine(@Req() req: AuthRequest) { return this.account.mineAccount(req.user.id); }
  @Get('account/:studentId') @RequirePermission('finance.accounts.view')
  accountOf(@Param('studentId') id: string) { return this.account.account(id); }

  /* ---- الإعفاءات والتخفيضات ---- */
  @Get('adjustments') @RequirePermission('finance.accounts.view', 'finance.adjustments.approve')
  adjustments(@Query('status') status?: string) { return this.account.adjustments(status); }
  @Post('adjustments') @RequirePermission('finance.adjustments.create')
  requestAdj(@Body() b: Parameters<FinanceAccountService['requestAdjustment']>[1], @Req() req: AuthRequest) { return this.account.requestAdjustment(req.user.id, b); }
  @Post('adjustments/:id/decide') @RequirePermission('finance.adjustments.approve')
  decideAdj(@Param('id') id: string, @Body() b: { approve: boolean; note?: string }, @Req() req: AuthRequest) { return this.account.decideAdjustment(req.user.id, id, b?.approve === true, b?.note); }
  @Post('adjustments/:id/void') @RequirePermission('finance.adjustments.approve')
  voidAdj(@Param('id') id: string, @Body() b: { reason?: string }, @Req() req: AuthRequest) { return this.account.voidAdjustment(req.user.id, id, b?.reason); }

  /* ---- الصناديق ---- */
  @Get('cashboxes') @RequirePermission('finance.payments.view', 'finance.payments.create', 'finance.cashboxes.manage')
  cashboxes() { return this.account.cashboxes(); }
  @Post('cashboxes') @RequirePermission('finance.cashboxes.manage')
  createBox(@Body() b: { name?: string }, @Req() req: AuthRequest) { return this.account.createCashbox(req.user.id, b?.name); }
  @Post('cashboxes/:id/toggle') @RequirePermission('finance.cashboxes.manage')
  toggleBox(@Param('id') id: string, @Req() req: AuthRequest) { return this.account.toggleCashbox(req.user.id, id); }

  /* ---- الإحصاءات والتقارير ---- */
  @Get('reports/summary') @RequirePermission('finance.reports.view')
  summary(@Query() q: { semesterId?: string; collegeId?: string }) { return this.account.summary(q); }
  @Get('reports/receivables') @RequirePermission('finance.reports.view', 'finance.accounts.view')
  receivables(@Query() q: Parameters<FinanceAccountService['receivables']>[0]) { return this.account.receivables(q); }
  @Post('reports/receivables/remind') @RequirePermission('finance.installments.manage', 'finance.charges.manage')
  remindReceivables(@Body() b: { studentIds?: string[] }, @Req() req: AuthRequest) { return this.account.remindReceivables(req.user.id, b?.studentIds); }
  @Get('reports/collection') @RequirePermission('finance.reports.view')
  collection(@Query() q: { from?: string; to?: string; cashboxId?: string; method?: string; semesterId?: string }) { return this.account.collectionReport(q); }
  @Get('reports/cashboxes') @RequirePermission('finance.reports.view')
  cashboxReport(@Query() q: { from?: string; to?: string }) { return this.account.cashboxReport(q); }

  /* ---------- السندات العامة وأطرافها ---------- */
  @Get('parties') @RequirePermission('finance.vouchers.view')
  parties(@Query() q: { kind?: string; search?: string }) { return this.vouchers.parties(q); }
  @Post('parties') @RequirePermission('finance.parties.manage')
  createParty(@Body() b: Parameters<FinanceVoucherService['saveParty']>[1]) { return this.vouchers.saveParty(null, b); }
  @Put('parties/:id') @RequirePermission('finance.parties.manage')
  saveParty(@Param('id') id: string, @Body() b: Parameters<FinanceVoucherService['saveParty']>[1]) { return this.vouchers.saveParty(id, b); }
  @Get('parties/:id/statement') @RequirePermission('finance.vouchers.view')
  partyStatement(@Param('id') id: string, @Query() q: { from?: string; to?: string }) { return this.vouchers.partyStatement(id, q); }

  @Get('vouchers') @RequirePermission('finance.vouchers.view')
  voucherList(@Query() q: Parameters<FinanceVoucherService['list']>[0]) { return this.vouchers.list(q); }
  @Post('vouchers') @RequirePermission('finance.vouchers.create')
  voucherCreate(@Body() b: VoucherBody, @Req() req: AuthRequest) { return this.vouchers.create(req.user, b); }
  @Get('vouchers/:id') @RequirePermission('finance.vouchers.view')
  voucherGet(@Param('id') id: string) { return this.vouchers.get(id); }
  @Post('vouchers/:id/void') @RequirePermission('finance.vouchers.delete')
  voucherVoid(@Param('id') id: string, @Body() b: { reason?: string }) { return this.vouchers.void(id, b?.reason); }

  @Get('reports/supply-list') @RequirePermission('finance.reports.view', 'finance.payments.view')
  supplyList(@Query() q: Parameters<FinanceVoucherService['supplyList']>[0]) { return this.vouchers.supplyList(q); }

  /* ---------- أوامر الصرف: منح ومكافآت بتفعيل الإدارة ---------- */
  @Get('orders/kinds') @RequirePermission('finance.orders.view')
  orderKinds() { return this.orders.kinds(); }
  @Get('orders') @RequirePermission('finance.orders.view')
  orderList(@Query() q: { status?: string; kind?: string; search?: string; page?: string }) { return this.orders.list(q); }
  @Get('orders/:id') @RequirePermission('finance.orders.view')
  orderGet(@Param('id') id: string) { return this.orders.get(id); }
  @Post('orders') @RequirePermission('finance.orders.create')
  orderCreate(@Body() b: Parameters<FinanceOrderService['create']>[1], @Req() req: AuthRequest) { return this.orders.create(req.user, b); }
  @Post('orders/:id/activate') @RequirePermission('finance.orders.approve')
  orderActivate(@Param('id') id: string, @Req() req: AuthRequest) { return this.orders.activate(req.user, id); }
  @Post('orders/:id/reject') @RequirePermission('finance.orders.approve')
  orderReject(@Param('id') id: string, @Body() b: { note?: string }, @Req() req: AuthRequest) { return this.orders.reject(req.user, id, b?.note); }
  @Post('orders/:id/pay') @RequirePermission('finance.order_pay.create')
  orderPay(@Param('id') id: string, @Body() b: { cashboxId?: string; method?: string }, @Req() req: AuthRequest) { return this.orders.pay(req.user, id, b ?? {}); }
  @Post('orders/:id/void') @RequirePermission('finance.orders.create')
  orderVoid(@Param('id') id: string, @Body() b: { note?: string }) { return this.orders.void(id, b?.note); }

  /* ---------- الموازنة والرواتب والتقارير المالية ---------- */
  @Get('budget') @RequirePermission('finance.budget.view')
  budgetGet(@Query() q: { year?: string; unit?: string }) { return this.budget.budget(q.year, q.unit); }
  @Post('budget/lines') @RequirePermission('finance.budget.manage')
  budgetSave(@Body() b: Parameters<FinanceBudgetService['saveLine']>[1], @Req() req: AuthRequest) { return this.budget.saveLine(req.user, b); }
  @Delete('budget/lines/:id') @RequirePermission('finance.budget.manage')
  budgetDelete(@Param('id') id: string) { return this.budget.deleteLine(id); }
  @Post('budget/:year/approve') @RequirePermission('finance.budget.approve')
  budgetApprove(@Param('year') year: string, @Req() req: AuthRequest) { return this.budget.approveYear(req.user, year); }
  @Post('budget/:year/reopen') @RequirePermission('finance.budget.approve')
  budgetReopen(@Param('year') year: string, @Body() b: { reason?: string }, @Req() req: AuthRequest) { return this.budget.reopenYear(req.user, year, b?.reason); }
  @Post('budget/:year/alert') @RequirePermission('finance.budget.manage')
  budgetAlert(@Param('year') year: string, @Body() b: { percent?: number }) { return this.budget.setAlertPercent(year, b?.percent); }
  @Post('budget-units') @RequirePermission('finance.budget.manage')
  unitAdd(@Body() b: { name?: string; collegeId?: string }) { return this.budget.addUnit(b); }
  @Post('budget-units/sync-colleges') @RequirePermission('finance.budget.manage')
  unitSync() { return this.budget.syncColleges(); }
  @Post('budget-units/:id/active') @RequirePermission('finance.budget.manage')
  unitActive(@Param('id') id: string, @Body() b: { isActive?: boolean }) { return this.budget.setUnitActive(id, !!b?.isActive); }
  @Get('reports/cashflow') @RequirePermission('finance.budget.view', 'finance.reports.view')
  cashflow(@Query() q: { year?: string }) { return this.budget.cashflow(q.year); }
  @Get('reports/advances') @RequirePermission('finance.payroll.view', 'finance.reports.view')
  advancesSheet() { return this.budget.advancesSheet(); }
  @Get('reports/tax') @RequirePermission('finance.payroll.view')
  taxStatement(@Query() q: { year?: string }) { return this.budget.taxStatement(q.year); }

  @Get('salaries') @RequirePermission('finance.payroll.view')
  salaries() { return this.budget.salaries(); }
  @Put('salaries/:partyId') @RequirePermission('finance.payroll.manage')
  saveSalary(@Param('partyId') partyId: string, @Body() b: Parameters<FinanceBudgetService['saveSalary']>[1]) { return this.budget.saveSalary(partyId, b); }
  @Get('payroll') @RequirePermission('finance.payroll.view')
  payrollRuns() { return this.budget.runs(); }
  @Post('payroll') @RequirePermission('finance.payroll.manage')
  payrollCreate(@Body() b: { month?: string }, @Req() req: AuthRequest) { return this.budget.createRun(req.user, b?.month); }
  @Get('payroll/:id') @RequirePermission('finance.payroll.view')
  payrollGet(@Param('id') id: string) { return this.budget.run(id); }
  @Put('payroll/lines/:lineId') @RequirePermission('finance.payroll.manage')
  payrollLine(@Param('lineId') lineId: string, @Body() b: Parameters<FinanceBudgetService['updateLine']>[1]) { return this.budget.updateLine(lineId, b); }
  @Post('payroll/:id/approve') @RequirePermission('finance.payroll.approve')
  payrollApprove(@Param('id') id: string, @Req() req: AuthRequest) { return this.budget.approveRun(req.user, id); }
  @Delete('payroll/:id') @RequirePermission('finance.payroll.manage')
  payrollDelete(@Param('id') id: string) { return this.budget.deleteRun(id); }

  /* ---------- سجل موجودات الجامعة (الأصول) ---------- */
  @Get('assets/categories') @RequirePermission('finance.assets.view')
  assetCats() { return this.assets.categories(); }
  @Get('assets/options') @RequirePermission('finance.assets.view')
  assetOptions() { return this.assets.options(); }
  @Get('assets') @RequirePermission('finance.assets.view')
  assetList(@Query() q: Parameters<FinanceAssetService['list']>[0]) { return this.assets.list(q); }
  @Get('assets/:id') @RequirePermission('finance.assets.view')
  assetGet(@Param('id') id: string) { return this.assets.get(id); }
  @Post('assets') @RequirePermission('finance.assets.manage')
  assetCreate(@Body() b: AssetBody, @Req() req: AuthRequest) { return this.assets.create(req.user, b); }
  @Put('assets/:id') @RequirePermission('finance.assets.manage')
  assetUpdate(@Param('id') id: string, @Body() b: AssetBody) { return this.assets.update(id, b); }
  @Post('assets/:id/transfer') @RequirePermission('finance.assets.manage')
  assetTransfer(@Param('id') id: string, @Body() b: Parameters<FinanceAssetService['transfer']>[2], @Req() req: AuthRequest) { return this.assets.transfer(req.user, id, b); }
  @Post('assets/:id/status') @RequirePermission('finance.assets.manage')
  assetStatus(@Param('id') id: string, @Body() b: { status?: string; note?: string }, @Req() req: AuthRequest) { return this.assets.setStatus(req.user, id, b); }
  @Post('assets/:id/maintenance') @RequirePermission('finance.assets.manage')
  assetMaint(@Param('id') id: string, @Body() b: Parameters<FinanceAssetService['openMaintenance']>[2], @Req() req: AuthRequest) { return this.assets.openMaintenance(req.user, id, b); }
  @Post('asset-maintenance/:mid/close') @RequirePermission('finance.assets.manage')
  assetMaintClose(@Param('mid') mid: string, @Body() b: Parameters<FinanceAssetService['closeMaintenance']>[2], @Req() req: AuthRequest) { return this.assets.closeMaintenance(req.user, mid, b); }
  @Post('assets/:id/dispose') @RequirePermission('finance.assets.manage')
  assetDispose(@Param('id') id: string, @Body() b: { reason?: string }, @Req() req: AuthRequest) { return this.assets.dispose(req.user, id, b?.reason); }
}
