import {
  Body,
  Controller,
  Get,
  Param,
  Patch,
  Post,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';

import type { Request } from 'express';

import { UsersService } from './users.service.js';
import { CreateStaffUserDto } from './dto/create-staff-user.dto.js';

import { JwtGuard } from '../auth/guards/jwt/jwt.guard.js';

import { RolesGuard } from '../auth/guards/roles/roles.guard.js';

import { Roles } from '../auth/decorators/roles.decorator.js';

interface AuthenticatedUser {
  id: string;
  email: string;
  role: string;
}

interface AuthenticatedRequest
  extends Request {
  user: AuthenticatedUser;
}

@Controller('users')
@UseGuards(
  JwtGuard,
  RolesGuard,
)
@Roles('SYSTEM_ADMIN')
export class UsersController {
  constructor(
    private readonly usersService: UsersService,
  ) { }

  @Get()
  findAll(
    @Query('search')
    search?: string,

    @Query('status')
    status?: string,

    @Query('role')
    role?: string,
  ) {
    return this.usersService.findAll({
      search,
      status,
      role,
    });
  }

  @Post()
  createStaffUser(
    @Req() request: AuthenticatedRequest,
    @Body() body: CreateStaffUserDto,
  ) {
    return this.usersService.createStaffUser(body, request.user.id);
  }

  @Get('roles')
  findRoles() {
    return this.usersService.findRoles();
  }

  @Get('signup-attempts')
  findSignupAttempts() {
    return this.usersService.findSignupAttempts();
  }

  @Post(':id/reset-signup')
  resetStudentSignup(@Req() request: AuthenticatedRequest, @Param('id') id: string) {
    return this.usersService.resetStudentSignup(id, request.user.id);
  }

  @Get(':id')
  findById(
    @Param('id')
    id: string,
  ) {
    return this.usersService.findById(
      id,
    );
  }

  @Patch(':id/status')
  updateStatus(
    @Req()
    request: AuthenticatedRequest,

    @Param('id')
    id: string,

    @Body()
    body: {
      status:
      | 'PENDING_VERIFICATION'
      | 'ACTIVE'
      | 'SUSPENDED'
      | 'LOCKED'
      | 'DISABLED';
    },
  ) {
    return this.usersService.updateStatus(
      id,
      body.status,
      request.user.id,
    );
  }

  @Patch(':id/role')
  updateRole(
    @Req()
    request: AuthenticatedRequest,

    @Param('id')
    id: string,

    @Body()
    body: {
      roleCode:
      | 'STUDENT'
      | 'ADVISOR'
      | 'REGISTRAR'
      | 'SYSTEM_ADMIN'
      | 'SITE_EDITOR'
      | 'AFFAIRS_STAFF'
      | 'ACADEMIC_AFFAIRS';
    },
  ) {
    return this.usersService.updateRole(
      id,
      body.roleCode,
      request.user.id,
    );
  }
}
