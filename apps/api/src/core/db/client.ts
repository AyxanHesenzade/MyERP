import { drizzle } from 'drizzle-orm/postgres-js';
import postgres from 'postgres';
import type { Env } from '../config/env.js';

export function createDb(env: Env, max = 5) {
  const sql = postgres({
    host: env.DB_HOST,
    port: env.DB_PORT,
    database: env.DB_NAME,
    username: env.DB_USER,
    password: env.DB_PASSWORD,
    ssl: 'require',
    max,
    // Supabase-in 6543 portu (transaction pooler) hazır sorğuları saxlamır.
    prepare: env.DB_PORT !== 6543,
    idle_timeout: 20,
    connect_timeout: 10,
    onnotice: () => {},
  });
  return { sql, db: drizzle(sql, { casing: 'snake_case' }) };
}

export type Database = ReturnType<typeof createDb>['db'];
export type Tx = Parameters<Parameters<Database['transaction']>[0]>[0];
