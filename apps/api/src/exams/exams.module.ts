import { Module } from '@nestjs/common';
import { PrismaModule } from '../prisma/prisma.module.js';
import { AccessControlModule } from '../access-control/access-control.module.js';
import { ExamsController } from './exams.controller.js';
import { GradeSheetsService } from './grade-sheets.service.js';
import { AppealsService } from './appeals.service.js';
import { StudentAppealsController } from './student-appeals.controller.js';

@Module({ imports: [PrismaModule, AccessControlModule], controllers: [ExamsController, StudentAppealsController], providers: [GradeSheetsService, AppealsService] })
export class ExamsModule {}
