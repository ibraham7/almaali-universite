import type { Response } from 'express';
import type { AccountType } from '../access-control/account-types.js';
import {
  Body,
  Controller,
  Get,
  HttpCode,
  Param,
  Patch,
  Post,
  Query,
  Req,
  Res,
  UseGuards,
} from '@nestjs/common';

import type { Request } from 'express';

import { UsersService } from './users.service.js';
import { UserDeletionService } from './user-deletion.service.js';
import { UserIdsDto } from './dto/user-ids.dto.js';
import { CreateStaffUserDto } from './dto/create-staff-user.dto.js';

import { JwtGuard } from '../auth/guards/jwt/jwt.guard.js';

import { RolesGuard } from '../auth/guards/roles/roles.guard.js';

import { Roles } from '../auth/decorators/roles.decorator.js';

import { AccessControlService } from '../access-control/access-control.service.js';
import { PermissionGuard, RequirePermission } from '../access-control/require-permission.js';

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
  PermissionGuard,
)
@Roles('SYSTEM_ADMIN')
export class UsersController {
  constructor(
    private readonly usersService: UsersService,
    private readonly access: AccessControlService,
    private readonly deletion: UserDeletionService,
  ) { }

  // صفحة المستخدمين مُرحَّلة لنظام الصلاحيات (مثال حي): يدخلها من يملك الصلاحية بأي دور أو تفويض، ومدير النظام دائماً.
  @Get()
  @RequirePermission('users.accounts.view')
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
  @RequirePermission('users.accounts.create')
  async createStaffUser(
    @Req() request: AuthenticatedRequest,
    @Body() body: CreateStaffUserDto,
  ) {
    await this.access.assertCanTouchUser(request.user, undefined, body.roleCode);
    return this.usersService.createStaffUser(body, request.user.id);
  }

  // حذف الحسابات غير المرتبطة بأي سجل: الفحص أولاً (ما يُحذف وما يمنع غيره)، ثم الحذف.
  @Post('deletion-check')
  @HttpCode(200)
  @RequirePermission('users.accounts.delete')
  deletionCheck(@Req() request: AuthenticatedRequest, @Body() body: UserIdsDto) {
    return this.deletion.check(body.ids, request.user);
  }

  @Post('delete')
  @HttpCode(200)
  @RequirePermission('users.accounts.delete')
  deleteUnlinked(@Req() request: AuthenticatedRequest, @Body() body: UserIdsDto) {
    return this.deletion.remove(body.ids, request.user);
  }

  @Get('roles')
  @RequirePermission('users.accounts.view')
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

  // صورة المستخدم الشخصية لمن يملك صلاحية صفحة المستخدمين.
  @Get(':id/avatar')
  @RequirePermission('users.accounts.view')
  async avatar(@Param('id') id: string, @Res() res: Response) {
    const { mime, data } = await this.usersService.avatarOf(id);
    res.set({ 'Content-Type': mime, 'Cache-Control': 'private, no-cache', 'X-Content-Type-Options': 'nosniff' }).send(data);
  }

  @Get(':id')
  @RequirePermission('users.accounts.view')
  findById(
    @Param('id')
    id: string,
  ) {
    return this.usersService.findById(
      id,
    );
  }

  @Patch(':id/status')
  @RequirePermission('users.accounts.update')
  async updateStatus(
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
    await this.access.assertCanTouchUser(request.user, id);
    return this.usersService.updateStatus(
      id,
      body.status,
      request.user.id,
    );
  }

  // اسم صاحب الحساب كما يظهر في الموقع. اسم الطالب من سجله فلا يُعدّل من هنا.
  @Patch(':id/name')
  @RequirePermission('users.accounts.update')
  async updateName(@Req() request: AuthenticatedRequest, @Param('id') id: string, @Body() body: { displayName?: unknown }) {
    await this.access.assertCanTouchUser(request.user, id);
    return this.usersService.updateName(id, body.displayName, request.user.id);
  }

  @Patch(':id/role')
  @RequirePermission('users.accounts.update')
  async updateRole(
    @Req()
    request: AuthenticatedRequest,

    @Param('id')
    id: string,

    @Body()
    body: {
      roleCode: AccountType;
    },
  ) {
    await this.access.assertCanTouchUser(request.user, id, body.roleCode);
    return this.usersService.updateRole(
      id,
      body.roleCode,
      request.user.id,
    );
  }
}
