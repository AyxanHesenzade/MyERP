import { Inject, Injectable } from '@nestjs/common';
import type { Ctx } from '../../../core/auth/context.js';
import { dayIn, monthEnd } from '../../../core/dates.js';
import { fromCents, toCents } from '../../../core/money.js';
import { AccountsService } from './accounts.service.js';
import { DebtsService } from './debts.service.js';
import { occurrences, RecurringService } from './recurring.service.js';
import { TransactionsService } from './transactions.service.js';

const sum = (values: string[]) => values.reduce((total, v) => total + toCents(v), 0n);

/** Yalnız oxuyan hesablamalar. Başqa modullar da maliyyə rəqəmini buradan alır. */
@Injectable()
export class InsightsService {
  constructor(
    @Inject(AccountsService) private readonly accounts: AccountsService,
    @Inject(TransactionsService) private readonly transactions: TransactionsService,
    @Inject(DebtsService) private readonly debts: DebtsService,
    @Inject(RecurringService) private readonly recurring: RecurringService,
  ) {}

  async canAfford(ctx: Ctx, amount: string) {
    const until = monthEnd(dayIn(ctx.timezone));
    const [accounts, plans, debts] = await Promise.all([
      this.accounts.list(ctx), this.recurring.active(ctx), this.debts.list(ctx, false),
    ]);
    const planned = plans.filter((p) => p.currency === ctx.baseCurrency).flatMap(({ plan }) =>
      occurrences(plan, until).map((dueOn) => ({ kind: plan.kind, name: plan.name, amount: plan.amount, dueOn })));
    const recurring = planned.filter((p) => p.kind === 'expense')
      .map(({ kind: _k, ...p }) => ({ ...p, type: 'recurring' as const }));
    const owed = debts.filter((d) => d.direction === 'payable' && d.currency === ctx.baseCurrency && d.dueOn && d.dueOn <= until)
      .map((d) => ({ name: d.contact, amount: d.remaining, dueOn: d.dueOn!, type: 'debt' as const }));

    const balance = sum(accounts.filter((a) => a.currency === ctx.baseCurrency).map((a) => a.balance));
    const reservedRecurring = sum(recurring.map((i) => i.amount));
    const reservedDebts = sum(owed.map((i) => i.amount));
    const available = balance - reservedRecurring - reservedDebts;
    const after = available - toCents(amount);
    return {
      canAfford: after >= 0n, balance: fromCents(balance), reservedRecurring: fromCents(reservedRecurring),
      reservedDebts: fromCents(reservedDebts), available: fromCents(available), after: fromCents(after), until,
      items: [...recurring, ...owed].sort((a, b) => a.dueOn.localeCompare(b.dueOn)),
      expectedIncome: fromCents(sum(planned.filter((p) => p.kind === 'income').map((p) => p.amount))),
    };
  }

  /** Hədəflər üçün. `sharedOnly`: ortaq hədəfdə hamı eyni rəqəmi görsün, şəxsi hesab qarışmasın. */
  async figures(ctx: Ctx) {
    const month = dayIn(ctx.timezone).slice(0, 7);
    const [accounts, mine, shared] = await Promise.all([
      this.accounts.list(ctx, true), this.transactions.summary(ctx, month), this.transactions.summary(ctx, month, { sharedOnly: true }),
    ]);
    return {
      balance: (sharedOnly: boolean) => fromCents(sum(accounts
        .filter((a) => a.currency === ctx.baseCurrency && (!sharedOnly || a.visibility === 'shared')).map((a) => a.balance))),
      monthlyIncome: (sharedOnly: boolean) =>
        (sharedOnly ? shared : mine).totals.find((t) => t.currency === ctx.baseCurrency)?.income ?? '0.00',
      account: (id: string) => accounts.find((a) => a.id === id)?.balance ?? null,
    };
  }
}
