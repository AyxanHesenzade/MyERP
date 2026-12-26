import type { ModuleManifest } from '../../core/registry/manifest.js';
import { FinanceModule } from './finance.module.js';
import { FinanceTodayService } from './service/finance-today.service.js';
import { RecurringService } from './service/recurring.service.js';

export const finance: ModuleManifest = {
  key: 'finance', name: 'Maliyyə', version: '1.1.0', nest: FinanceModule,
  jobs: [{ key: 'finance.recurring', everyMinutes: 15, run: (get, company) => get(RecurringService).runAuto(company) }],
  today: (get, ctx, day) => get(FinanceTodayService).today(ctx, day),
};
