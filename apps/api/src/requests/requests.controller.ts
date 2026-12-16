import { Body, Controller, Get, Param, Post, Query, Req, UseGuards } from '@nestjs/common';
import { JwtGuard } from '../auth/guards/jwt/jwt.guard.js';
import { RolesGuard } from '../auth/guards/roles/roles.guard.js';
import { RequestsService } from './requests.service.js';
import type { Actor } from '../access-control/access-control.service.js';

type AuthRequest = { user: Actor };

// الصلاحيات تُفحص داخل الخدمة (طالب صاحب الطلب أو موظف جهة معنية).
@Controller('requests')
@UseGuards(JwtGuard, RolesGuard)
export class RequestsController {
  constructor(private readonly svc: RequestsService) {}

  @Get('types') types() { return this.svc.types(); }
  @Get('options') options(@Req() req: AuthRequest) { return this.svc.options(req.user.id); }
  @Get('mine') mine(@Req() req: AuthRequest) { return this.svc.mine(req.user.id); }
  @Post() create(@Body() body: Parameters<RequestsService['create']>[1], @Req() req: AuthRequest) { return this.svc.create(req.user.id, body); }
  @Post(':id/cancel') cancel(@Param('id') id: string, @Req() req: AuthRequest) { return this.svc.cancel(req.user.id, id); }

  @Get() list(@Query() q: { status?: string; type?: string; search?: string }, @Req() req: AuthRequest) { return this.svc.list(req.user, q); }
  @Get(':id/form') form(@Param('id') id: string, @Req() req: AuthRequest) { return this.svc.form(req.user, id); }
  @Post(':id/decide') decide(@Param('id') id: string, @Body() body: Parameters<RequestsService['decide']>[2], @Req() req: AuthRequest) { return this.svc.decide(req.user, id, body); }
}
