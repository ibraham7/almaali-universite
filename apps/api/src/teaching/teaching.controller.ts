import { Body, Controller, Delete, Get, Param, Post, Put, Query, Req, UseGuards } from '@nestjs/common';
import { JwtGuard } from '../auth/guards/jwt/jwt.guard.js';
import { RolesGuard } from '../auth/guards/roles/roles.guard.js';
import { PermissionGuard, RequirePermission } from '../access-control/require-permission.js';
import type { Actor } from '../access-control/access-control.service.js';
import { TeachingService, type LectureInput } from './teaching.service.js';

interface AuthRequest { user: Actor }
const OWN = 'teaching.attendance.update'; const VIEW = 'teaching.attendance.view'; const MANAGE = 'teaching.attendance.manage';

@Controller('teaching')
@UseGuards(JwtGuard, RolesGuard, PermissionGuard)
export class TeachingController {
  constructor(private readonly teaching: TeachingService) {}

  // صفحات المدرّس نفسه: لا تحتاج صلاحية، وتُحصر دائماً بالأستاذ المرتبط بالحساب.
  @Get('mine') mine(@Req() r: AuthRequest) { return this.teaching.mine(r.user); }
  @Get('availability') availability(@Req() r: AuthRequest) { return this.teaching.availability(r.user); }
  @Put('availability') saveAvailability(@Req() r: AuthRequest, @Body() b: Parameters<TeachingService['saveAvailability']>[1]) { return this.teaching.saveAvailability(r.user, b); }
  // الطالب: حضوره في مقرراته.
  @Get('my-attendance') myAttendance(@Req() r: AuthRequest) { return this.teaching.myAttendance(r.user.id); }

  @Get('semesters') @RequirePermission(VIEW, MANAGE) semesters(@Req() r: AuthRequest) { return this.teaching.semesters(r.user); }
  @Get('sections') @RequirePermission(VIEW, MANAGE) sections(@Req() r: AuthRequest, @Query('semesterId') s?: string) { return this.teaching.sections(r.user, s); }
  @Get('sections/:id') @RequirePermission(OWN, VIEW, MANAGE) section(@Req() r: AuthRequest, @Param('id') id: string) { return this.teaching.section(r.user, id); }
  @Get('lectures/:id') @RequirePermission(OWN, VIEW, MANAGE) lecture(@Req() r: AuthRequest, @Param('id') id: string) { return this.teaching.lecture(r.user, id); }
  @Post('sections/:id/lectures') @RequirePermission(OWN, MANAGE) create(@Req() r: AuthRequest, @Param('id') id: string, @Body() b: LectureInput) { return this.teaching.save(r.user, id, null, b); }
  @Put('sections/:id/lectures/:lid') @RequirePermission(OWN, MANAGE) update(@Req() r: AuthRequest, @Param('id') id: string, @Param('lid') lid: string, @Body() b: LectureInput) { return this.teaching.save(r.user, id, lid, b); }
  @Delete('lectures/:id') @RequirePermission(OWN, MANAGE) remove(@Req() r: AuthRequest, @Param('id') id: string) { return this.teaching.remove(r.user, id); }
}
