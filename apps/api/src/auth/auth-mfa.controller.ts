import { Body, Controller, Get, HttpCode, Param, Post, Req, UseGuards } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import type { Request } from 'express';
import { AuthMfaService } from './auth-mfa.service.js';
import { MfaCodeDto, MfaPasswordCodeDto, MfaTokenCodeDto, MfaTokenDto } from './dto/mfa.dto.js';
import { JwtGuard } from './guards/jwt/jwt.guard.js';
import { RolesGuard } from './guards/roles/roles.guard.js';
import { Roles } from './decorators/roles.decorator.js';

interface AuthenticatedRequest extends Request { user: { id: string; email: string; role: string } }

const LIMIT = { default: { limit: 10, ttl: 60_000 } };

@Controller('auth/mfa')
export class AuthMfaController {
  constructor(private readonly mfa: AuthMfaService) {}

  // --- أثناء الدخول ---
  @Post('verify') @HttpCode(200) @Throttle(LIMIT)
  verify(@Body() body: MfaTokenCodeDto) { return this.mfa.verifyLogin(body.mfa_token, body.code, body.remember_device); }

  @Post('setup') @HttpCode(200) @Throttle(LIMIT)
  setup(@Body() body: MfaTokenDto) { return this.mfa.startSetup(body.mfa_token); }

  @Post('enable') @HttpCode(200) @Throttle(LIMIT)
  enable(@Body() body: MfaTokenCodeDto) { return this.mfa.finishSetup(body.mfa_token, body.code, body.remember_device); }

  // --- من داخل الحساب ---
  @Get('status') @UseGuards(JwtGuard)
  status(@Req() req: AuthenticatedRequest) { return this.mfa.status(req.user.id); }

  @Post('begin') @HttpCode(200) @UseGuards(JwtGuard) @Throttle(LIMIT)
  begin(@Req() req: AuthenticatedRequest) { return this.mfa.begin(req.user.id); }

  @Post('confirm') @HttpCode(200) @UseGuards(JwtGuard) @Throttle(LIMIT)
  confirm(@Body() body: MfaCodeDto, @Req() req: AuthenticatedRequest) { return this.mfa.confirm(req.user.id, body.code); }

  @Post('disable') @HttpCode(200) @UseGuards(JwtGuard) @Throttle(LIMIT)
  disable(@Body() body: MfaPasswordCodeDto, @Req() req: AuthenticatedRequest) { return this.mfa.disable(req.user.id, body.password, body.code); }

  @Post('recovery-codes') @HttpCode(200) @UseGuards(JwtGuard) @Throttle(LIMIT)
  recoveryCodes(@Body() body: MfaPasswordCodeDto, @Req() req: AuthenticatedRequest) { return this.mfa.regenerateRecoveryCodes(req.user.id, body.password, body.code); }

  // --- مدير النظام ---
  @Post('reset/:userId') @HttpCode(200) @UseGuards(JwtGuard, RolesGuard) @Roles('SYSTEM_ADMIN')
  reset(@Param('userId') userId: string, @Req() req: AuthenticatedRequest) { return this.mfa.adminReset(userId, req.user.id); }
}
