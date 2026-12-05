import {
  Controller,
  Get,
  Param,
  Query,
  UseGuards,
} from '@nestjs/common';

import { AuditLogsService } from './audit-logs.service.js';

import { JwtGuard } from '../auth/guards/jwt/jwt.guard.js';

import { RolesGuard } from '../auth/guards/roles/roles.guard.js';

import { ReadOnlyRoles, Roles } from '../auth/decorators/roles.decorator.js';

@Controller('audit-logs')
@UseGuards(
  JwtGuard,
  RolesGuard,
)
@ReadOnlyRoles('ACADEMIC_AFFAIRS')
@Roles(
  'REGISTRAR',
  'SYSTEM_ADMIN',
)
export class AuditLogsController {
  constructor(
    private readonly auditLogsService: AuditLogsService,
  ) { }

  @Get('actions')
  actions() {
    return this.auditLogsService.actions();
  }

  @Get()
  findAll(
    @Query('page') page?: string,
    @Query('q') q?: string,
    @Query('action') action?: string,
    @Query('user') user?: string,
    @Query('from') from?: string,
    @Query('to') to?: string,
  ) {
    const parsedPage = Number(page);
    const pageNumber =
      Number.isSafeInteger(parsedPage) && parsedPage > 0
        ? parsedPage
        : 1;

    return this.auditLogsService.findAll(pageNumber, { q, action, user, from, to });
  }

  @Get(':entity/:entityId')
  findByEntity(
    @Param('entity')
    entity: string,

    @Param('entityId')
    entityId: string,
  ) {
    return this.auditLogsService.findByEntity(
      entity,
      entityId,
    );
  }
}
