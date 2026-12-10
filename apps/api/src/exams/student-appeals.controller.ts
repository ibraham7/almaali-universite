import { Body, Controller, Get, Param, Post, Req, UseGuards } from '@nestjs/common';
import type { Request } from 'express';
import { JwtGuard } from '../auth/guards/jwt/jwt.guard.js';
import { RolesGuard } from '../auth/guards/roles/roles.guard.js';
import { Roles } from '../auth/decorators/roles.decorator.js';
import { AppealsService } from './appeals.service.js';

interface AuthRequest extends Request { user: { id: string } }

@Controller('student/appeals')
@UseGuards(JwtGuard, RolesGuard)
@Roles('STUDENT')
export class StudentAppealsController {
  constructor(private readonly appeals: AppealsService) {}

  @Get() mine(@Req() req: AuthRequest) { return this.appeals.mine(req.user.id); }
  @Post() submit(@Body() body: { courseResultId?: string; reason?: string }, @Req() req: AuthRequest) { return this.appeals.submit(req.user.id, body ?? {}); }
  @Post(':id/withdraw') withdraw(@Param('id') id: string, @Req() req: AuthRequest) { return this.appeals.withdraw(req.user.id, id); }
}
