import { tr } from '../i18n/index.js';
import { Body, Controller, Delete, ForbiddenException, Get, Param, Post, Put, Query, Req, Res, UploadedFile, UseGuards, UseInterceptors } from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import type { Response } from 'express';
import { JwtGuard } from '../auth/guards/jwt/jwt.guard.js';
import { RolesGuard } from '../auth/guards/roles/roles.guard.js';
import { PermissionGuard, RequirePermission } from '../access-control/require-permission.js';
import { AccessControlService } from '../access-control/access-control.service.js';
import type { UploadedBinary } from '../site/site-media.service.js';
import { FinanceSupplierService, type SupplierBody } from './finance-supplier.service.js';
import { FinanceContractService, type ContractBody } from './finance-contract.service.js';
import { FinanceAttachmentService } from './finance-attachment.service.js';
import { FinanceCustodyService } from './finance-custody.service.js';
import { FinanceExpenseService, type ExpenseBody } from './finance-expense.service.js';
import { FinanceStaffGuard } from './finance-staff.guard.js';

interface AuthRequest { user: { id: string; role: string } }
const UPLOAD = { limits: { fileSize: 8 * 1024 * 1024 + 1, files: 1 } };

// الموردون وأوامر الشراء والفواتير والعقود والمرفقات.
@Controller('finance')
@UseGuards(JwtGuard, RolesGuard, FinanceStaffGuard, PermissionGuard)
export class FinanceProcurementController {
  constructor(private readonly suppliers: FinanceSupplierService, private readonly contracts: FinanceContractService, private readonly files: FinanceAttachmentService, private readonly expenses: FinanceExpenseService, private readonly custody: FinanceCustodyService, private readonly access: AccessControlService) {}

  /* ---------- الموردون ---------- */
  @Get('suppliers/categories') @RequirePermission('finance.suppliers.view')
  supplierCats() { return this.suppliers.categories(); }
  @Get('suppliers') @RequirePermission('finance.suppliers.view')
  supplierList(@Query() q: { search?: string; category?: string; active?: string }) { return this.suppliers.list(q); }
  @Post('suppliers') @RequirePermission('finance.suppliers.manage')
  supplierCreate(@Body() b: SupplierBody) { return this.suppliers.create(b); }
  @Get('suppliers/criteria') @RequirePermission('finance.suppliers.view')
  criteria() { return this.suppliers.criteria(); }
  @Post('suppliers/criteria') @RequirePermission('finance.suppliers.manage')
  saveCriterion(@Body() b: { id?: string; name?: string; isActive?: boolean }) { return this.suppliers.saveCriterion(b); }
  @Get('suppliers/:id') @RequirePermission('finance.suppliers.view')
  supplierLedger(@Param('id') id: string) { return this.suppliers.ledger(id); }
  @Put('suppliers/:id') @RequirePermission('finance.suppliers.manage')
  supplierUpdate(@Param('id') id: string, @Body() b: SupplierBody) { return this.suppliers.update(id, b); }
  @Post('suppliers/:id/orders') @RequirePermission('finance.suppliers.manage')
  orderCreate(@Param('id') id: string, @Body() b: Parameters<FinanceSupplierService['createOrder']>[2], @Req() req: AuthRequest) { return this.suppliers.createOrder(req.user, id, b); }
  @Post('purchase-orders/:id/status') @RequirePermission('finance.suppliers.manage')
  orderStatus(@Param('id') id: string, @Body() b: { status?: string }) { return this.suppliers.setOrderStatus(id, b?.status); }
  @Post('suppliers/:id/invoices') @RequirePermission('finance.suppliers.manage')
  invoiceCreate(@Param('id') id: string, @Body() b: Parameters<FinanceSupplierService['createInvoice']>[2], @Req() req: AuthRequest) { return this.suppliers.createInvoice(req.user, id, b); }
  @Post('suppliers/:id/ratings') @RequirePermission('finance.suppliers.manage')
  rate(@Param('id') id: string, @Body() b: { scores?: Record<string, number>; note?: string }, @Req() req: AuthRequest) { return this.suppliers.rate(req.user, id, b); }

  /* ---------- العقود ---------- */
  @Get('contracts/types') @RequirePermission('finance.contracts.view')
  contractTypes() { return this.contracts.types(); }
  @Get('contracts/alerts') @RequirePermission('finance.contracts.view')
  contractAlerts() { return this.contracts.alerts(); }
  @Get('contracts') @RequirePermission('finance.contracts.view')
  contractList(@Query() q: { state?: string; type?: string; search?: string }) { return this.contracts.list(q); }
  @Post('contracts') @RequirePermission('finance.contracts.manage')
  contractCreate(@Body() b: ContractBody, @Req() req: AuthRequest) { return this.contracts.create(req.user, b); }
  @Get('contracts/:id') @RequirePermission('finance.contracts.view')
  contractGet(@Param('id') id: string) { return this.contracts.get(id); }
  @Put('contracts/:id') @RequirePermission('finance.contracts.manage')
  contractUpdate(@Param('id') id: string, @Body() b: ContractBody) { return this.contracts.update(id, b); }
  @Post('contracts/:id/approve') @RequirePermission('finance.contracts.approve')
  contractApprove(@Param('id') id: string, @Req() req: AuthRequest) { return this.contracts.approve(req.user, id); }
  @Post('contracts/:id/renew') @RequirePermission('finance.contracts.approve')
  contractRenew(@Param('id') id: string, @Body() b: Parameters<FinanceContractService['renew']>[2], @Req() req: AuthRequest) { return this.contracts.renew(req.user, id, b); }
  @Post('contracts/:id/amend') @RequirePermission('finance.contracts.approve')
  contractAmend(@Param('id') id: string, @Body() b: Parameters<FinanceContractService['amend']>[2], @Req() req: AuthRequest) { return this.contracts.amend(req.user, id, b); }
  @Post('contracts/:id/terminate') @RequirePermission('finance.contracts.approve')
  contractTerminate(@Param('id') id: string, @Body() b: { reason?: string }, @Req() req: AuthRequest) { return this.contracts.terminate(req.user, id, b?.reason); }
  @Post('contracts/:id/obligations') @RequirePermission('finance.contracts.manage')
  obligationAdd(@Param('id') id: string, @Body() b: Parameters<FinanceContractService['addObligation']>[1]) { return this.contracts.addObligation(id, b); }
  @Delete('contract-obligations/:id') @RequirePermission('finance.contracts.manage')
  obligationDelete(@Param('id') id: string) { return this.contracts.deleteObligation(id); }
  @Post('contract-obligations/:id/pay') @RequirePermission('finance.vouchers.create')
  obligationPay(@Param('id') id: string, @Body() b: { cashboxId?: string; method?: string }, @Req() req: AuthRequest) { return this.contracts.payObligation(req.user, id, b ?? {}); }

  /* ---------- المرفقات ---------- */
  @Get('contracts/:id/files') @RequirePermission('finance.contracts.view')
  contractFiles(@Param('id') id: string) { return this.files.list('CONTRACT', id); }
  @Post('contracts/:id/files') @RequirePermission('finance.contracts.manage') @UseInterceptors(FileInterceptor('file', UPLOAD))
  contractUpload(@Param('id') id: string, @UploadedFile() f: UploadedBinary | undefined, @Req() req: AuthRequest) { return this.files.upload(req.user, 'CONTRACT', id, f); }
  @Get('suppliers/:id/files') @RequirePermission('finance.suppliers.view')
  supplierFiles(@Param('id') id: string) { return this.files.list('SUPPLIER', id); }
  @Post('suppliers/:id/files') @RequirePermission('finance.suppliers.manage') @UseInterceptors(FileInterceptor('file', UPLOAD))
  supplierUpload(@Param('id') id: string, @UploadedFile() f: UploadedBinary | undefined, @Req() req: AuthRequest) { return this.files.upload(req.user, 'SUPPLIER', id, f); }

  /* ---------- المصروفات ---------- */
  @Get('expenses/options') @RequirePermission('finance.expenses.view')
  expOptions() { return this.expenses.options(); }
  @Get('expenses/report') @RequirePermission('finance.expenses.view')
  expReport(@Query() q: { from?: string; to?: string; type?: string; unitId?: string }) { return this.expenses.report(q); }
  @Get('expenses') @RequirePermission('finance.expenses.view')
  expList(@Query() q: { status?: string; type?: string; unitId?: string; from?: string; to?: string; search?: string; overdue?: string; page?: string }) { return this.expenses.list(q); }
  @Post('expenses') @RequirePermission('finance.expenses.create')
  expCreate(@Body() b: ExpenseBody, @Req() req: AuthRequest) { return this.expenses.create(req.user, b); }
  @Get('expenses/:id') @RequirePermission('finance.expenses.view')
  expGet(@Param('id') id: string) { return this.expenses.get(id); }
  @Post('expenses/:id/approve') @RequirePermission('finance.expenses.approve')
  expApprove(@Param('id') id: string, @Req() req: AuthRequest) { return this.expenses.approve(req.user, id); }
  @Post('expenses/:id/reject') @RequirePermission('finance.expenses.approve')
  expReject(@Param('id') id: string, @Body() b: { note?: string }, @Req() req: AuthRequest) { return this.expenses.reject(req.user, id, b.note); }
  @Post('expenses/:id/cancel') @RequirePermission('finance.expenses.create', 'finance.expenses.approve')
  expCancel(@Param('id') id: string, @Body() b: { note?: string }, @Req() req: AuthRequest) { return this.expenses.cancel(req.user, id, b.note); }
  @Post('expenses/:id/pay') @RequirePermission('finance.expenses.manage')
  expPay(@Param('id') id: string, @Body() b: { amount?: number; cashboxId?: string; method?: string; overBudget?: boolean }, @Req() req: AuthRequest) { return this.expenses.pay(req.user, id, b); }
  @Get('expenses/:id/files') @RequirePermission('finance.expenses.view')
  expFiles(@Param('id') id: string) { return this.files.list('EXPENSE', id); }
  @Post('expenses/:id/files') @RequirePermission('finance.expenses.create') @UseInterceptors(FileInterceptor('file', UPLOAD))
  expUpload(@Param('id') id: string, @UploadedFile() f: UploadedBinary | undefined, @Req() req: AuthRequest) { return this.files.upload(req.user, 'EXPENSE', id, f); }

  /* ---------- العهد ---------- */
  @Get('custody/options') @RequirePermission('finance.custody.view')
  custOptions() { return this.custody.options(); }
  @Get('custody') @RequirePermission('finance.custody.view')
  custList(@Query() q: { status?: string; kind?: string; partyId?: string; overdue?: string; search?: string }) { return this.custody.list(q); }
  @Post('custody') @RequirePermission('finance.custody.manage')
  custIssue(@Body() b: Parameters<FinanceCustodyService['issue']>[1], @Req() req: AuthRequest) { return this.custody.issue(req.user, b); }
  @Get('custody/:id') @RequirePermission('finance.custody.view')
  custGet(@Param('id') id: string) { return this.custody.get(id); }
  @Post('custody/:id/settle') @RequirePermission('finance.custody.manage')
  custSettle(@Param('id') id: string, @Body() b: { spent?: number; returned?: number; note?: string }, @Req() req: AuthRequest) { return this.custody.settle(req.user, id, b); }
  @Post('custody/:id/cancel') @RequirePermission('finance.custody.manage')
  custCancel(@Param('id') id: string, @Body() b: { note?: string }, @Req() req: AuthRequest) { return this.custody.cancel(req.user, id, b.note); }
  @Get('custody/:id/files') @RequirePermission('finance.custody.view')
  custFiles(@Param('id') id: string) { return this.files.list('CUSTODY', id); }
  @Post('custody/:id/files') @RequirePermission('finance.custody.manage') @UseInterceptors(FileInterceptor('file', UPLOAD))
  custUpload(@Param('id') id: string, @UploadedFile() f: UploadedBinary | undefined, @Req() req: AuthRequest) { return this.files.upload(req.user, 'CUSTODY', id, f); }

  // التنزيل والحذف: الصلاحية حسب نوع مالك المرفق.
  @Get('files/:fid')
  async download(@Param('fid') fid: string, @Req() req: AuthRequest, @Res() res: Response) {
    const a = await this.files.get(fid);
    if (a.ownerType.startsWith('HR_')) throw new ForbiddenException(tr('finance:thisAttachmentBelongsToHumanResources'));
    if (!(await this.access.has(req.user, [a.ownerType === 'CONTRACT' ? 'finance.contracts.view' : a.ownerType === 'EXPENSE' ? 'finance.expenses.view' : a.ownerType === 'CUSTODY' ? 'finance.custody.view' : 'finance.suppliers.view']))) throw new ForbiddenException(tr('common:youDoNotHaveThePermissionRequired'));
    res.setHeader('Content-Type', a.mimeType);
    res.setHeader('Content-Disposition', `attachment; filename*=UTF-8''${encodeURIComponent(a.fileName)}`);
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.send(Buffer.from(a.data));
  }
  @Delete('files/:fid')
  async removeFile(@Param('fid') fid: string, @Req() req: AuthRequest) {
    const a = await this.files.get(fid);
    if (a.ownerType.startsWith('HR_')) throw new ForbiddenException(tr('finance:thisAttachmentBelongsToHumanResources'));
    if (!(await this.access.has(req.user, [a.ownerType === 'CONTRACT' ? 'finance.contracts.manage' : a.ownerType === 'EXPENSE' ? 'finance.expenses.create' : a.ownerType === 'CUSTODY' ? 'finance.custody.manage' : 'finance.suppliers.manage']))) throw new ForbiddenException(tr('common:youDoNotHaveThePermissionRequired'));
    return this.files.remove(fid);
  }
}
