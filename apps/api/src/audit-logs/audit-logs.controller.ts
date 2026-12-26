import {
  Controller,
  Get,
  Param,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';

import { AuditLogsService } from './audit-logs.service.js';

import { JwtGuard } from '../auth/guards/jwt/jwt.guard.js';

import { RolesGuard } from '../auth/guards/roles/roles.guard.js';

import { Roles } from '../auth/decorators/roles.decorator.js';

@Controller('audit-logs')
@UseGuards(
  JwtGuard,
  RolesGuard,
)
// سجل العمليات الكامل لمدير النظام فقط.
@Roles('SYSTEM_ADMIN')
export class AuditLogsController {
  constructor(
    private readonly auditLogsService: AuditLogsService,
  ) { }

  @Get('actions')
  actions() {
    return this.auditLogsService.actions();
  }

  @Get('export')
  export(@Req() req: { user: { id: string } }, @Query() f: Record<string, string>) {
    return this.auditLogsService.export(req.user.id, { q: f.q, action: f.action, user: f.user, from: f.from, to: f.to, module: f.module });
  }

  @Get()
  findAll(
    @Query('page') page?: string,
    @Query('q') q?: string,
    @Query('action') action?: string,
    @Query('user') user?: string,
    @Query('from') from?: string,
    @Query('to') to?: string,
    @Query('module') module?: string,
  ) {
    const parsedPage = Number(page);
    const pageNumber =
      Number.isSafeInteger(parsedPage) && parsedPage > 0
        ? parsedPage
        : 1;

    return this.auditLogsService.findAll(pageNumber, { q, action, user, from, to, module });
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
