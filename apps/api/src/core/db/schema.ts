import { sql } from 'drizzle-orm';
import {
  bigint, bigserial, boolean, check, foreignKey, index, integer, jsonb, pgSchema, primaryKey, text, unique,
  uniqueIndex, uuid,
} from 'drizzle-orm/pg-core';
import { createdAt, currency, id, json, tstz, updatedAt } from './columns.js';

export const core = pgSchema('core');

export const companies = core.table('companies', {
  id: id(),
  name: text().notNull(),
  baseCurrency: currency().notNull().default('AZN'),
  timezone: text().notNull().default('Asia/Baku'),
  settings: json(),
  archivedAt: tstz(),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
}, (t) => [check('companies_currency_ck', sql`${t.baseCurrency} ~ '^[A-Z]{3}$'`)]);

export const users = core.table('users', {
  id: id(),
  fullName: text().notNull(),
  login: text().notNull().unique(),
  passwordHash: text().notNull(),
  mustChangePassword: boolean().notNull().default(true),
  isPlatformAdmin: boolean().notNull().default(false),
  failedLogins: integer().notNull().default(0),
  lockedUntil: tstz(),
  lastLoginAt: tstz(),
  disabledAt: tstz(),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
}, (t) => [check('users_login_ck', sql`${t.login} = lower(${t.login}) AND ${t.login} !~ '\\s' AND ${t.login} <> ''`)]);

export const memberships = core.table('memberships', {
  id: id(),
  companyId: uuid().notNull().references(() => companies.id),
  userId: uuid().notNull().references(() => users.id),
  role: text().$type<'admin' | 'user'>().notNull(),
  disabledAt: tstz(),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
}, (t) => [
  unique('memberships_company_user_uq').on(t.companyId, t.userId),
  index('memberships_user_ix').on(t.userId),
  check('memberships_role_ck', sql`${t.role} IN ('admin','user')`),
]);

export const sessions = core.table('sessions', {
  id: id(),
  userId: uuid().notNull().references(() => users.id),
  tokenHash: text().notNull().unique(),
  userAgent: text(),
  ip: text(),
  expiresAt: tstz().notNull(),
  revokedAt: tstz(),
  createdAt: createdAt(),
}, (t) => [index('sessions_user_ix').on(t.userId)]);

export const modules = core.table('modules', {
  key: text().primaryKey(),
  name: text().notNull(),
  version: text().notNull(),
  icon: text(),
  isAvailable: boolean().notNull().default(true),
  updatedAt: updatedAt(),
});

export const companyModules = core.table('company_modules', {
  companyId: uuid().notNull().references(() => companies.id),
  moduleKey: text().notNull().references(() => modules.key),
  isEnabled: boolean().notNull().default(true),
  settings: json(),
  sortOrder: integer().notNull().default(0),
}, (t) => [primaryKey({ columns: [t.companyId, t.moduleKey] })]);

export const memberModules = core.table('member_modules', {
  membershipId: uuid().notNull().references(() => memberships.id),
  moduleKey: text().notNull().references(() => modules.key),
  access: text().$type<'none' | 'read' | 'write'>().notNull(),
}, (t) => [
  primaryKey({ columns: [t.membershipId, t.moduleKey] }),
  check('member_modules_access_ck', sql`${t.access} IN ('none','read','write')`),
]);

export const contacts = core.table('contacts', {
  id: id(),
  companyId: uuid().notNull().references(() => companies.id),
  name: text().notNull(),
  type: text().$type<'person' | 'organization'>().notNull().default('person'),
  phone: text(),
  email: text(),
  note: text(),
  visibility: text().$type<'shared' | 'private'>().notNull().default('shared'),
  ownerUserId: uuid().references(() => users.id),
  archivedAt: tstz(),
  createdBy: uuid().notNull().references(() => users.id),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
}, (t) => [
  unique('contacts_company_id_uq').on(t.companyId, t.id),
  check('contacts_type_ck', sql`${t.type} IN ('person','organization')`),
  check('contacts_visibility_ck', sql`${t.visibility} = 'shared' OR (${t.visibility} = 'private' AND ${t.ownerUserId} IS NOT NULL)`),
]);

export const telegramLinks = core.table('telegram_links', {
  id: id(),
  userId: uuid().notNull().references(() => users.id),
  telegramUserId: bigint({ mode: 'bigint' }).notNull(),
  chatId: bigint({ mode: 'bigint' }).notNull(),
  activeCompanyId: uuid().notNull(),
  linkedAt: createdAt(),
  revokedAt: tstz(),
}, (t) => [
  uniqueIndex('telegram_links_active_uq').on(t.telegramUserId).where(sql`${t.revokedAt} IS NULL`),
  foreignKey({
    name: 'telegram_links_membership_fk',
    columns: [t.activeCompanyId, t.userId],
    foreignColumns: [memberships.companyId, memberships.userId],
  }),
]);

export const telegramLinkCodes = core.table('telegram_link_codes', {
  id: id(),
  userId: uuid().notNull().references(() => users.id),
  codeHash: text().notNull().unique(),
  expiresAt: tstz().notNull(),
  usedAt: tstz(),
  createdAt: createdAt(),
});

export const telegramFormState = core.table('telegram_form_state', {
  userId: uuid().primaryKey().references(() => users.id),
  formKey: text().notNull(),
  step: integer().notNull().default(0),
  data: json(),
  expiresAt: tstz().notNull(),
});

export const notifications = core.table('notifications', {
  id: id(),
  companyId: uuid().notNull().references(() => companies.id),
  userId: uuid().notNull().references(() => users.id),
  type: text().notNull(),
  title: text().notNull(),
  body: text(),
  payload: json(),
  scheduledFor: tstz().notNull().defaultNow(),
  sentAt: tstz(),
  readAt: tstz(),
  dedupeKey: text(),
  createdAt: createdAt(),
}, (t) => [
  unique('notifications_dedupe_uq').on(t.userId, t.dedupeKey),
  index('notifications_pending_ix').on(t.scheduledFor).where(sql`${t.sentAt} IS NULL`),
]);

/** Bildirişə icazə verilmiş cihaz. Sessiya bağlananda ora daha göndərilmir. */
export const pushSubscriptions = core.table('push_subscriptions', {
  id: id(),
  userId: uuid().notNull().references(() => users.id),
  sessionId: uuid().notNull().references(() => sessions.id),
  endpoint: text().notNull().unique(),
  p256dh: text().notNull(),
  auth: text().notNull(),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
}, (t) => [index('push_subscriptions_user_ix').on(t.userId)]);

export const events = core.table('events', {
  id: bigserial({ mode: 'bigint' }).primaryKey(),
  companyId: uuid().notNull().references(() => companies.id),
  name: text().notNull(),
  payload: json(),
  occurredAt: createdAt(),
});

export const eventDeliveries = core.table('event_deliveries', {
  eventId: bigint({ mode: 'bigint' }).notNull().references(() => events.id, { onDelete: 'cascade' }),
  handler: text().notNull(),
  status: text().$type<'pending' | 'done' | 'failed'>().notNull().default('pending'),
  attempts: integer().notNull().default(0),
  nextAttemptAt: tstz().notNull().defaultNow(),
  lastError: text(),
}, (t) => [
  primaryKey({ columns: [t.eventId, t.handler] }),
  index('event_deliveries_pending_ix').on(t.nextAttemptAt).where(sql`${t.status} = 'pending'`),
  check('event_deliveries_status_ck', sql`${t.status} IN ('pending','done','failed')`),
]);

export const jobState = core.table('job_state', {
  jobKey: text().primaryKey(),
  lastSuccessAt: tstz(),
  lastError: text(),
  lockedUntil: tstz(),
});

export const auditLog = core.table('audit_log', {
  id: bigserial({ mode: 'bigint' }).primaryKey(),
  companyId: uuid().references(() => companies.id),
  userId: uuid().references(() => users.id),
  actor: text().$type<'user' | 'agent' | 'system'>().notNull(),
  /** Doludursa, yazını yalnız bu user görür. */
  privateToUserId: uuid().references(() => users.id),
  moduleKey: text().notNull(),
  entity: text().notNull(),
  entityId: text().notNull(),
  action: text().notNull(),
  before: jsonb(),
  after: jsonb(),
  createdAt: createdAt(),
}, (t) => [
  index('audit_log_entity_ix').on(t.companyId, t.entity, t.entityId),
  check('audit_log_actor_ck', sql`${t.actor} IN ('user','agent','system')`),
]);
