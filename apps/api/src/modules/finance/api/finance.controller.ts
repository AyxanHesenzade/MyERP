import {
  Body, Controller, Delete, Get, HttpCode, Inject, Param, ParseUUIDPipe, Patch, Post, Put, Query,
} from '@nestjs/common';
import { z } from 'zod';
import { CurrentCtx, UseModule, type Ctx } from '../../../core/auth/context.js';
import { IdempotencyKey as Key } from '../../../core/idempotency.js';
import { ZodPipe } from '../../../core/zod.pipe.js';
import { amount, at, currency, day, flag, id, signed, text, visibility, type In } from '../../../core/zod.js';
import { AccountsService } from '../service/accounts.service.js';
import { BudgetsService } from '../service/budgets.service.js';
import { DebtsService } from '../service/debts.service.js';
import { InsightsService } from '../service/insights.service.js';
import { RecurringService } from '../service/recurring.service.js';
import { TransactionsService, type Meta } from '../service/transactions.service.js';

const accountCreate = z.strictObject({
  name: text(60), type: z.enum(['cash', 'card', 'bank', 'savings']), currency: currency.optional(), visibility: visibility.default('shared'),
});
const accountUpdate = z.strictObject({
  name: text(60).optional(), archived: z.boolean().optional(), isDefault: z.literal(true).optional(),
});
const balanceBody = z.strictObject({ actual: signed });
const simple = z.strictObject({
  amount, description: text(), accountId: id.optional(), categoryId: id.optional(), occurredAt: at.optional(),
});
const transfer = z.strictObject({
  fromAccountId: id, toAccountId: id, amount, toAmount: amount.optional(), description: text().optional(), occurredAt: at.optional(),
});
const txUpdate = z.strictObject({
  description: text().optional(), accountId: id.optional(), categoryId: id.nullable().optional(), occurredAt: at.optional(),
});
const voidBody = z.strictObject({ reason: text(200).optional() });
const listQuery = z.strictObject({
  from: day.optional(), to: day.optional(), accountId: id.optional(),
  kind: z.enum(['income', 'expense', 'transfer', 'debt_in', 'debt_out', 'opening', 'adjustment']).optional(),
  q: z.string().trim().max(100).optional(), includeVoided: flag, limit: z.coerce.number().int().min(1).max(200).default(50),
  cursor: z.string().transform((v, c) => {
    const [when, tx] = v.split('_');
    const parsed = z.object({ at, id }).safeParse({ at: when, id: tx });
    if (parsed.success) return parsed.data;
    c.addIssue({ code: 'custom', message: 'Səhv cursor' });
    return z.NEVER;
  }).optional(),
});
const summaryQuery = z.strictObject({ month: z.string().regex(/^20\d{2}-(0[1-9]|1[0-2])$/, 'Format: 2026-12') });
const debtCreate = z.strictObject({
  direction: z.enum(['payable', 'receivable']), contact: text(100), amount,
  origin: z.enum(['cash', 'existing', 'credit']).default('cash'),
  accountId: id.optional(), currency: currency.optional(), dueOn: day.optional(),
  visibility: visibility.default('shared'), note: text().optional(),
});
const debtPay = z.strictObject({ amount: amount.optional(), accountId: id.optional(), occurredAt: at.optional() });
const allQuery = z.strictObject({ all: flag });

const recurringBody = z.strictObject({
  name: text(100), kind: z.enum(['income', 'expense']), amount, accountId: id.optional(), categoryId: id.nullable().optional(),
  frequency: z.enum(['weekly', 'monthly', 'yearly']), interval: z.number().int().min(1).max(99).default(1),
  nextRunOn: day, endOn: day.nullable().optional(), mode: z.enum(['auto', 'confirm']).default('confirm'),
});
const recurringUpdate = recurringBody.extend({
  // `partial()` standart dəyəri saxlayır, PATCH-də isə göndərilməyən sahə dəyişməməlidir.
  interval: z.number().int().min(1).max(99), mode: z.enum(['auto', 'confirm']), isActive: z.boolean(),
}).partial();
const recurringConfirm = z.strictObject({ amount: amount.optional(), accountId: id.optional() });
const budgetPut = z.strictObject({ categoryId: id.nullable(), amount });
const affordQuery = z.strictObject({ amount });

const web = (idempotencyKey?: string): Meta => ({ channel: 'web', idempotencyKey });

@UseModule('finance')
@Controller('finance')
export class FinanceController {
  constructor(
    @Inject(AccountsService) private readonly accounts: AccountsService,
    @Inject(TransactionsService) private readonly transactions: TransactionsService,
    @Inject(DebtsService) private readonly debts: DebtsService,
    @Inject(RecurringService) private readonly recurring: RecurringService,
    @Inject(BudgetsService) private readonly budgets: BudgetsService,
    @Inject(InsightsService) private readonly insights: InsightsService,
  ) {}

  @Get('accounts') listAccounts(@CurrentCtx() ctx: Ctx, @Query(new ZodPipe(allQuery)) q: In<typeof allQuery>) { return this.accounts.list(ctx, q.all); }

  @Post('accounts') createAccount(@CurrentCtx() ctx: Ctx, @Body(new ZodPipe(accountCreate)) b: In<typeof accountCreate>) {
    return this.accounts.create(ctx, b);
  }

  @Patch('accounts/:id') @HttpCode(204)
  updateAccount(@CurrentCtx() ctx: Ctx, @Param('id', ParseUUIDPipe) aid: string, @Body(new ZodPipe(accountUpdate)) b: In<typeof accountUpdate>) {
    return this.accounts.update(ctx, aid, b);
  }

  @Post('accounts/:id/balance') @HttpCode(200)
  setBalance(@CurrentCtx() ctx: Ctx, @Param('id', ParseUUIDPipe) aid: string, @Body(new ZodPipe(balanceBody)) b: In<typeof balanceBody>) {
    return this.transactions.setBalance(ctx, aid, b.actual, web());
  }

  @Get('categories') listCategories(@CurrentCtx() ctx: Ctx) { return this.accounts.categories(ctx); }

  @Post('expenses') expense(@CurrentCtx() ctx: Ctx, @Body(new ZodPipe(simple)) b: In<typeof simple>, @Key() key?: string) {
    return this.transactions.addSimple(ctx, 'expense', b, web(key));
  }

  @Post('incomes') income(@CurrentCtx() ctx: Ctx, @Body(new ZodPipe(simple)) b: In<typeof simple>, @Key() key?: string) {
    return this.transactions.addSimple(ctx, 'income', b, web(key));
  }

  @Post('transfers') transfer(@CurrentCtx() ctx: Ctx, @Body(new ZodPipe(transfer)) b: In<typeof transfer>, @Key() key?: string) {
    return this.transactions.transfer(ctx, b, web(key));
  }

  @Get('transactions') list(@CurrentCtx() ctx: Ctx, @Query(new ZodPipe(listQuery)) q: In<typeof listQuery>) {
    return this.transactions.list(ctx, q);
  }

  @Patch('transactions/:id') @HttpCode(204)
  update(@CurrentCtx() ctx: Ctx, @Param('id', ParseUUIDPipe) tid: string, @Body(new ZodPipe(txUpdate)) b: In<typeof txUpdate>) {
    return this.transactions.update(ctx, tid, b);
  }

  @Post('transactions/:id/void') @HttpCode(204)
  void(@CurrentCtx() ctx: Ctx, @Param('id', ParseUUIDPipe) tid: string, @Body(new ZodPipe(voidBody.default({}))) b: In<typeof voidBody>) {
    return this.transactions.void(ctx, tid, b.reason);
  }

  @Get('summary') summary(@CurrentCtx() ctx: Ctx, @Query(new ZodPipe(summaryQuery)) q: In<typeof summaryQuery>) {
    return this.transactions.summary(ctx, q.month);
  }

  @Get('debts') listDebts(@CurrentCtx() ctx: Ctx, @Query(new ZodPipe(allQuery)) q: In<typeof allQuery>) {
    return this.debts.list(ctx, q.all);
  }

  @Post('debts') createDebt(@CurrentCtx() ctx: Ctx, @Body(new ZodPipe(debtCreate)) b: In<typeof debtCreate>) {
    return this.debts.create(ctx, b, web());
  }

  @Post('debts/:id/payments')
  pay(@CurrentCtx() ctx: Ctx, @Param('id', ParseUUIDPipe) did: string, @Body(new ZodPipe(debtPay.default({}))) b: In<typeof debtPay>,
    @Key() key?: string) {
    return this.debts.pay(ctx, did, b, web(key));
  }

  @Post('debts/:id/write-off') @HttpCode(204)
  writeOff(@CurrentCtx() ctx: Ctx, @Param('id', ParseUUIDPipe) did: string) { return this.debts.writeOff(ctx, did); }

  @Post('debts/:id/cancel') @HttpCode(204)
  cancel(@CurrentCtx() ctx: Ctx, @Param('id', ParseUUIDPipe) did: string) { return this.debts.cancel(ctx, did); }

  @Get('recurring') listRecurring(@CurrentCtx() ctx: Ctx) { return this.recurring.list(ctx); }

  @Post('recurring') createRecurring(@CurrentCtx() ctx: Ctx, @Body(new ZodPipe(recurringBody)) b: In<typeof recurringBody>) {
    return this.recurring.create(ctx, b);
  }

  @Patch('recurring/:id') @HttpCode(204)
  updateRecurring(@CurrentCtx() ctx: Ctx, @Param('id', ParseUUIDPipe) rid: string, @Body(new ZodPipe(recurringUpdate)) b: In<typeof recurringUpdate>) {
    return this.recurring.update(ctx, rid, b);
  }

  @Post('recurring/:id/confirm')
  confirmRecurring(@CurrentCtx() ctx: Ctx, @Param('id', ParseUUIDPipe) rid: string,
    @Body(new ZodPipe(recurringConfirm.default({}))) b: In<typeof recurringConfirm>, @Key() key?: string) {
    return this.recurring.confirm(ctx, rid, b, web(key));
  }

  @Post('recurring/:id/skip') @HttpCode(204)
  skipRecurring(@CurrentCtx() ctx: Ctx, @Param('id', ParseUUIDPipe) rid: string, @Key() key?: string) {
    return this.recurring.skip(ctx, rid, key);
  }

  @Get('budgets') listBudgets(@CurrentCtx() ctx: Ctx) { return this.budgets.list(ctx); }

  @Put('budgets') @HttpCode(200)
  putBudget(@CurrentCtx() ctx: Ctx, @Body(new ZodPipe(budgetPut)) b: In<typeof budgetPut>) { return this.budgets.put(ctx, b); }

  @Delete('budgets/:id') @HttpCode(204)
  removeBudget(@CurrentCtx() ctx: Ctx, @Param('id', ParseUUIDPipe) bid: string) { return this.budgets.remove(ctx, bid); }

  @Get('can-afford') canAfford(@CurrentCtx() ctx: Ctx, @Query(new ZodPipe(affordQuery)) q: In<typeof affordQuery>) {
    return this.insights.canAfford(ctx, q.amount);
  }
}
