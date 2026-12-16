import { Module } from '@nestjs/common';
import { PrismaModule } from '../prisma/prisma.module.js';
import { AccessControlModule } from '../access-control/access-control.module.js';
import { FinanceController } from './finance.controller.js';
import { FinanceService } from './finance.service.js';
import { FinanceAccountService } from './finance-account.service.js';
import { FinanceVoucherService } from './finance-voucher.service.js';

@Module({ imports: [PrismaModule, AccessControlModule], controllers: [FinanceController], providers: [FinanceService, FinanceAccountService, FinanceVoucherService], exports: [FinanceService, FinanceVoucherService] })
export class FinanceModule {}
