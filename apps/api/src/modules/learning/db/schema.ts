import { sql } from 'drizzle-orm';
import { check, date, foreignKey, index, integer, pgSchema, text, unique, uuid } from 'drizzle-orm/pg-core';
import { createdAt, id, updatedAt } from '../../../core/db/columns.js';
import { companies, users } from '../../../core/db/schema.js';

export const learningSchema = pgSchema('learning');

const companyId = () => uuid().notNull().references(() => companies.id);

/** Öyrəndiyin istiqamət, məsələn Java. Şəxsidir: yalnız `user_id` görür. */
export const tracks = learningSchema.table('tracks', {
  id: id(),
  companyId: companyId(),
  userId: uuid().notNull().references(() => users.id),
  name: text().notNull(),
  status: text().$type<'active' | 'paused'>().notNull().default('active'),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
}, (t) => [
  unique('tracks_company_id_uq').on(t.companyId, t.id),
  index('tracks_user_ix').on(t.userId),
  check('tracks_status_ck', sql`${t.status} IN ('active','paused')`),
]);

/** Keçilən mövzu. */
export const entries = learningSchema.table('entries', {
  id: id(),
  companyId: companyId(),
  trackId: uuid().notNull(),
  onDay: date().notNull(),
  topic: text().notNull(),
  note: text(),
  /** Neçə təkrar uğurlu olub. */
  reviewStep: integer().notNull().default(0),
  /** Növbəti təkrar günü. Boşdursa, təkrarlar bitib. */
  reviewOn: date(),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
}, (t) => [
  foreignKey({ name: 'entries_track_fk', columns: [t.companyId, t.trackId], foreignColumns: [tracks.companyId, tracks.id] }),
  index('entries_track_ix').on(t.trackId, t.onDay),
  check('entries_step_ck', sql`${t.reviewStep} >= 0`),
]);
