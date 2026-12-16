import { Module } from '@nestjs/common';
import { PrismaModule } from '../prisma/prisma.module.js';
import { AccessControlModule } from '../access-control/access-control.module.js';
import { FinanceModule } from '../finance/finance.module.js';
import { HrRequestsController } from './hr-requests.controller.js';
import { HrRequestsService } from './hr-requests.service.js';

@Module({ imports: [PrismaModule, AccessControlModule, FinanceModule], controllers: [HrRequestsController], providers: [HrRequestsService] })
export class HrRequestsModule {}
