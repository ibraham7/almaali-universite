import { Body, Controller, Get, Param, Post, Query, Req, UseGuards } from '@nestjs/common';
import type { Request } from 'express';
import { JwtGuard } from '../auth/guards/jwt/jwt.guard.js';
import { RolesGuard } from '../auth/guards/roles/roles.guard.js';
import { Roles } from '../auth/decorators/roles.decorator.js';
import { AcademicSettingsService } from './academic-settings.service.js';
import type { AcademicSettingScope } from '../generated/prisma/client.js';

interface AuthenticatedRequest extends Request { user: { id: string; email: string; role: string } }

@Controller('academic-settings')
@UseGuards(JwtGuard, RolesGuard)
export class AcademicSettingsController {
  constructor(private readonly settings: AcademicSettingsService) {}

  // الاطلاع: مدير النظام وشؤون الطلاب. التعديل: مدير النظام فقط.
  @Get() @Roles('SYSTEM_ADMIN', 'REGISTRAR')
  view(@Query('collegeId') collegeId?: string, @Query('programId') programId?: string, @Query('date') date?: string) {
    const when = date && /^\d{4}-\d{2}-\d{2}$/.test(date) ? new Date(`${date}T00:00:00.000Z`) : undefined;
    return this.settings.view({ collegeId: collegeId || null, programId: programId || null, date: when });
  }

  @Get(':key/history') @Roles('SYSTEM_ADMIN', 'REGISTRAR')
  history(@Param('key') key: string) { return this.settings.history(key); }

  @Post() @Roles('SYSTEM_ADMIN')
  set(@Body() body: { key: string; scope: AcademicSettingScope; scopeId?: string; value: unknown; effectiveFrom: string; reason: string }, @Req() req: AuthenticatedRequest) {
    const scope = (['UNIVERSITY', 'COLLEGE', 'PROGRAM'] as const).includes(body?.scope) ? body.scope : 'UNIVERSITY';
    return this.settings.set({ ...body, scope }, req.user.id);
  }
}
