import { Body, Controller, Get, Module, Post, Query, Req, UseGuards } from '@nestjs/common';
import { PrismaModule } from '../prisma/prisma.module.js';
import { AccessControlModule } from '../access-control/access-control.module.js';
import type { Actor } from '../access-control/access-control.service.js';
import { PermissionGuard, RequirePermission } from '../access-control/require-permission.js';
import { AcademicSettingsModule } from '../academic-settings/academic-settings.module.js';
import { JwtGuard } from '../auth/guards/jwt/jwt.guard.js';
import { RolesGuard } from '../auth/guards/roles/roles.guard.js';
import { InsightsService, type Query as Filter } from './insights.service.js';

@Controller('insights')
@UseGuards(JwtGuard, RolesGuard, PermissionGuard)
export class InsightsController {
  constructor(private readonly insights: InsightsService) {}
  @Get() @RequirePermission('oversight.kpi.view') overview(@Req() r: { user: Actor }, @Query() q: Filter) { return this.insights.overview(r.user, q); }
  @Get('warnings') @RequirePermission('oversight.kpi.view') warnings(@Req() r: { user: Actor }, @Query() q: Filter) { return this.insights.warnings(r.user, q); }
  @Post('warnings/notify') @RequirePermission('oversight.early_warning.update') notify(@Req() r: { user: Actor }, @Body() b: { studentIds?: string[]; absence?: string }) { return this.insights.notify(r.user, b ?? {}); }
}

@Module({ imports: [PrismaModule, AccessControlModule, AcademicSettingsModule], controllers: [InsightsController], providers: [InsightsService] })
export class InsightsModule {}
