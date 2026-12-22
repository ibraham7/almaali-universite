import { Module } from '@nestjs/common';
import { PrismaModule } from '../prisma/prisma.module.js';
import { AccessControlModule } from '../access-control/access-control.module.js';
import { FinanceModule } from '../finance/finance.module.js';
import { HrCoreModule } from './hr-core.module.js';
import { HrController } from './hr.controller.js';
import { HrEmployeesService } from './hr-employees.service.js';
import { HrLeavesService } from './hr-leaves.service.js';
import { HrLoadService } from './hr-load.service.js';
import { HrReportsService } from './hr-reports.service.js';
import { HrSettingsService } from './hr-settings.service.js';

@Module({ imports: [PrismaModule, AccessControlModule, FinanceModule, HrCoreModule], controllers: [HrController], providers: [HrEmployeesService, HrLeavesService, HrLoadService, HrReportsService, HrSettingsService] })
export class HrModule {}
