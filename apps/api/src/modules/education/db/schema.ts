import { sql } from 'drizzle-orm';
import { type AnyPgColumn, check, date, foreignKey, index, integer, numeric, pgSchema, text, unique, uniqueIndex, uuid } from 'drizzle-orm/pg-core';
import { createdAt, id, tstz, updatedAt } from '../../../core/db/columns.js';
import { companies, users } from '../../../core/db/schema.js';

export const educationSchema = pgSchema('education');

const companyId = () => uuid().notNull().references(() => companies.id);
/** 0-100, iki onluq. */
const score = () => numeric({ precision: 5, scale: 2 });
const isTime = (c: AnyPgColumn) => sql`${c} ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'`;

/** Oxuduğun yer. Təhsil şəxsidir: yalnız `user_id` görür. */
export const programs = educationSchema.table('programs', {
  id: id(),
  companyId: companyId(),
  userId: uuid().notNull().references(() => users.id),
  level: text().$type<'bachelor' | 'master' | 'phd' | 'course'>().notNull(),
  name: text().notNull(),
  school: text().notNull(),
  period: text(),
  /** Dərs saatları bu qurşaqla yazılır. */
  timezone: text().notNull(),
  /** Bitmiş təhsilin ümumi balı. */
  gpa: score(),
  status: text().$type<'active' | 'finished' | 'dropped'>().notNull().default('active'),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
}, (t) => [
  unique('programs_company_id_uq').on(t.companyId, t.id),
  index('programs_user_ix').on(t.userId),
  check('programs_level_ck', sql`${t.level} IN ('bachelor','master','phd','course')`),
  check('programs_status_ck', sql`${t.status} IN ('active','finished','dropped')`),
  check('programs_gpa_ck', sql`${t.gpa} BETWEEN 0 AND 100`),
]);

export const courses = educationSchema.table('courses', {
  id: id(),
  companyId: companyId(),
  programId: uuid().notNull(),
  name: text().notNull(),
  teacher: text(),
  term: text(),
  link: text(),
  note: text(),
  /** Semestrin sərhədi. Boşdursa, cədvəl həmişə keçərlidir. */
  startsOn: date(),
  endsOn: date(),
  /** Universitetin verdiyi yekun qiymət, məsələn AA. */
  grade: text(),
  status: text().$type<'active' | 'finished'>().notNull().default('active'),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
}, (t) => [
  unique('courses_company_id_uq').on(t.companyId, t.id),
  foreignKey({ name: 'courses_program_fk', columns: [t.companyId, t.programId], foreignColumns: [programs.companyId, programs.id] }),
  index('courses_program_ix').on(t.programId),
  check('courses_dates_ck', sql`${t.endsOn} >= ${t.startsOn}`),
  check('courses_status_ck', sql`${t.status} IN ('active','finished')`),
]);

/** Həftəlik cədvəl. `weekday` 1 = bazar ertəsi. */
export const slots = educationSchema.table('slots', {
  id: id(),
  companyId: companyId(),
  courseId: uuid().notNull(),
  weekday: integer().notNull(),
  startsAt: text().notNull(),
  endsAt: text().notNull(),
}, (t) => [
  foreignKey({ name: 'slots_course_fk', columns: [t.companyId, t.courseId], foreignColumns: [courses.companyId, courses.id] }),
  index('slots_course_ix').on(t.courseId),
  check('slots_weekday_ck', sql`${t.weekday} BETWEEN 1 AND 7`),
  check('slots_time_ck', sql`${isTime(t.startsAt)} AND ${isTime(t.endsAt)} AND ${t.endsAt} > ${t.startsAt}`),
]);

/** Cədvəldən kənar: həmin gün dərs yoxdur və ya əlavə dərs var. */
export const changes = educationSchema.table('changes', {
  id: id(),
  companyId: companyId(),
  courseId: uuid().notNull(),
  kind: text().$type<'cancelled' | 'extra'>().notNull(),
  onDay: date().notNull(),
  startsAt: text(),
  endsAt: text(),
  createdAt: createdAt(),
}, (t) => [
  foreignKey({ name: 'changes_course_fk', columns: [t.companyId, t.courseId], foreignColumns: [courses.companyId, courses.id] }),
  uniqueIndex('changes_cancelled_uq').on(t.courseId, t.onDay).where(sql`${t.kind} = 'cancelled'`),
  index('changes_course_ix').on(t.courseId),
  check('changes_kind_ck', sql`(${t.kind} = 'cancelled' AND ${t.startsAt} IS NULL AND ${t.endsAt} IS NULL)
    OR (${t.kind} = 'extra' AND ${t.startsAt} IS NOT NULL AND ${t.endsAt} IS NOT NULL
      AND ${isTime(t.startsAt)} AND ${isTime(t.endsAt)} AND ${t.endsAt} > ${t.startsAt})`),
]);

/** İmtahan və tapşırıq. Bal da burada yazılır. */
export const works = educationSchema.table('works', {
  id: id(),
  companyId: companyId(),
  courseId: uuid().notNull(),
  kind: text().$type<'exam' | 'assignment'>().notNull(),
  title: text().notNull(),
  dueOn: date(),
  startsAt: text(),
  /** Yekun baldakı payı, faizlə. */
  weight: score(),
  score: score(),
  doneAt: tstz(),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
}, (t) => [
  foreignKey({ name: 'works_course_fk', columns: [t.companyId, t.courseId], foreignColumns: [courses.companyId, courses.id] }),
  index('works_course_ix').on(t.courseId),
  check('works_kind_ck', sql`${t.kind} IN ('exam','assignment')`),
  check('works_time_ck', sql`${t.startsAt} IS NULL OR (${t.dueOn} IS NOT NULL AND ${isTime(t.startsAt)})`),
  check('works_score_ck', sql`${t.score} BETWEEN 0 AND 100`),
  check('works_weight_ck', sql`${t.weight} > 0 AND ${t.weight} <= 100`),
]);
