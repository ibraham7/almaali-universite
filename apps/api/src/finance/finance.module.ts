import { Module } from '@nestjs/common';
import { PrismaModule } from '../prisma/prisma.module.js';
import { AccessControlModule } from '../access-control/access-control.module.js';
import { HrCoreModule } from '../hr/hr-core.module.js';
import { StudentsModule } from '../students/students.module.js';
import { PaymentExceptionsController } from './payment-exceptions.controller.js';
import { PaymentExceptionsService } from './payment-exceptions.service.js';
import { FirstPaymentAlertsService } from './first-payment-alerts.service.js';
import { FinanceController } from './finance.controller.js';
import { FinanceService } from './finance.service.js';
import { FinanceAccountService } from './finance-account.service.js';
import { FinanceVoucherService } from './finance-voucher.service.js';
import { FinanceProcurementController } from './finance-procurement.controller.js';
import { FinanceSupplierService } from './finance-supplier.service.js';
import { FinanceContractService } from './finance-contract.service.js';
import { FinanceAttachmentService } from './finance-attachment.service.js';
import { FinanceBudgetGuardService } from './finance-budget-guard.service.js';
import { FinanceAssetService } from './finance-asset.service.js';
import { FinanceDashboardService } from './finance-dashboard.service.js';
import { FinanceBudgetService } from './finance-budget.service.js';
import { FinanceExpenseService } from './finance-expense.service.js';
import { FinanceCustodyService } from './finance-custody.service.js';
import { FinanceOrderService } from './finance-order.service.js';

@Module({ imports: [PrismaModule, AccessControlModule, HrCoreModule, StudentsModule], controllers: [PaymentExceptionsController, FinanceController, FinanceProcurementController], providers: [PaymentExceptionsService, FirstPaymentAlertsService, FinanceService, FinanceAccountService, FinanceVoucherService, FinanceOrderService, FinanceBudgetService, FinanceAssetService, FinanceSupplierService, FinanceContractService, FinanceAttachmentService, FinanceBudgetGuardService, FinanceExpenseService, FinanceCustodyService, FinanceDashboardService], exports: [FinanceService, FinanceVoucherService, FinanceAttachmentService] })
export class FinanceModule {}
