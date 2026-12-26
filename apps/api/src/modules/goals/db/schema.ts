import { sql } from 'drizzle-orm';
import { check, date, foreignKey, index, pgSchema, text, unique, uuid } from 'drizzle-orm/pg-core';
import { createdAt, currency, id, money, tstz, updatedAt } from '../../../core/db/columns.js';
import { companies, users } from '../../../core/db/schema.js';

export const goalsSchema = pgSchema('goals');

const companyId = () => uuid().notNull().references(() => companies.id);
const createdBy = () => uuid().notNull().references(() => users.id);

export const goals = goalsSchema.table('goals', {
  id: id(),
  companyId: companyId(),
  ownerUserId: uuid().references(() => users.id),
  name: text().notNull(),
  metric: text().$type<'balance' | 'account' | 'monthly_income' | 'manual'>().notNull(),
  /** Maliyyə hesabı. Başqa modulun cədvəli olduğu üçün FK yoxdur, servis yoxlayır. */
  accountId: uuid(),
  target: money().notNull(),
  /** Yalnız `manual` üçün. Qalanları maliyyədən hesablanır və saxlanmır. */
  manualCurrent: money(),
  currency: currency().notNull().default('AZN'),
  dueOn: date(),
  status: text().$type<'active' | 'done' | 'dropped'>().notNull().default('active'),
  visibility: text().$type<'shared' | 'private'>().notNull().default('shared'),
  note: text(),
  createdBy: createdBy(),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
}, (t) => [
  unique('goals_company_id_uq').on(t.companyId, t.id),
  check('goals_metric_ck', sql`${t.metric} IN ('balance','account','monthly_income','manual')
    AND (${t.metric} = 'account') = (${t.accountId} IS NOT NULL) AND (${t.metric} = 'manual') = (${t.manualCurrent} IS NOT NULL)`),
  check('goals_target_ck', sql`${t.target} > 0`),
  check('goals_currency_ck', sql`${t.currency} ~ '^[A-Z]{3}$'`),
  check('goals_status_ck', sql`${t.status} IN ('active','done','dropped')`),
  check('goals_visibility_ck', sql`${t.visibility} = 'shared' OR (${t.visibility} = 'private' AND ${t.ownerUserId} IS NOT NULL)`),
]);

export const tasks = goalsSchema.table('tasks', {
  id: id(),
  companyId: companyId(),
  /** Hədəfin görünüşünü miras alır. Hədəf yoxdursa, yalnız yaradan görür. */
  goalId: uuid(),
  title: text().notNull(),
  dueOn: date(),
  doneAt: tstz(),
  createdBy: createdBy(),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
}, (t) => [
  foreignKey({ name: 'tasks_goal_fk', columns: [t.companyId, t.goalId], foreignColumns: [goals.companyId, goals.id] }),
  index('tasks_goal_ix').on(t.goalId),
  index('tasks_due_ix').on(t.companyId, t.dueOn).where(sql`${t.doneAt} IS NULL`),
]);
