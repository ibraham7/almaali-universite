import { Body, Controller, Get, Param, Post, Req, UseGuards } from '@nestjs/common';
import type { Request } from 'express';
import { JwtGuard } from '../auth/guards/jwt/jwt.guard.js';
import { RolesGuard } from '../auth/guards/roles/roles.guard.js';
import { Roles } from '../auth/decorators/roles.decorator.js';
import { AppealsService } from './appeals.service.js';
import { EligibilityService } from './eligibility.service.js';
import { ReportsService } from './reports.service.js';

interface AuthRequest extends Request { user: { id: string } }

@Controller('student')
@UseGuards(JwtGuard, RolesGuard)
@Roles('STUDENT')
export class StudentAppealsController {
  constructor(private readonly appeals: AppealsService, private readonly eligibility: EligibilityService, private readonly reports: ReportsService) {}

  @Get('appeals') mine(@Req() req: AuthRequest) { return this.appeals.mine(req.user.id); }
  @Post('appeals') submit(@Body() body: { courseResultId?: string; reason?: string }, @Req() req: AuthRequest) { return this.appeals.submit(req.user.id, body ?? {}); }
  @Post('appeals/:id/withdraw') withdraw(@Param('id') id: string, @Req() req: AuthRequest) { return this.appeals.withdraw(req.user.id, id); }

  @Get('profile') profile(@Req() req: AuthRequest) { return this.reports.profileMine(req.user.id); }
  @Get('transcript') transcript(@Req() req: AuthRequest) { return this.reports.transcriptMine(req.user.id); }
  @Get('exam-card') card(@Req() req: AuthRequest) { return this.eligibility.myCard(req.user.id); }
}
