import { Body, Controller, Delete, Get, Param, Patch, Post, Put, Query, Req, UseGuards } from '@nestjs/common';
import { JwtGuard } from '../auth/guards/jwt/jwt.guard.js';
import { RolesGuard } from '../auth/guards/roles/roles.guard.js';
import { Roles } from '../auth/decorators/roles.decorator.js';
import { SchedulingService } from './scheduling.service.js';

interface AuthRequest { user: { id: string } }

// محرك الجدولة الذكي (للمحاضرات والامتحانات): توليد، سيناريوهات، تحليل جودة، إعادة جدولة المتأثر فقط.
@Controller('scheduling')
@UseGuards(JwtGuard, RolesGuard)
@Roles('SYSTEM_ADMIN', 'REGISTRAR', 'ACADEMIC_AFFAIRS')
export class SchedulingController {
  constructor(private readonly scheduling: SchedulingService) {}

  @Get('lectures/from-active') fromActive() { return this.scheduling.lecturesFromActiveBatch(); }
  @Post('solve') solve(@Body() body: Parameters<SchedulingService['solve']>[0]) { return this.scheduling.solve(body); }
  @Post('scenarios') scenarios(@Body() body: Parameters<SchedulingService['scenarios']>[0]) { return this.scheduling.scenarios(body); }
  @Post('analyze') analyze(@Body() body: Parameters<SchedulingService['analyze']>[0]) { return this.scheduling.analyze(body); }
  @Post('reschedule') reschedule(@Body() body: Parameters<SchedulingService['reschedule']>[0]) { return this.scheduling.reschedule(body); }

  @Get('config') config() { return this.scheduling.getConfig(); }
  @Put('config') saveConfig(@Body() body: Parameters<SchedulingService['saveConfig']>[1], @Req() req: AuthRequest) { return this.scheduling.saveConfig(req.user.id, body); }
  @Get('availability') availability() { return this.scheduling.listAvailability(); }
  @Get('availability/teachers') availabilityTeachers() { return this.scheduling.teachersInActive(); }
  @Put('availability') saveAvailability(@Body() body: Parameters<SchedulingService['saveAvailability']>[1], @Req() req: AuthRequest) { return this.scheduling.saveAvailability(req.user.id, body); }
  @Delete('availability/:id') removeAvailability(@Param('id') id: string) { return this.scheduling.removeAvailability(id); }

  @Get('rooms') rooms() { return this.scheduling.rooms(); }
  @Post('rooms') createRoom(@Body() body: Parameters<SchedulingService['saveRoom']>[1]) { return this.scheduling.saveRoom(null, body); }
  @Put('rooms/:id') saveRoom(@Param('id') id: string, @Body() body: Parameters<SchedulingService['saveRoom']>[1]) { return this.scheduling.saveRoom(id, body); }

  @Get('scenarios') list(@Query('kind') kind?: string) { return this.scheduling.listScenarios(kind); }
  @Get('scenarios/:id') one(@Param('id') id: string) { return this.scheduling.getScenario(id); }
  @Post('scenarios/save') save(@Body() body: Parameters<SchedulingService['saveScenario']>[1], @Req() req: AuthRequest) { return this.scheduling.saveScenario(req.user.id, body); }
  @Patch('scenarios/:id') update(@Param('id') id: string, @Body() body: Parameters<SchedulingService['updatePlacements']>[1]) { return this.scheduling.updatePlacements(id, body); }
  @Delete('scenarios/:id') remove(@Param('id') id: string) { return this.scheduling.removeScenario(id); }
  @Post('scenarios/:id/publish-lectures') publishLectures(@Param('id') id: string, @Body() body: { force?: boolean }, @Req() req: AuthRequest) { return this.scheduling.publishLectures(id, req.user.id, body?.force === true); }
  @Post('scenarios/:id/apply-exams') applyExams(@Param('id') id: string, @Body() body: { force?: boolean }, @Req() req: AuthRequest) { return this.scheduling.applyExams(id, req.user.id, body?.force === true); }

  @Post('lectures/university-coverage') coverage(@Body() body: Parameters<SchedulingService['universityCoverage']>[0]) { return this.scheduling.universityCoverage(body); }
  @Get('semesters') semesters() { return this.scheduling.semesters(); }
  @Post('exams/problem') examsProblem(@Body() body: Parameters<SchedulingService['examsProblem']>[0]) { return this.scheduling.examsProblem(body); }
  @Post('exams/notify-change') notifyChange(@Body() body: Parameters<SchedulingService['notifyExamChange']>[0]) { return this.scheduling.notifyExamChange(body); }
}
