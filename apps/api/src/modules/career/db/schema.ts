import { sql } from 'drizzle-orm';
import { check, date, foreignKey, index, integer, pgSchema, text, unique, uuid } from 'drizzle-orm/pg-core';
import { createdAt, currency, id, money, tstz, updatedAt } from '../../../core/db/columns.js';
import { companies, contacts, users } from '../../../core/db/schema.js';

export const career = pgSchema('career');

const companyId = () => uuid().notNull().references(() => companies.id);
/** Sahibi. Karyera yazısını ondan başqa heç kim görmür. */
const userId = () => uuid().notNull().references(() => users.id);

export const applicationStages = career.table('application_stages', {
  id: id(),
  companyId: companyId(),
  /** Kodda qaydası olan mərhələ (`draft`, `sent`). Ad dəyişsə də, qayda işləyir. */
  key: text(),
  name: text().notNull(),
  category: text().$type<'active' | 'won' | 'lost'>().notNull(),
  sortOrder: integer().notNull().default(0),
  createdAt: createdAt(),
}, (t) => [
  unique('application_stages_company_id_uq').on(t.companyId, t.id),
  unique('application_stages_key_uq').on(t.companyId, t.key),
  check('application_stages_category_ck', sql`${t.category} IN ('active','won','lost')`),
]);

export const applications = career.table('applications', {
  id: id(),
  companyId: companyId(),
  userId: userId(),
  title: text().notNull(),
  employerName: text().notNull(),
  url: text(),
  contactId: uuid(),
  stageId: uuid().notNull(),
  contractType: text().$type<'employment' | 'contractor' | 'unknown'>().notNull().default('unknown'),
  offeredSalary: money(),
  currency: currency().notNull().default('AZN'),
  appliedOn: date(),
  nextActionOn: date(),
  note: text(),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
}, (t) => [
  unique('applications_company_id_uq').on(t.companyId, t.id),
  foreignKey({ name: 'applications_stage_fk', columns: [t.companyId, t.stageId], foreignColumns: [applicationStages.companyId, applicationStages.id] }),
  foreignKey({ name: 'applications_contact_fk', columns: [t.companyId, t.contactId], foreignColumns: [contacts.companyId, contacts.id] }),
  index('applications_user_ix').on(t.userId, t.stageId),
  index('applications_next_action_ix').on(t.nextActionOn),
  check('applications_contract_ck', sql`${t.contractType} IN ('employment','contractor','unknown')`),
  check('applications_salary_ck', sql`${t.offeredSalary} > 0`),
  check('applications_currency_ck', sql`${t.currency} ~ '^[A-Z]{3}$'`),
  check('applications_url_ck', sql`${t.url} ~* '^https?://'`),
]);

export const applicationEvents = career.table('application_events', {
  id: id(),
  companyId: companyId(),
  applicationId: uuid().notNull(),
  type: text().$type<'created' | 'stage' | 'note' | 'interview'>().notNull(),
  text: text().notNull(),
  fromStageId: uuid(),
  toStageId: uuid(),
  createdAt: createdAt(),
}, (t) => [
  foreignKey({ name: 'application_events_application_fk', columns: [t.companyId, t.applicationId], foreignColumns: [applications.companyId, applications.id] }),
  foreignKey({ name: 'application_events_from_fk', columns: [t.companyId, t.fromStageId], foreignColumns: [applicationStages.companyId, applicationStages.id] }),
  foreignKey({ name: 'application_events_to_fk', columns: [t.companyId, t.toStageId], foreignColumns: [applicationStages.companyId, applicationStages.id] }),
  index('application_events_application_ix').on(t.applicationId, t.createdAt),
  check('application_events_type_ck', sql`${t.type} IN ('created','stage','note','interview')`),
]);

export const interviews = career.table('interviews', {
  id: id(),
  companyId: companyId(),
  applicationId: uuid().notNull(),
  scheduledAt: tstz().notNull(),
  type: text().$type<'phone' | 'online' | 'onsite'>().notNull(),
  place: text(),
  note: text(),
  result: text().$type<'passed' | 'failed' | 'cancelled'>(),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
}, (t) => [
  foreignKey({ name: 'interviews_application_fk', columns: [t.companyId, t.applicationId], foreignColumns: [applications.companyId, applications.id] }),
  index('interviews_application_ix').on(t.applicationId),
  index('interviews_scheduled_ix').on(t.scheduledAt),
  check('interviews_type_ck', sql`${t.type} IN ('phone','online','onsite')`),
  check('interviews_result_ck', sql`${t.result} IN ('passed','failed','cancelled')`),
]);

export const templates = career.table('templates', {
  id: id(),
  companyId: companyId(),
  userId: userId(),
  name: text().notNull(),
  language: text().$type<'az' | 'en' | 'ru' | 'tr' | 'de'>().notNull(),
  content: text().notNull(),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
}, (t) => [
  index('templates_user_ix').on(t.userId),
  check('templates_language_ck', sql`${t.language} IN ('az','en','ru','tr','de')`),
]);
