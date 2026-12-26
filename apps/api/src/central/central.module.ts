import { Body, Controller, Get, Header, Module, Param, Post, Query, Req, StreamableFile, UseGuards, type MiddlewareConsumer, type NestModule } from '@nestjs/common';
import { PrismaModule } from '../prisma/prisma.module.js';
import { AccessControlModule } from '../access-control/access-control.module.js';
import type { Actor } from '../access-control/access-control.service.js';
import { JwtGuard } from '../auth/guards/jwt/jwt.guard.js';
import { CentralGate } from './central-gate.js';
import { CentralModulesService, type Q } from './central-modules.service.js';
import { CentralOpsService } from './central-ops.service.js';
import { CentralQualityService } from './central-quality.service.js';
import { CentralService, type Range } from './central.service.js';
import { SystemVitalsService } from './system-vitals.service.js';

type Req_ = { user: Actor };
const XLSX_TYPE = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
const file = async (b: Promise<Buffer>) => new StreamableFile(new Uint8Array(await b), { type: XLSX_TYPE });

// كل المسارات قراءة، عدا طلب نسخة احتياطية. الصلاحية تُفحص داخل كل خدمة عبر CentralGate.
@Controller('central')
@UseGuards(JwtGuard)
export class CentralController {
  constructor(private readonly central: CentralService, private readonly modules: CentralModulesService, private readonly quality: CentralQualityService, private readonly ops: CentralOpsService) {}
  @Get() overview(@Req() r: Req_) { return this.central.overview(r.user); }
  @Get('usage') usage(@Req() r: Req_, @Query('range') range?: string) { return this.central.usage(r.user, (['year', 'term'].includes(range ?? '') ? range : 'months') as Range); }

  @Get('terms') terms(@Req() r: Req_) { return this.modules.terms(r.user); }
  @Get('reports/modules') report(@Req() r: Req_, @Query() q: Q) { return this.modules.report(r.user, q); }
  @Get('reports/modules/export') @Header('Cache-Control', 'no-store') reportFile(@Req() r: Req_, @Query() q: Q) { return file(this.modules.exportReport(r.user, q)); }
  @Get('reports/history') history(@Req() r: Req_, @Query() q: Q) { return this.modules.history(r.user, q); }
  @Get('reports/history/export') @Header('Cache-Control', 'no-store') historyFile(@Req() r: Req_, @Query() q: Q) { return file(this.modules.exportHistory(r.user, q)); }

  @Get('modules/:key') detail(@Req() r: Req_, @Param('key') key: string, @Query() q: Q) { return this.modules.detail(r.user, key, q); }
  @Get('modules/:key/records') records(@Req() r: Req_, @Param('key') key: string, @Query() q: Q) { return this.modules.records(r.user, key, q); }
  @Get('modules/:key/log') log(@Req() r: Req_, @Param('key') key: string, @Query() q: Q) { return this.modules.log(r.user, key, q); }
  @Get('modules/:key/export') @Header('Cache-Control', 'no-store') recordsFile(@Req() r: Req_, @Param('key') key: string, @Query() q: Q) { return file(this.modules.exportRecords(r.user, key, q)); }

  @Get('quality') qualitySummary(@Req() r: Req_) { return this.quality.summary(r.user); }
  @Get('quality/history') qualityHistory(@Req() r: Req_, @Query() q: Q) { return this.quality.history(r.user, q); }
  @Get('quality/:key') qualityList(@Req() r: Req_, @Param('key') key: string, @Query() q: Q) { return this.quality.list(r.user, key, q); }
  @Get('quality/:key/export') @Header('Cache-Control', 'no-store') qualityFile(@Req() r: Req_, @Param('key') key: string) { return file(this.quality.export(r.user, key)); }

  @Get('system') system(@Req() r: Req_, @Query() q: Q) { return this.ops.system(r.user, q); }
  @Get('backup') backups(@Req() r: Req_) { return this.ops.backups(r.user); }
  @Post('backup') backup(@Req() r: Req_, @Body() b: { kind?: unknown }) { return this.ops.requestBackup(r.user, b?.kind); }
}

@Module({ imports: [PrismaModule, AccessControlModule], controllers: [CentralController], providers: [CentralGate, CentralService, CentralModulesService, CentralQualityService, CentralOpsService, SystemVitalsService] })
export class CentralModule implements NestModule {
  constructor(private readonly vitals: SystemVitalsService) {}
  configure(consumer: MiddlewareConsumer) { consumer.apply(this.vitals.track).forRoutes('{*path}'); }
}
