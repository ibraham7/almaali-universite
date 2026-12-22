import { Body, Controller, Delete, Get, Module, Param, Post, Put, Req, UseGuards } from '@nestjs/common';
import { PrismaModule } from '../prisma/prisma.module.js';
import { AccessControlModule } from '../access-control/access-control.module.js';
import type { Actor } from '../access-control/access-control.service.js';
import { PermissionGuard, RequirePermission } from '../access-control/require-permission.js';
import { JwtGuard } from '../auth/guards/jwt/jwt.guard.js';
import { SurveysService } from './surveys.service.js';

type R = { user: Actor }; type B = Record<string, unknown>;
const MANAGE = 'quality.surveys.manage'; const RESULTS = 'quality.results.view';

@Controller('surveys')
@UseGuards(JwtGuard, PermissionGuard)
export class SurveysController {
  constructor(private readonly surveys: SurveysService) {}
  @Get('mine') mine(@Req() r: R) { return this.surveys.mine(r.user); }
  @Post('mine/:id') submit(@Req() r: R, @Param('id') id: string, @Body() b: B) { return this.surveys.submit(r.user, id, b ?? {}); }
  @Get() @RequirePermission(MANAGE, RESULTS) list(@Req() r: R) { return this.surveys.list(r.user); }
  @Post() @RequirePermission(MANAGE) create(@Req() r: R, @Body() b: B) { return this.surveys.save(r.user, b ?? {}); }
  @Get(':id') @RequirePermission(MANAGE) one(@Req() r: R, @Param('id') id: string) { return this.surveys.one(r.user, id); }
  @Put(':id') @RequirePermission(MANAGE) update(@Req() r: R, @Param('id') id: string, @Body() b: B) { return this.surveys.save(r.user, b ?? {}, id); }
  @Delete(':id') @RequirePermission(MANAGE) remove(@Req() r: R, @Param('id') id: string) { return this.surveys.remove(r.user, id); }
  @Post(':id/status') @RequirePermission(MANAGE) status(@Req() r: R, @Param('id') id: string, @Body() b: B) { return this.surveys.setStatus(r.user, id, b ?? {}); }
  @Post(':id/extend') @RequirePermission(MANAGE) extend(@Req() r: R, @Param('id') id: string, @Body() b: B) { return this.surveys.extend(r.user, id, b ?? {}); }
  @Get(':id/results') @RequirePermission(RESULTS) results(@Req() r: R, @Param('id') id: string) { return this.surveys.results(r.user, id); }
}

@Module({ imports: [PrismaModule, AccessControlModule], controllers: [SurveysController], providers: [SurveysService] })
export class SurveysModule {}
