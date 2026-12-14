import { Body, Controller, Get, Post, UseGuards } from '@nestjs/common';
import { JwtGuard } from '../auth/guards/jwt/jwt.guard.js';
import { RolesGuard } from '../auth/guards/roles/roles.guard.js';
import { Roles } from '../auth/decorators/roles.decorator.js';
import { SchedulingService } from './scheduling.service.js';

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
}
