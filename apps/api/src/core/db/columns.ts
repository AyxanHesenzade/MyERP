import { char, jsonb, numeric, timestamp, uuid } from 'drizzle-orm/pg-core';

export const id = () => uuid().primaryKey().defaultRandom();
export const tstz = () => timestamp({ withTimezone: true });
export const createdAt = () => tstz().notNull().defaultNow();
export const updatedAt = () => tstz().notNull().defaultNow().$onUpdate(() => new Date());
export const json = () => jsonb().$type<Record<string, unknown>>().notNull().default({});
/** Pul string kimi gəlir, `number`-ə çevrilmir. */
export const money = () => numeric({ precision: 14, scale: 2 });
export const currency = () => char({ length: 3 });
