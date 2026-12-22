import { Body, Controller, Get, Param, Post, Query, Req, UseGuards } from '@nestjs/common';
import { JwtGuard } from '../auth/guards/jwt/jwt.guard.js';
import { RolesGuard } from '../auth/guards/roles/roles.guard.js';
import type { Actor } from '../access-control/access-control.service.js';
import { HrRequestsService } from './hr-requests.service.js';

type AuthRequest = { user: Actor };

// الصلاحيات تُفحص داخل الخدمة (موظف صاحب الطلب أو جهة معنية).
@Controller('hr-requests')
@UseGuards(JwtGuard, RolesGuard)
export class HrRequestsController {
  constructor(private readonly svc: HrRequestsService) {}

  @Get('types') types(@Req() req: AuthRequest) { return this.svc.types(req.user.id); }
  @Get('mine') mine(@Req() req: AuthRequest) { return this.svc.mine(req.user.id); }
  @Post() create(@Body() body: Parameters<HrRequestsService['create']>[1], @Req() req: AuthRequest) { return this.svc.create(req.user, body); }
  @Post(':id/cancel') cancel(@Param('id') id: string, @Req() req: AuthRequest) { return this.svc.cancel(req.user.id, id); }
  @Get() list(@Query() q: { status?: string; type?: string; search?: string }, @Req() req: AuthRequest) { return this.svc.list(req.user, q); }
  @Get(':id/form') form(@Param('id') id: string, @Req() req: AuthRequest) { return this.svc.form(req.user, id); }
  @Post(':id/decide') decide(@Param('id') id: string, @Body() body: Parameters<HrRequestsService['decide']>[2], @Req() req: AuthRequest) { return this.svc.decide(req.user, id, body); }
}
