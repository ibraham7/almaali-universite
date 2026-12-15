import { Body, Controller, Get, Param, Post, Put, Query, Req, UseGuards } from '@nestjs/common';
import { JwtGuard } from '../auth/guards/jwt/jwt.guard.js';
import { RolesGuard } from '../auth/guards/roles/roles.guard.js';
import { PermissionGuard, RequirePermission } from '../access-control/require-permission.js';
import { FinanceService, type RecordBody } from './finance.service.js';
import type { InstallmentDef } from './finance-calc.js';

interface AuthRequest { user: { id: string; role: string } }

// الدفعات المالية: خطة الدفعات لكل فصل، تسجيل السداد، وربط تثبيت التسجيل بها.
@Controller('finance')
@UseGuards(JwtGuard, RolesGuard, PermissionGuard)
export class FinanceController {
  constructor(private readonly finance: FinanceService) {}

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
}
