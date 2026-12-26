import { Inject, Injectable } from '@nestjs/common';
import type { Ctx } from '../../../core/auth/context.js';
import { addDays, showDay, showNear } from '../../../core/dates.js';
import { toCents } from '../../../core/money.js';
import type { TodayItem } from '../../../core/registry/manifest.js';
import { BudgetsService } from './budgets.service.js';
import { DebtsService } from './debts.service.js';
import { RecurringService } from './recurring.service.js';

const SOON_DAYS = 3;

@Injectable()
export class FinanceTodayService {
  constructor(
    @Inject(DebtsService) private readonly debts: DebtsService,
    @Inject(RecurringService) private readonly recurring: RecurringService,
    @Inject(BudgetsService) private readonly budgets: BudgetsService,
  ) {}

  async today(ctx: Ctx, day: string): Promise<TodayItem[]> {
    const [debts, plans, budgets] = await Promise.all([this.debts.list(ctx, false), this.recurring.list(ctx), this.budgets.list(ctx)]);
    const items: TodayItem[] = [];
    for (const d of debts) {
      if (!d.dueOn || d.dueOn > addDays(day, SOON_DAYS)) continue;
      const late = d.dueOn < day;
      items.push({
        type: late ? 'debt_overdue' : 'debt_due', severity: late ? 'high' : 'normal', priority: late ? 10 : 40, on: d.dueOn,
        title: d.direction === 'payable' ? `${d.contact}: ${d.remaining} ${d.currency} borcun var` : `${d.contact}: sənə ${d.remaining} ${d.currency} borcludur`,
        detail: late ? `Vaxtı keçib: ${showDay(d.dueOn)}` : `Vaxtı: ${showNear(d.dueOn, day)}`, link: '/finance?tab=debts',
      });
    }
    for (const r of plans.filter((p) => p.isDue)) {
      items.push({
        type: 'recurring_due', severity: 'normal', priority: 30, on: r.nextRunOn, title: `${r.name}: ${r.amount} ${r.currency}`,
        detail: `${r.kind === 'income' ? 'Gəldi?' : 'Ödədin?'} ${showNear(r.nextRunOn, day)}`, link: '/finance?tab=recurring',
      });
    }
    for (const b of budgets.filter((x) => toCents(x.spent) > toCents(x.amount))) {
      items.push({
        type: 'budget_exceeded', severity: 'normal', priority: 50, on: day, title: b.category ? `${b.category} limiti aşılıb` : 'Ümumi limit aşılıb',
        detail: `${b.spent} / ${b.amount} ${b.currency}`, link: '/finance?tab=budgets',
      });
    }
    return items;
  }
}
