import { Controller, Get, Module, Query, Req, UseGuards, type MiddlewareConsumer, type NestModule } from '@nestjs/common';
import { PrismaModule } from '../prisma/prisma.module.js';
import type { Actor } from '../access-control/access-control.service.js';
import { JwtGuard } from '../auth/guards/jwt/jwt.guard.js';
import { RolesGuard } from '../auth/guards/roles/roles.guard.js';
import { Roles } from '../auth/decorators/roles.decorator.js';
import { CentralService, type Range } from './central.service.js';
import { SystemVitalsService } from './system-vitals.service.js';

@Controller('central')
@UseGuards(JwtGuard, RolesGuard)
@Roles('SYSTEM_ADMIN')
export class CentralController {
  constructor(private readonly central: CentralService) {}
  @Get() overview(@Req() r: { user: Actor }) { return this.central.overview(r.user); }
  @Get('usage') usage(@Req() r: { user: Actor }, @Query('range') range?: string) { return this.central.usage(r.user, (['year', 'term'].includes(range ?? '') ? range : 'months') as Range); }
  @Get('quality') quality(@Req() r: { user: Actor }) { return this.central.quality(r.user); }
}

@Module({ imports: [PrismaModule], controllers: [CentralController], providers: [CentralService, SystemVitalsService] })
export class CentralModule implements NestModule {
  constructor(private readonly vitals: SystemVitalsService) {}
  configure(consumer: MiddlewareConsumer) { consumer.apply(this.vitals.track).forRoutes('{*path}'); }
}
