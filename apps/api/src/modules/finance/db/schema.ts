import { sql } from 'drizzle-orm';
import {
  boolean, check, date, foreignKey, index, integer, numeric, pgSchema, text, unique, uniqueIndex, uuid, type AnyPgColumn,
} from 'drizzle-orm/pg-core';
import { createdAt, currency, id, json, money, tstz, updatedAt } from '../../../core/db/columns.js';
import { companies, contacts, users } from '../../../core/db/schema.js';

export const finance = pgSchema('finance');

const companyId = () => uuid().notNull().references(() => companies.id);
const createdBy = () => uuid().notNull().references(() => users.id);
const visibilityRule = (visibility: AnyPgColumn, owner: AnyPgColumn) =>
  sql`${visibility} = 'shared' OR (${visibility} = 'private' AND ${owner} IS NOT NULL)`;

export const accounts = finance.table('accounts', {
  id: id(),
  companyId: companyId(),
  ownerUserId: uuid().references(() => users.id),
  name: text().notNull(),
  type: text().$type<'cash' | 'card' | 'bank' | 'savings'>().notNull(),
  currency: currency().notNull().default('AZN'),
  visibility: text().$type<'shared' | 'private'>().notNull().default('shared'),
  isDefault: boolean().notNull().default(false),
  sortOrder: integer().notNull().default(0),
  archivedAt: tstz(),
  metadata: json(),
  createdBy: createdBy(),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
}, (t) => [
  unique('accounts_company_id_uq').on(t.companyId, t.id),
  uniqueIndex('accounts_default_uq').on(t.companyId).where(sql`${t.isDefault} AND ${t.visibility} = 'shared'`),
  uniqueIndex('accounts_private_default_uq').on(t.companyId, t.ownerUserId)
    .where(sql`${t.isDefault} AND ${t.visibility} = 'private'`),
  check('accounts_type_ck', sql`${t.type} IN ('cash','card','bank','savings')`),
  check('accounts_currency_ck', sql`${t.currency} ~ '^[A-Z]{3}$'`),
  check('accounts_visibility_ck', visibilityRule(t.visibility, t.ownerUserId)),
]);

export const categories = finance.table('categories', {
  id: id(),
  companyId: companyId(),
  parentId: uuid(),
  kind: text().$type<'income' | 'expense'>().notNull(),
  name: text().notNull(),
  aliases: text().array().notNull().default(sql`'{}'::text[]`),
  icon: text(),
  color: text(),
  archivedAt: tstz(),
  createdBy: createdBy(),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
}, (t) => [
  unique('categories_company_id_uq').on(t.companyId, t.id),
  unique('categories_name_uq').on(t.companyId, t.kind, t.parentId, t.name).nullsNotDistinct(),
  foreignKey({ name: 'categories_parent_fk', columns: [t.companyId, t.parentId], foreignColumns: [t.companyId, t.id] }),
  check('categories_kind_ck', sql`${t.kind} IN ('income','expense')`),
]);

export const debts = finance.table('debts', {
  id: id(),
  companyId: companyId(),
  direction: text().$type<'payable' | 'receivable'>().notNull(),
  contactId: uuid().notNull(),
  principal: money().notNull(),
  currency: currency().notNull().default('AZN'),
  openedOn: date().notNull(),
  dueOn: date(),
  visibility: text().$type<'shared' | 'private'>().notNull().default('shared'),
  ownerUserId: uuid().references(() => users.id),
  writtenOffAt: tstz(),
  note: text(),
  metadata: json(),
  createdBy: createdBy(),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
}, (t) => [
  unique('debts_company_id_uq').on(t.companyId, t.id),
  foreignKey({ name: 'debts_contact_fk', columns: [t.companyId, t.contactId], foreignColumns: [contacts.companyId, contacts.id] }),
  index('debts_due_ix').on(t.companyId, t.dueOn),
  check('debts_direction_ck', sql`${t.direction} IN ('payable','receivable')`),
  check('debts_principal_ck', sql`${t.principal} > 0`),
  check('debts_currency_ck', sql`${t.currency} ~ '^[A-Z]{3}$'`),
  check('debts_visibility_ck', visibilityRule(t.visibility, t.ownerUserId)),
]);

export const recurring = finance.table('recurring', {
  id: id(),
  companyId: companyId(),
  name: text().notNull(),
  kind: text().$type<'income' | 'expense'>().notNull(),
  accountId: uuid().notNull(),
  categoryId: uuid(),
  amount: money().notNull(),
  frequency: text().$type<'weekly' | 'monthly' | 'yearly'>().notNull(),
  interval: integer().notNull().default(1),
  nextRunOn: date().notNull(),
  /** Ayın əsl günü: 31 fevralda 28-ə düşür, martda yenə 31 olur. */
  anchorDay: integer(),
  endOn: date(),
  mode: text().$type<'auto' | 'confirm'>().notNull().default('confirm'),
  isActive: boolean().notNull().default(true),
  metadata: json(),
  createdBy: createdBy(),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
}, (t) => [
  unique('recurring_company_id_uq').on(t.companyId, t.id),
  foreignKey({ name: 'recurring_account_fk', columns: [t.companyId, t.accountId], foreignColumns: [accounts.companyId, accounts.id] }),
  foreignKey({ name: 'recurring_category_fk', columns: [t.companyId, t.categoryId], foreignColumns: [categories.companyId, categories.id] }),
  index('recurring_next_ix').on(t.nextRunOn).where(sql`${t.isActive}`),
  check('recurring_kind_ck', sql`${t.kind} IN ('income','expense')`),
  check('recurring_amount_ck', sql`${t.amount} > 0`),
  check('recurring_frequency_ck', sql`${t.frequency} IN ('weekly','monthly','yearly') AND ${t.interval} > 0`),
  check('recurring_anchor_ck', sql`${t.anchorDay} BETWEEN 1 AND 31`),
  check('recurring_mode_ck', sql`${t.mode} IN ('auto','confirm')`),
]);

export type TransactionKind =
  | 'income' | 'expense' | 'transfer' | 'debt_in' | 'debt_out' | 'opening' | 'adjustment';

export const transactions = finance.table('transactions', {
  id: id(),
  companyId: companyId(),
  kind: text().$type<TransactionKind>().notNull(),
  occurredAt: tstz().notNull(),
  description: text(),
  debtId: uuid(),
  recurringId: uuid(),
  recurringDueOn: date(),
  channel: text().$type<'web' | 'telegram' | 'agent' | 'system'>().notNull(),
  sourceModule: text(),
  sourceId: uuid(),
  idempotencyKey: text(),
  voidedAt: tstz(),
  voidedBy: uuid().references(() => users.id),
  voidReason: text(),
  metadata: json(),
  createdBy: createdBy(),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
}, (t) => [
  unique('transactions_company_id_uq').on(t.companyId, t.id),
  unique('transactions_idempotency_uq').on(t.companyId, t.idempotencyKey),
  uniqueIndex('transactions_recurring_uq').on(t.recurringId, t.recurringDueOn).where(sql`${t.voidedAt} IS NULL`),
  index('transactions_occurred_ix').on(t.companyId, t.occurredAt.desc()).where(sql`${t.voidedAt} IS NULL`),
  index('transactions_debt_ix').on(t.debtId),
  foreignKey({ name: 'transactions_debt_fk', columns: [t.companyId, t.debtId], foreignColumns: [debts.companyId, debts.id] }),
  foreignKey({ name: 'transactions_recurring_fk', columns: [t.companyId, t.recurringId], foreignColumns: [recurring.companyId, recurring.id] }),
  check('transactions_kind_ck', sql`${t.kind} IN ('income','expense','transfer','debt_in','debt_out','opening','adjustment')`),
  check('transactions_channel_ck', sql`${t.channel} IN ('web','telegram','agent','system')`),
  check('transactions_description_ck', sql`${t.kind} NOT IN ('income','expense') OR btrim(coalesce(${t.description}, '')) <> ''`),
  check('transactions_debt_ck', sql`CASE WHEN ${t.kind} IN ('debt_in','debt_out') THEN ${t.debtId} IS NOT NULL
    WHEN ${t.kind} = 'expense' THEN true ELSE ${t.debtId} IS NULL END`),
  check('transactions_recurring_ck', sql`(${t.recurringId} IS NULL) = (${t.recurringDueOn} IS NULL)`),
  check('transactions_source_ck', sql`(${t.sourceModule} IS NULL) = (${t.sourceId} IS NULL)`),
  check('transactions_void_ck', sql`(${t.voidedAt} IS NULL) = (${t.voidedBy} IS NULL)`),
]);

export const transactionEntries = finance.table('transaction_entries', {
  id: id(),
  companyId: companyId(),
  transactionId: uuid().notNull(),
  accountId: uuid().notNull(),
  categoryId: uuid(),
  amount: money().notNull(),
  note: text(),
}, (t) => [
  foreignKey({ name: 'entries_transaction_fk', columns: [t.companyId, t.transactionId], foreignColumns: [transactions.companyId, transactions.id] }),
  foreignKey({ name: 'entries_account_fk', columns: [t.companyId, t.accountId], foreignColumns: [accounts.companyId, accounts.id] }),
  foreignKey({ name: 'entries_category_fk', columns: [t.companyId, t.categoryId], foreignColumns: [categories.companyId, categories.id] }),
  index('entries_transaction_ix').on(t.transactionId),
  index('entries_account_ix').on(t.accountId),
  index('entries_category_ix').on(t.categoryId),
  check('entries_amount_ck', sql`${t.amount} <> 0`),
]);

export const budgets = finance.table('budgets', {
  id: id(),
  companyId: companyId(),
  categoryId: uuid(),
  amount: money().notNull(),
  currency: currency().notNull().default('AZN'),
  validFrom: date().notNull(),
  validTo: date(),
  createdBy: createdBy(),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
}, (t) => [
  foreignKey({ name: 'budgets_category_fk', columns: [t.companyId, t.categoryId], foreignColumns: [categories.companyId, categories.id] }),
  uniqueIndex('budgets_open_uq').on(t.companyId, sql`coalesce(${t.categoryId}, '00000000-0000-0000-0000-000000000000'::uuid)`, t.currency)
    .where(sql`${t.validTo} IS NULL`),
  check('budgets_amount_ck', sql`${t.amount} > 0`),
  check('budgets_dates_ck', sql`extract(day from ${t.validFrom}) = 1 AND (${t.validTo} IS NULL OR ${t.validTo} >= ${t.validFrom})`),
]);

/** View-lar 0001 migration-ındadır, burada yalnız oxumaq üçün təsvir olunur. */
export const accountBalances = finance.view('v_account_balances', {
  companyId: uuid().notNull(),
  accountId: uuid().notNull(),
  currency: text().notNull(),
  balance: numeric({ precision: 14, scale: 2 }).notNull(),
}).existing();

export const debtStatus = finance.view('v_debt_status', {
  companyId: uuid().notNull(),
  debtId: uuid().notNull(),
  paid: numeric({ precision: 14, scale: 2 }).notNull(),
  remaining: numeric({ precision: 14, scale: 2 }).notNull(),
  status: text().$type<'open' | 'overdue' | 'closed' | 'written_off'>().notNull(),
}).existing();
