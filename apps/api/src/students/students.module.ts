import { Module } from '@nestjs/common';

import { PrismaModule } from '../prisma/prisma.module.js';
import { AuthModule } from '../auth/auth.module.js';

import { StudentsController } from './students.controller.js';
import { StudentsService } from './students.service.js';
import { StudentImportsController } from './student-imports.controller.js';
import { StudentImportsService } from './student-imports.service.js';
import { RegistrationActivationService } from './registration-activation.service.js';
import { RegistrationRemindersService } from './registration-reminders.service.js';
import { LevelPromotionController } from './level-promotion.controller.js';
import { LevelPromotionService } from './level-promotion.service.js';

@Module({
  imports: [
    PrismaModule,
    AuthModule,
  ],

  controllers: [
    StudentsController,
    StudentImportsController,
    LevelPromotionController,
  ],

  providers: [
    StudentsService,
    StudentImportsService,
    LevelPromotionService,
    RegistrationActivationService,
    RegistrationRemindersService,
  ],

  exports: [
    RegistrationActivationService,
    StudentsService,
  ],
})
export class StudentsModule {}
