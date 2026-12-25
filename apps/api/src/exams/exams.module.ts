import { Module } from '@nestjs/common';
import { PrismaModule } from '../prisma/prisma.module.js';
import { AccessControlModule } from '../access-control/access-control.module.js';
import { ExamsController } from './exams.controller.js';
import { GradeSheetsService } from './grade-sheets.service.js';
import { AcademicSettingsModule } from '../academic-settings/academic-settings.module.js';
import { EligibilityService } from './eligibility.service.js';
import { ScheduleService } from './schedule.service.js';
import { TeachingDirectoryService } from './teaching-directory.js';
import { ExamFollowupController } from './exam-followup.controller.js';
import { ExamLettersService } from './exam-letters.service.js';
import { ExamTrackingService } from './exam-tracking.service.js';
import { ReportsService } from './reports.service.js';
import { ExamDayService } from './exam-day.service.js';
import { AppealsService } from './appeals.service.js';
import { StudentAppealsController } from './student-appeals.controller.js';

@Module({ imports: [PrismaModule, AccessControlModule, AcademicSettingsModule], controllers: [ExamsController, StudentAppealsController, ExamFollowupController], providers: [GradeSheetsService, AppealsService, EligibilityService, ScheduleService, ExamDayService, ReportsService, TeachingDirectoryService, ExamTrackingService, ExamLettersService] })
export class ExamsModule {}
