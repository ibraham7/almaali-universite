import { Module } from '@nestjs/common';

import { StudentEnrollmentsService } from './student-enrollments.service.js';
import { StudentEnrollmentsController } from './student-enrollments.controller.js';

import { PrismaModule } from '../prisma/prisma.module.js';
import { AuthModule } from '../auth/auth.module.js';
import { RegistrationValidationService } from '../registration-validation/registration-validation.service.js';
import { AuditLogsModule } from '../audit-logs/audit-logs.module.js';

@Module({
  imports: [
    PrismaModule,
    AuthModule,
    AuditLogsModule,
  ],
  controllers: [
    StudentEnrollmentsController,
  ],
  providers: [
    StudentEnrollmentsService,
    RegistrationValidationService,
  ],
  exports: [
    StudentEnrollmentsService,
    RegistrationValidationService,
  ],
})
export class StudentEnrollmentsModule {}
