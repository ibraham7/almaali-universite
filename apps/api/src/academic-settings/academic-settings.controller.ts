import { Body, Controller, Get, Param, Post, Put, Query, Req, UseGuards } from '@nestjs/common';
import type { Request } from 'express';
import { JwtGuard } from '../auth/guards/jwt/jwt.guard.js';
import { RolesGuard } from '../auth/guards/roles/roles.guard.js';
import { Roles } from '../auth/decorators/roles.decorator.js';
import { AcademicSettingsService, TERMS } from './academic-settings.service.js';
import type { AcademicSettingScope, AcademicTerm } from '../generated/prisma/client.js';

interface AuthenticatedRequest extends Request { user: { id: string; email: string; role: string } }

@Controller('academic-settings')
@UseGuards(JwtGuard, RolesGuard)
export class AcademicSettingsController {
  constructor(private readonly settings: AcademicSettingsService) {}

  // الاقتراح والإحالة: مدير النظام ودور الشؤون العلمية والأكاديمية. الاعتماد: الجهة المضبوطة لكل فئة أو المحال إليها. المسجّل اطلاع فقط على المعتمد.
  @Get() @Roles('SYSTEM_ADMIN', 'REGISTRAR', 'ACADEMIC_AFFAIRS')
  view(@Query('collegeId') collegeId?: string, @Query('programId') programId?: string, @Query('date') date?: string, @Query('term') term?: string, @Query('collegeType') collegeType?: string) {
    const when = date && /^\d{4}-\d{2}-\d{2}$/.test(date) ? new Date(`${date}T00:00:00.000Z`) : undefined;
    return this.settings.view({ collegeId: collegeId || null, collegeType: collegeType === 'THEORETICAL' || collegeType === 'APPLIED' ? collegeType : undefined, programId: programId || null, date: when, term: (TERMS as readonly string[]).includes(term ?? '') && term !== 'ALL' ? (term as AcademicTerm) : null });
  }

  @Get(':key/history') @Roles('SYSTEM_ADMIN', 'REGISTRAR', 'ACADEMIC_AFFAIRS')
  history(@Param('key') key: string) { return this.settings.history(key); }

  @Post() @Roles('SYSTEM_ADMIN', 'ACADEMIC_AFFAIRS')
  propose(@Body() body: { key: string; scope: AcademicSettingScope; scopeId?: string; term?: AcademicTerm; value: unknown; effectiveFrom: string; reason: string }, @Req() req: AuthenticatedRequest) {
    const scope = (['UNIVERSITY', 'COLLEGE_TYPE', 'COLLEGE', 'PROGRAM'] as const).includes(body?.scope) ? body.scope : 'UNIVERSITY';
    return this.settings.propose({ ...body, scope }, req.user.id);
  }

  @Get('proposals') @Roles('SYSTEM_ADMIN', 'ACADEMIC_AFFAIRS')
  proposals(@Req() req: AuthenticatedRequest, @Query('status') status?: string) { return this.settings.proposals(req.user, status); }

  @Post('proposals/:id/approve') @Roles('SYSTEM_ADMIN', 'ACADEMIC_AFFAIRS')
  approve(@Param('id') id: string, @Body() body: { note?: string }, @Req() req: AuthenticatedRequest) { return this.settings.decide(id, req.user, true, body?.note); }

  @Post('proposals/:id/reject') @Roles('SYSTEM_ADMIN', 'ACADEMIC_AFFAIRS')
  reject(@Param('id') id: string, @Body() body: { note?: string }, @Req() req: AuthenticatedRequest) { return this.settings.decide(id, req.user, false, body?.note); }

  @Post('proposals/:id/refer') @Roles('SYSTEM_ADMIN', 'ACADEMIC_AFFAIRS')
  refer(@Param('id') id: string, @Body() body: { toRole?: string; toUserId?: string; note?: string }, @Req() req: AuthenticatedRequest) { return this.settings.refer(id, req.user, body ?? {}); }

  @Get('referral-targets') @Roles('SYSTEM_ADMIN', 'ACADEMIC_AFFAIRS')
  referralTargets(@Req() req: AuthenticatedRequest) { return this.settings.referralTargets(req.user); }

  @Get('approval-rules') @Roles('SYSTEM_ADMIN', 'REGISTRAR', 'ACADEMIC_AFFAIRS')
  rules() { return this.settings.rules(); }

  @Put('approval-rules/:groupId') @Roles('SYSTEM_ADMIN')
  setRule(@Param('groupId') groupId: string, @Body() body: { approverRole: string }, @Req() req: AuthenticatedRequest) { return this.settings.setRule(groupId, body?.approverRole, req.user.id); }
}
