import { Module } from '@nestjs/common';
import { FinanceController } from './api/finance.controller.js';
import { AccountsService } from './service/accounts.service.js';
import { BudgetsService } from './service/budgets.service.js';
import { DebtsService } from './service/debts.service.js';
import { FinanceTodayService } from './service/finance-today.service.js';
import { InsightsService } from './service/insights.service.js';
import { RecurringService } from './service/recurring.service.js';
import { TransactionsService } from './service/transactions.service.js';

@Module({
  controllers: [FinanceController],
  providers: [
    AccountsService, TransactionsService, DebtsService, RecurringService, BudgetsService, InsightsService, FinanceTodayService,
  ],
  exports: [AccountsService, TransactionsService, InsightsService],
})
export class FinanceModule {}
