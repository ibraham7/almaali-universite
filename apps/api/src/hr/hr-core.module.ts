import { Module } from '@nestjs/common';
import { PrismaModule } from '../prisma/prisma.module.js';
import { AccessControlModule } from '../access-control/access-control.module.js';
import { HrAttendanceService } from './hr-attendance.service.js';
import { HrCoreService, HrGuard } from './hr-core.service.js';
import { HrPayrollService } from './hr-payroll.service.js';

// ما تحتاجه المالية لكشف الرواتب، منفصل عن وحدة الموارد البشرية حتى لا تعتمد الوحدتان إحداهما على الأخرى دائرياً.
@Module({ imports: [PrismaModule, AccessControlModule], providers: [HrCoreService, HrGuard, HrAttendanceService, HrPayrollService], exports: [HrCoreService, HrGuard, HrAttendanceService, HrPayrollService] })
export class HrCoreModule {}
