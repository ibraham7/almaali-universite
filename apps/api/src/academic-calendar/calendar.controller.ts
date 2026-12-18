import { Body, Controller, Delete, Get, Param, Patch, Post, Put, Query, Req, UseGuards } from '@nestjs/common';
import { JwtGuard } from '../auth/guards/jwt/jwt.guard.js';
import { RolesGuard } from '../auth/guards/roles/roles.guard.js';
import { PermissionGuard, RequirePermission } from '../access-control/require-permission.js';
import { CalendarService } from './calendar.service.js';
import type { StageAction } from './calendar.defs.js';

interface AuthRequest { user: { id: string; role: string } }

const STAGE_KEYS = ['calendar.stages.update', 'calendar.terms.approve', 'calendar.reopening.approve', 'calendar.archiving.approve', 'calendar.stage_requests.approve'];
const VIEW = ['calendar.terms.view', 'calendar.terms.manage', 'academic.calendar.manage', ...STAGE_KEYS];
const MANAGE = ['calendar.terms.manage', 'academic.calendar.manage'];

// التقويم الجامعي: الفصول الأكاديمية وحالاتها، المواعيد المركزية، صلاحيات الأنواع، الإشعارات، الإغلاق والأرشفة.
@Controller('calendar')
@UseGuards(JwtGuard, RolesGuard, PermissionGuard)
export class CalendarController {
  constructor(private readonly calendar: CalendarService) {}

  @Get('options') @RequirePermission(...VIEW)
  options() { return this.calendar.options(); }

  @Get('terms') @RequirePermission(...VIEW)
  list() { return this.calendar.list(); }

  @Post('terms') @RequirePermission(...MANAGE)
  create(@Req() req: AuthRequest, @Body() b: Record<string, never>) { return this.calendar.create(req.user, b); }

  @Get('terms/:id') @RequirePermission(...VIEW)
  detail(@Req() req: AuthRequest, @Param('id') id: string) { return this.calendar.detail(req.user, id); }

  @Patch('terms/:id') @RequirePermission(...MANAGE)
  update(@Req() req: AuthRequest, @Param('id') id: string, @Body() b: Record<string, never>) { return this.calendar.update(req.user, id, b); }

  @Put('terms/:id/semesters') @RequirePermission(...MANAGE)
  setSemesters(@Req() req: AuthRequest, @Param('id') id: string, @Body() b: { semesterIds?: unknown }) { return this.calendar.setSemesters(req.user, id, b.semesterIds); }

  // الانتقال للأمام (to = المرحلة التالية) أو الإرجاع (to = المرحلة السابقة مع السبب).
  @Post('terms/:id/status') @RequirePermission('calendar.stages.update')
  move(@Req() req: AuthRequest, @Param('id') id: string, @Body() b: { to?: string; reason?: string; back?: boolean }) { return this.calendar.stage(req.user, id, (b.back ? 'BACK' : b.to) as StageAction, b); }

  @Post('terms/:id/apply-registration') @RequirePermission(...MANAGE)
  applyRegistration(@Req() req: AuthRequest, @Param('id') id: string) { return this.calendar.applyRegistration(req.user, id); }

  @Get('terms/:id/closing') @RequirePermission(...VIEW)
  closing(@Param('id') id: string) { return this.calendar.closing(id); }

  @Post('terms/:id/close') @RequirePermission('calendar.terms.approve')
  close(@Req() req: AuthRequest, @Param('id') id: string, @Body() b: { note?: string }) { return this.calendar.stage(req.user, id, 'CLOSE', b); }

  @Post('terms/:id/reopen') @RequirePermission('calendar.reopening.approve')
  reopen(@Req() req: AuthRequest, @Param('id') id: string, @Body() b: { reason?: string }) { return this.calendar.stage(req.user, id, 'REOPEN', b); }

  @Post('terms/:id/archive') @RequirePermission('calendar.archiving.approve')
  archive(@Req() req: AuthRequest, @Param('id') id: string) { return this.calendar.stage(req.user, id, 'ARCHIVE', {}); }

  @Get('terms/:id/stages') @RequirePermission(...VIEW)
  stageLog(@Param('id') id: string) { return this.calendar.stageLog(id); }

  @Post('stage-requests/:id/approve') @RequirePermission('calendar.stage_requests.approve')
  approveStage(@Req() req: AuthRequest, @Param('id') id: string, @Body() b: { note?: string }) { return this.calendar.decideStage(req.user, id, 'approve', b); }

  @Post('stage-requests/:id/reject') @RequirePermission('calendar.stage_requests.approve')
  rejectStage(@Req() req: AuthRequest, @Param('id') id: string, @Body() b: { note?: string }) { return this.calendar.decideStage(req.user, id, 'reject', b); }

  @Post('stage-requests/:id/cancel') @RequirePermission(...STAGE_KEYS)
  cancelStage(@Req() req: AuthRequest, @Param('id') id: string) { return this.calendar.cancelStage(req.user, id); }

  @Get('stage-policies') @RequirePermission(...VIEW)
  stagePolicies() { return this.calendar.stagePolicyRows(); }

  @Put('stage-policies') @RequirePermission('calendar.policies.manage')
  saveStagePolicies(@Req() req: AuthRequest, @Body() b: { rows?: unknown }) { return this.calendar.saveStagePolicies(req.user, b.rows); }

  @Get('terms/:id/archive') @RequirePermission(...VIEW)
  archiveData(@Param('id') id: string) { return this.calendar.archiveData(id); }

  @Get('terms/:id/history') @RequirePermission(...VIEW)
  history(@Param('id') id: string) { return this.calendar.history(id); }

  @Get('terms/:id/notification-log') @RequirePermission(...VIEW, 'calendar.notifications.manage')
  notificationLog(@Param('id') id: string, @Query() q: Record<string, string>) { return this.calendar.notificationLog(id, q); }

  @Post('terms/:id/events') @RequirePermission('calendar.events.create')
  createEvent(@Req() req: AuthRequest, @Param('id') id: string, @Body() b: Record<string, never>) { return this.calendar.createEvent(req.user, id, b); }

  @Patch('events/:id') @RequirePermission('calendar.events.update')
  updateEvent(@Req() req: AuthRequest, @Param('id') id: string, @Body() b: Record<string, never>) { return this.calendar.updateEvent(req.user, id, b); }

  @Post('events/:id/cancel') @RequirePermission('calendar.events.delete')
  cancelEvent(@Req() req: AuthRequest, @Param('id') id: string, @Body() b: { reason?: string }) { return this.calendar.cancelEvent(req.user, id, b); }

  @Get('policies') @RequirePermission(...VIEW)
  policies() { return this.calendar.policies(); }

  @Put('policies') @RequirePermission('calendar.policies.manage')
  savePolicies(@Req() req: AuthRequest, @Body() b: { rows?: unknown }) { return this.calendar.savePolicies(req.user, b.rows); }

  @Get('rules') @RequirePermission(...VIEW, 'calendar.notifications.manage')
  rules() { return this.calendar.rules(); }

  @Post('rules') @RequirePermission('calendar.notifications.manage')
  createRule(@Req() req: AuthRequest, @Body() b: Record<string, unknown>) { return this.calendar.createRule(req.user, b); }

  @Patch('rules/:id') @RequirePermission('calendar.notifications.manage')
  updateRule(@Req() req: AuthRequest, @Param('id') id: string, @Body() b: Record<string, unknown>) { return this.calendar.updateRule(req.user, id, b); }

  @Delete('rules/:id') @RequirePermission('calendar.notifications.manage')
  deleteRule(@Req() req: AuthRequest, @Param('id') id: string) { return this.calendar.deleteRule(req.user, id); }

  @Post('rules/:id/test') @RequirePermission('calendar.notifications.manage')
  testRule(@Req() req: AuthRequest, @Param('id') id: string) { return this.calendar.testRule(req.user, id); }
}
