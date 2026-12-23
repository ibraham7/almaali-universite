import { Body, Controller, Delete, Get, Param, Patch, Post, Put, Query, Req, UseGuards } from '@nestjs/common';
import type { Request } from 'express';
import { JwtGuard } from '../auth/guards/jwt/jwt.guard.js';
import { RolesGuard } from '../auth/guards/roles/roles.guard.js';
import { AccessControlService } from './access-control.service.js';
import { PermissionGuard, RequirePermission } from './require-permission.js';
import { MODULE_LABELS } from './permissions.defs.js';

interface AuthRequest extends Request { user: { id: string; email: string; role: string } }

// حوكمة الصلاحيات: كل مسار هنا محمي بصلاحية من السجل المركزي (مفروضة فعلياً)، ومدير النظام يملكها كلها.
@Controller('access')
@UseGuards(JwtGuard, RolesGuard, PermissionGuard)
export class AccessControlController {
  constructor(private readonly access: AccessControlService) {}

  // ملف المستخدم الحالي نفسه (قراءة فقط): متاح لأي حساب مسجّل دخوله دون صلاحية خاصة.
  @Get('me')
  async me(@Req() req: AuthRequest) { return { ...(await this.access.profile(req.user.id)), isTeacher: await this.access.isTeacher(req.user.id) }; }

  @Get('overview') @RequirePermission('access.roles.view', 'access.permissions.view')
  overview() { return this.access.overview(); }

  @Get('modules') @RequirePermission('access.roles.view', 'access.permissions.view')
  modules() { return Object.entries(MODULE_LABELS).map(([key, label]) => ({ key, label })); }

  @Get('permissions') @RequirePermission('access.permissions.view', 'access.roles.view')
  permissions(@Query() q: { module?: string; action?: string; sensitive?: string; q?: string }) { return this.access.permissions(q); }

  @Get('roles') @RequirePermission('access.roles.view')
  roles(@Query() q: { q?: string; status?: string }) { return this.access.roles(q); }

  @Post('roles') @RequirePermission('access.roles.manage')
  createRole(@Body() body: { code?: string; nameAr?: string; description?: string; permissionKeys?: string[] }, @Req() req: AuthRequest) { return this.access.createRole(body ?? {}, req.user); }

  @Get('roles/:id') @RequirePermission('access.roles.view')
  roleDetails(@Param('id') id: string) { return this.access.roleDetails(id); }

  @Patch('roles/:id') @RequirePermission('access.roles.manage')
  updateRole(@Param('id') id: string, @Body() body: { nameAr?: string; description?: string; isActive?: boolean }, @Req() req: AuthRequest) { return this.access.updateRole(id, body ?? {}, req.user); }

  @Post('roles/:id/permissions/preview') @RequirePermission('access.role_permissions.update')
  previewPermissions(@Param('id') id: string, @Body() body: { permissionKeys?: string[] }) { return this.access.previewRolePermissions(id, body?.permissionKeys); }

  @Put('roles/:id/permissions') @RequirePermission('access.role_permissions.update')
  setPermissions(@Param('id') id: string, @Body() body: { permissionKeys?: string[] }, @Req() req: AuthRequest) { return this.access.setRolePermissions(id, body?.permissionKeys, req.user); }

  @Post('assignments') @RequirePermission('access.assignments.manage')
  assign(@Body() body: Record<string, string>, @Req() req: AuthRequest) { return this.access.assign(body ?? {}, req.user); }

  @Delete('assignments/:id') @RequirePermission('access.assignments.manage')
  unassign(@Param('id') id: string, @Req() req: AuthRequest) { return this.access.unassign(id, req.user); }

  @Post('overrides') @RequirePermission('access.overrides.manage')
  addOverride(@Body() body: Record<string, string>, @Req() req: AuthRequest) { return this.access.addOverride(body ?? {}, req.user); }

  @Delete('overrides/:id') @RequirePermission('access.overrides.manage')
  removeOverride(@Param('id') id: string, @Req() req: AuthRequest) { return this.access.removeOverride(id, req.user); }

  @Get('delegations') @RequirePermission('access.delegations.manage', 'access.profile.view')
  delegations(@Query('status') status?: string) { return this.access.delegations(status); }

  @Post('delegations') @RequirePermission('access.delegations.manage')
  delegate(@Body() body: Record<string, string>, @Req() req: AuthRequest) { return this.access.delegate(body ?? {}, req.user); }

  @Delete('delegations/:id') @RequirePermission('access.delegations.manage')
  revoke(@Param('id') id: string, @Req() req: AuthRequest) { return this.access.revokeDelegation(id, req.user); }

  @Get('users') @RequirePermission('access.profile.view', 'access.assignments.manage', 'access.delegations.manage')
  users(@Query('q') q?: string) { return this.access.searchUsers(q); }

  @Get('users/:id') @RequirePermission('access.profile.view')
  profile(@Param('id') id: string) { return this.access.profile(id); }

  @Get('scopes') @RequirePermission('access.assignments.manage', 'access.overrides.manage', 'access.delegations.manage', 'access.profile.view')
  scopes() { return this.access.scopes(); }

  @Get('conflicts') @RequirePermission('access.conflicts.view')
  conflicts() { return this.access.conflicts(); }

  @Get('audit/search') @RequirePermission('access.audit.view')
  auditSearch(@Query() query: { page?: string; pageSize?: string; action?: string; q?: string; from?: string; to?: string }) { return this.access.auditSearch(query); }
  @Get('audit') @RequirePermission('access.audit.view')
  audit(@Query('take') take?: string) { return this.access.auditLog(Number(take) || 100); }
}
