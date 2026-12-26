import { sql } from 'drizzle-orm';
import { check, date, index, pgSchema, text, unique, uuid } from 'drizzle-orm/pg-core';
import { createdAt, currency, id, money, updatedAt } from '../../../core/db/columns.js';
import { companies, users } from '../../../core/db/schema.js';

export const assets = pgSchema('assets');

export const items = assets.table('items', {
  id: id(),
  companyId: uuid().notNull().references(() => companies.id),
  ownerUserId: uuid().references(() => users.id),
  name: text().notNull(),
  category: text(),
  purchasedOn: date(),
  purchasePrice: money(),
  /** Boşdursa, alış qiyməti götürülür. */
  currentValue: money(),
  currency: currency().notNull().default('AZN'),
  visibility: text().$type<'shared' | 'private'>().notNull().default('shared'),
  status: text().$type<'owned' | 'sold' | 'disposed'>().notNull().default('owned'),
  closedOn: date(),
  soldPrice: money(),
  note: text(),
  idempotencyKey: text(),
  createdBy: uuid().notNull().references(() => users.id),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
}, (t) => [
  unique('items_company_id_uq').on(t.companyId, t.id),
  unique('items_idempotency_uq').on(t.companyId, t.idempotencyKey),
  index('items_status_ix').on(t.companyId, t.status),
  check('items_currency_ck', sql`${t.currency} ~ '^[A-Z]{3}$'`),
  check('items_prices_ck', sql`${t.purchasePrice} >= 0 AND ${t.currentValue} >= 0 AND ${t.soldPrice} >= 0`),
  check('items_visibility_ck', sql`${t.visibility} = 'shared' OR (${t.visibility} = 'private' AND ${t.ownerUserId} IS NOT NULL)`),
  check('items_status_ck', sql`${t.status} IN ('owned','sold','disposed')
    AND (${t.status} = 'owned') = (${t.closedOn} IS NULL) AND (${t.status} = 'sold') = (${t.soldPrice} IS NOT NULL)`),
]);
