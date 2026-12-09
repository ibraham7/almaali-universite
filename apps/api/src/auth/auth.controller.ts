import { Body, Controller, Headers, HttpCode, Post, Req } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import type { Request } from 'express';
import { AuthService } from './auth.service.js';
import { LoginDto } from './dto/login.dto.js';
import { CompleteStudentSignupDto, StudentSignupDto } from './dto/student-signup.dto.js';
import { BootstrapAdminDto } from './dto/bootstrap-admin.dto.js';

@Controller('auth')
export class AuthController {
  constructor(private readonly authService: AuthService) {}

  @Post('login')
  @Throttle({ default: { limit: 30, ttl: 60_000 } })
  login(@Body() body: LoginDto) {
    return this.authService.login(body.username, body.password, body.device_token, body.portal);
  }

  @Post('student-signup')
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  @HttpCode(200)
  signupStudent(@Body() body: StudentSignupDto, @Req() request: Request) {
    return this.authService.signupStudent(body, request.ip ?? 'unknown');
  }

  @Post('student-signup/complete')
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  @HttpCode(200)
  completeStudentSignup(@Body() body: CompleteStudentSignupDto, @Req() request: Request) {
    return this.authService.completeStudentSignup(body, request.ip ?? 'unknown');
  }

  @Post('bootstrap-admin')
  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  @HttpCode(201)
  bootstrapAdmin(
    @Body() body: BootstrapAdminDto,
    @Headers('x-admin-bootstrap-token') token?: string,
  ) {
    return this.authService.bootstrapAdmin(body.password, token);
  }
}
