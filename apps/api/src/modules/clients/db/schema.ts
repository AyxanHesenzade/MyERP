import { sql } from 'drizzle-orm';
import { check, date, foreignKey, index, pgSchema, text, unique, uuid } from 'drizzle-orm/pg-core';
import { createdAt, currency, id, money, updatedAt } from '../../../core/db/columns.js';
import { companies, contacts, users } from '../../../core/db/schema.js';

export const clientsSchema = pgSchema('clients');

/** Müştərinin özü `core.contacts`-dadır. Ödənişlər burada saxlanmır, maliyyədən oxunur: ləğv olunan ödəniş özü düşür. */
export const projects = clientsSchema.table('projects', {
  id: id(),
  companyId: uuid().notNull().references(() => companies.id),
  contactId: uuid().notNull(),
  name: text().notNull(),
  /** Hələ danışılmayıbsa, boşdur. */
  price: money(),
  currency: currency().notNull(),
  dueOn: date(),
  status: text().$type<'talk' | 'active' | 'done' | 'cancelled'>().notNull().default('active'),
  link: text(),
  note: text(),
  visibility: text().$type<'shared' | 'private'>().notNull().default('shared'),
  ownerUserId: uuid().references(() => users.id),
  createdBy: uuid().notNull().references(() => users.id),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
}, (t) => [
  unique('projects_company_id_uq').on(t.companyId, t.id),
  foreignKey({ name: 'projects_contact_fk', columns: [t.companyId, t.contactId], foreignColumns: [contacts.companyId, contacts.id] }),
  index('projects_status_ix').on(t.companyId, t.status),
  index('projects_contact_ix').on(t.contactId),
  check('projects_price_ck', sql`${t.price} > 0`),
  check('projects_currency_ck', sql`${t.currency} ~ '^[A-Z]{3}$'`),
  check('projects_status_ck', sql`${t.status} IN ('talk','active','done','cancelled')`),
  check('projects_visibility_ck', sql`${t.visibility} = 'shared' OR (${t.visibility} = 'private' AND ${t.ownerUserId} IS NOT NULL)`),
]);
