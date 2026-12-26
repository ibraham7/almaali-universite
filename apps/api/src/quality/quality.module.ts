import { Body, Controller, Delete, Get, Module, Param, Post, Put, Query, Req, Res, UploadedFile, UseGuards, UseInterceptors } from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { Throttle } from '@nestjs/throttler';
import type { Response } from 'express';
import { PrismaModule } from '../prisma/prisma.module.js';
import { AccessControlModule } from '../access-control/access-control.module.js';
import type { Actor } from '../access-control/access-control.service.js';
import { JwtGuard } from '../auth/guards/jwt/jwt.guard.js';
import { StaffOnlyGuard } from '../letters/letters.module.js';
import type { UploadedBinary } from '../site/site-media.service.js';
import { QualityComplaintsService } from './quality-complaints.service.js';
import { QualityCoreService } from './quality-core.service.js';
import { QualityCyclesService } from './quality-cycles.service.js';
import { QualityEvidenceService } from './quality-evidence.service.js';
import { QualityImproveService } from './quality-improve.service.js';
import { QualityMetricsService } from './quality-metrics.service.js';
import { QualityOverviewService } from './quality-overview.service.js';
import { QualityRemindersService } from './quality-reminders.service.js';
import { QualitySetupService } from './quality-setup.service.js';

type R = { user: Actor }; type B = Record<string, unknown>; type Q = Record<string, string | undefined>;
const FILE = () => FileInterceptor('file', { limits: { fileSize: 8 * 1024 * 1024, files: 1 } });

// الصلاحية تُفحص داخل كل خدمة، لأن بعض الإجراءات تُباح لمسؤول الوحدة أو مديرها بلا دور في المكتب.
@Controller('quality')
@UseGuards(JwtGuard, StaffOnlyGuard)
export class QualityController {
  constructor(private readonly setup: QualitySetupService, private readonly cycles: QualityCyclesService, private readonly evidence: QualityEvidenceService, private readonly improve: QualityImproveService, private readonly complaints: QualityComplaintsService, private readonly overview: QualityOverviewService) {}

  @Get('me') me(@Req() r: R) { return this.overview.me(r.user); }
  @Get('mine') mine(@Req() r: R) { return this.overview.mine(r.user); }
  @Get('options') options(@Req() r: R) { return this.setup.options(r.user); }
  @Get('people') people(@Req() r: R, @Query('q') q?: string) { return this.setup.people(r.user, q); }
  @Get('dashboard') dashboard(@Req() r: R) { return this.overview.dashboard(r.user); }
  @Get('reports/:id') report(@Req() r: R, @Param('id') id: string, @Query('vs') vs?: string) { return this.overview.report(r.user, id, vs); }
  @Get('register') register(@Req() r: R, @Query() q: Q) { return this.overview.register(r.user, q); }

  @Post('units') addUnit(@Req() r: R, @Body() b: B) { return this.setup.saveUnit(r.user, b ?? {}); }
  @Put('units/:id') unit(@Req() r: R, @Param('id') id: string, @Body() b: B) { return this.setup.saveUnit(r.user, b ?? {}, id); }
  @Get('standards') standards(@Req() r: R) { return this.setup.standards(r.user); }
  @Post('standards') addStandard(@Req() r: R, @Body() b: B) { return this.setup.saveStandard(r.user, b ?? {}); }
  @Put('standards/:id') standard(@Req() r: R, @Param('id') id: string, @Body() b: B) { return this.setup.saveStandard(r.user, b ?? {}, id); }
  @Post('standards/:id/toggle') toggle(@Req() r: R, @Param('id') id: string, @Body() b: B) { return this.setup.toggleStandard(r.user, id, b ?? {}); }
  @Delete('standards/:id') dropStandard(@Req() r: R, @Param('id') id: string) { return this.setup.removeStandard(r.user, id); }

  @Get('plan') plan(@Req() r: R) { return this.setup.plan(r.user); }
  @Post('goals') addGoal(@Req() r: R, @Body() b: B) { return this.setup.saveGoal(r.user, b ?? {}); }
  @Put('goals/:id') goal(@Req() r: R, @Param('id') id: string, @Body() b: B) { return this.setup.saveGoal(r.user, b ?? {}, id); }
  @Delete('goals/:id') dropGoal(@Req() r: R, @Param('id') id: string) { return this.setup.removeGoal(r.user, id); }
  @Post('kpis') addKpi(@Req() r: R, @Body() b: B) { return this.setup.saveKpi(r.user, b ?? {}); }
  @Put('kpis/:id') kpi(@Req() r: R, @Param('id') id: string, @Body() b: B) { return this.setup.saveKpi(r.user, b ?? {}, id); }
  @Post('kpis/:id/readings') reading(@Req() r: R, @Param('id') id: string, @Body() b: B) { return this.setup.addReading(r.user, id, b ?? {}); }
  @Delete('kpis/:id') dropKpi(@Req() r: R, @Param('id') id: string) { return this.setup.removeKpi(r.user, id); }

  @Get('cycles') cycleList(@Req() r: R) { return this.cycles.list(r.user); }
  @Post('cycles') addCycle(@Req() r: R, @Body() b: B) { return this.cycles.save(r.user, b ?? {}); }
  @Get('cycles/:id') cycle(@Req() r: R, @Param('id') id: string) { return this.cycles.get(r.user, id); }
  @Put('cycles/:id') editCycle(@Req() r: R, @Param('id') id: string, @Body() b: B) { return this.cycles.save(r.user, b ?? {}, id); }
  @Delete('cycles/:id') dropCycle(@Req() r: R, @Param('id') id: string) { return this.cycles.remove(r.user, id); }
  @Post('cycles/:id/launch') launch(@Req() r: R, @Param('id') id: string, @Body() b: B) { return this.cycles.launch(r.user, id, Boolean(b?.check)); }
  @Post('cycles/:id/close') close(@Req() r: R, @Param('id') id: string, @Body() b: B) { return this.cycles.close(r.user, id, b ?? {}); }

  @Get('assessments/:id') assessment(@Req() r: R, @Param('id') id: string) { return this.cycles.detail(r.user, id); }
  @Put('assessments/:id/answers') answers(@Req() r: R, @Param('id') id: string, @Body() b: B) { return this.cycles.saveAnswers(r.user, id, b ?? {}); }
  @Post('assessments/:id/forward') forward(@Req() r: R, @Param('id') id: string, @Body() b: B) { return this.cycles.forward(r.user, id, Boolean(b?.check)); }
  @Post('assessments/:id/manager') manager(@Req() r: R, @Param('id') id: string, @Body() b: B) { return this.cycles.managerDecide(r.user, id, b ?? {}); }
  @Put('assessments/:id/ratings') rate(@Req() r: R, @Param('id') id: string, @Body() b: B) { return this.cycles.rate(r.user, id, b ?? {}); }
  @Post('assessments/:id/return') giveBack(@Req() r: R, @Param('id') id: string, @Body() b: B) { return this.cycles.returnToUnit(r.user, id, b ?? {}); }
  @Post('assessments/:id/reviewed') reviewed(@Req() r: R, @Param('id') id: string, @Body() b: B) { return this.cycles.finishReview(r.user, id, Boolean(b?.check)); }
  @Post('assessments/:id/unreview') unreview(@Req() r: R, @Param('id') id: string, @Body() b: B) { return this.cycles.unreview(r.user, id, b ?? {}); }
  @Post('assessments/:id/approve') approve(@Req() r: R, @Param('id') id: string) { return this.cycles.approve(r.user, id); }
  @Post('assessments/:id/extend') extend(@Req() r: R, @Param('id') id: string, @Body() b: B) { return this.cycles.extend(r.user, id, b ?? {}); }

  @Get('documents') documents(@Req() r: R, @Query() q: Q) { return this.evidence.list(r.user, q); }
  @Post('documents') @UseInterceptors(FILE()) upload(@Req() r: R, @UploadedFile() f: UploadedBinary | undefined, @Body() b: B) { return this.evidence.upload(r.user, f, b ?? {}); }
  @Get('documents/files/:vid') async download(@Req() r: R, @Param('vid') vid: string, @Res() res: Response) {
    const v = await this.evidence.download(r.user, vid); res.setHeader('Content-Type', v.mimeType); res.setHeader('Content-Disposition', `attachment; filename*=UTF-8''${encodeURIComponent(v.fileName)}`); res.setHeader('X-Content-Type-Options', 'nosniff'); res.setHeader('Cache-Control', 'no-store'); res.send(Buffer.from(v.data));
  }
  @Get('documents/:id') document(@Req() r: R, @Param('id') id: string) { return this.evidence.get(r.user, id); }
  @Post('documents/:id/versions') @UseInterceptors(FILE()) version(@Req() r: R, @Param('id') id: string, @UploadedFile() f: UploadedBinary | undefined, @Body() b: B) { return this.evidence.addVersion(r.user, id, f, b ?? {}); }
  @Post('documents/:id/decide') decide(@Req() r: R, @Param('id') id: string, @Body() b: B) { return this.evidence.decide(r.user, id, b ?? {}); }
  @Delete('documents/:id') dropDocument(@Req() r: R, @Param('id') id: string) { return this.evidence.remove(r.user, id); }

  @Get('findings') findings(@Req() r: R, @Query() q: Q) { return this.improve.list(r.user, q); }
  @Post('findings') addFinding(@Req() r: R, @Body() b: B) { return this.improve.saveFinding(r.user, b ?? {}); }
  @Put('findings/:id') finding(@Req() r: R, @Param('id') id: string, @Body() b: B) { return this.improve.saveFinding(r.user, b ?? {}, id); }
  @Post('findings/:id/close') closeFinding(@Req() r: R, @Param('id') id: string, @Body() b: B) { return this.improve.closeFinding(r.user, id, b ?? {}); }
  @Post('findings/:id/actions') addAction(@Req() r: R, @Param('id') id: string, @Body() b: B) { return this.improve.saveAction(r.user, id, b ?? {}); }
  @Put('findings/:id/actions/:aid') action(@Req() r: R, @Param('id') id: string, @Param('aid') aid: string, @Body() b: B) { return this.improve.saveAction(r.user, id, b ?? {}, aid); }
  @Post('actions/:id/progress') progress(@Req() r: R, @Param('id') id: string, @Body() b: B) { return this.improve.progress(r.user, id, b ?? {}); }
  @Post('actions/:id/verify') verify(@Req() r: R, @Param('id') id: string, @Body() b: B) { return this.improve.verify(r.user, id, b ?? {}); }
  @Delete('actions/:id') dropAction(@Req() r: R, @Param('id') id: string) { return this.improve.removeAction(r.user, id); }

  @Get('complaints') complaintList(@Req() r: R, @Query() q: Q) { return this.complaints.list(r.user, q); }
  @Get('complaints/referred') referred(@Req() r: R) { return this.complaints.referred(r.user); }
  @Get('complaints/:id') complaint(@Req() r: R, @Param('id') id: string) { return this.complaints.get(r.user, id); }
  @Post('complaints/:id/act') act(@Req() r: R, @Param('id') id: string, @Body() b: B) { return this.complaints.act(r.user, id, b ?? {}); }
  @Post('complaints/:id/unit-reply') unitReply(@Req() r: R, @Param('id') id: string, @Body() b: B) { return this.complaints.unitReply(r.user, id, b ?? {}); }
}

// بوابة الشكاوى والمقترحات لكل من له حساب، الطالب والموظف. الرمز يُرسل بجسم الطلب لا بالرابط كي لا يبقى في السجلات.
@Controller('complaints')
@UseGuards(JwtGuard)
export class ComplaintsController {
  constructor(private readonly complaints: QualityComplaintsService) {}
  @Get() mine(@Req() r: R) { return this.complaints.mine(r.user); }
  @Post() @Throttle({ default: { limit: 10, ttl: 60_000 } }) submit(@Req() r: R, @Body() b: B) { return this.complaints.submit(r.user, b ?? {}); }
  @Post('track') @Throttle({ default: { limit: 10, ttl: 60_000 } }) track(@Body() b: B) { return this.complaints.track(b ?? {}); }
  @Post('info') @Throttle({ default: { limit: 10, ttl: 60_000 } }) info(@Req() r: R, @Body() b: B) { return this.complaints.addInfo(r.user, b ?? {}); }
}

@Module({ imports: [PrismaModule, AccessControlModule], controllers: [QualityController, ComplaintsController], providers: [StaffOnlyGuard, QualityCoreService, QualityMetricsService, QualitySetupService, QualityCyclesService, QualityEvidenceService, QualityImproveService, QualityComplaintsService, QualityOverviewService, QualityRemindersService] })
export class QualityModule {}
