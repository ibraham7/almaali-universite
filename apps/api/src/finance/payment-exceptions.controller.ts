import { Body, Controller, Get, Param, Post, Query, Req, UseGuards } from '@nestjs/common';
import type { Actor } from '../access-control/access-control.service.js';
import { PermissionGuard, RequirePermission } from '../access-control/require-permission.js';
import { JwtGuard } from '../auth/guards/jwt/jwt.guard.js';
import { Roles } from '../auth/decorators/roles.decorator.js';
import { RolesGuard } from '../auth/guards/roles/roles.guard.js';
import { FinanceStaffGuard } from './finance-staff.guard.js';
import { FirstPaymentAlertsService } from './first-payment-alerts.service.js';
import { PaymentExceptionsService } from './payment-exceptions.service.js';

interface AuthRequest { user: Actor }

// استثناء الدفعة الأولى: المشرف الأكاديمي يطلب، والمالية توافق أو ترفض.
@Controller('payment-exceptions')
@UseGuards(JwtGuard, RolesGuard, PermissionGuard, FinanceStaffGuard)
export class PaymentExceptionsController {
  constructor(private readonly exceptions: PaymentExceptionsService, private readonly alerts: FirstPaymentAlertsService) {}

  @Get('unpaid') @Roles('ADVISOR', 'REGISTRAR', 'SYSTEM_ADMIN')
  unpaid(@Req() req: AuthRequest) { return this.alerts.mine(req.user); }

  @Get('student/:universityId') @Roles('ADVISOR', 'REGISTRAR', 'SYSTEM_ADMIN')
  student(@Param('universityId') universityId: string, @Req() req: AuthRequest) { return this.exceptions.studentState(req.user, universityId); }

  @Post() @Roles('ADVISOR', 'SYSTEM_ADMIN')
  request(@Body() body: { universityId?: string; reason?: string }, @Req() req: AuthRequest) { return this.exceptions.request(req.user, body); }

  @Get() @RequirePermission('finance.payments.view')
  list(@Query('status') status: string | undefined, @Req() req: AuthRequest) { return this.exceptions.list(req.user, status); }

  @Post(':id/decide') @RequirePermission('finance.late_payment.approve')
  decide(@Param('id') id: string, @Body() body: { approve?: boolean; note?: string }, @Req() req: AuthRequest) { return this.exceptions.decide(req.user, id, body); }
}
