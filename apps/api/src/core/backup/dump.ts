import { gunzipSync, gzipSync } from 'node:zlib';
import { sql, type SQL } from 'drizzle-orm';
import { z } from 'zod';
import type { Database, Tx } from '../db/client.js';

/** Sessiya və birdəfəlik kodlar sirdir, `job_state` isə bu bazanın öz vəziyyətidir. */
const SKIPPED = ['core.sessions', 'core.telegram_link_codes', 'core.telegram_form_state', 'core.job_state'];
const USERS = 'core.users';
/** BE boş bazada bir dəfə açılıbsa, bu cədvəl artıq dolu olur. */
const PREFILLED = 'core.modules';
const CHUNK = 2000;

/** Sətirlər mətn kimi saxlanır: `JSON.parse` pulu və bigint-i `number`-ə çevirməsin. */
const fileSchema = z.object({
  format: z.literal(1), createdAt: z.string(), tables: z.record(z.string(), z.array(z.string())),
});

const ident = (table: string): SQL => {
  const [schema, name] = table.split('.');
  return sql`${sql.identifier(schema!)}.${sql.identifier(name!)}`;
};
const inSchemas = (schemas: string[]) => sql.join(schemas.map((s) => sql`${s}`), sql`, `);

async function listTables(tx: Tx, schemas: string[]): Promise<string[]> {
  const rows = await tx.select({ name: sql<string>`n.nspname || '.' || c.relname` })
    .from(sql`pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace`)
    .where(sql`c.relkind = 'r' AND n.nspname IN (${inSchemas(schemas)})`).orderBy(sql`1`);
  return rows.map((r) => r.name).filter((t) => !SKIPPED.includes(t));
}

export async function dump(db: Database, schemas: string[]): Promise<Buffer> {
  const tables = await db.transaction(async (tx) => {
    const result: Record<string, string[]> = {};
    for (const table of await listTables(tx, schemas)) {
      const row = table === USERS ? sql<string>`(to_jsonb(t) - 'password_hash')::text` : sql<string>`to_jsonb(t)::text`;
      result[table] = (await tx.select({ row }).from(sql`${ident(table)} t`)).map((r) => r.row);
    }
    return result;
  }, { isolationLevel: 'repeatable read', accessMode: 'read only' });
  return gzipSync(JSON.stringify({ format: 1, createdAt: new Date().toISOString(), tables }));
}

/**
 * Yalnız boş bazaya yazır, hamısı bir transaction-dadır. Backup-da parol yoxdur: sistem sahibi `ownerHash`,
 * qalanlar `lockedHash` alır və hamı ilk girişdə parolu dəyişir.
 */
export async function restore(
  db: Database, schemas: string[], file: Buffer, passwords: { ownerHash: string; lockedHash: string },
): Promise<number> {
  const backup = fileSchema.parse(JSON.parse(gunzipSync(file).toString('utf8')));
  return db.transaction(async (tx) => {
    const tables = await listTables(tx, schemas);
    const missing = Object.keys(backup.tables).filter((t) => !tables.includes(t));
    if (missing.length) throw new Error(`Bazada belə cədvəl yoxdur, əvvəlcə migration: ${missing.join(', ')}`);
    for (const table of tables.filter((t) => t !== PREFILLED)) {
      const some = await tx.select({ one: sql`1` }).from(sql`${ident(table)} t`).limit(1);
      if (some.length) throw new Error(`Baza boş deyil: ${table}`);
    }

    let total = 0;
    for (const table of await byDependency(tx, tables)) {
      let rows = backup.tables[table] ?? [];
      if (!rows.length) continue;
      if (table === USERS) {
        rows = rows.map((r) => {
          const user = JSON.parse(r) as { is_platform_admin: boolean };
          return JSON.stringify({
            ...user, password_hash: user.is_platform_admin ? passwords.ownerHash : passwords.lockedHash,
            must_change_password: true, failed_logins: 0, locked_until: null,
          });
        });
      }
      await insertRows(tx, table, rows);
      total += rows.length;
    }
    await fixSequences(tx, schemas);
    return total;
  });
}

/** Köhnə backup-da olmayan yeni sütunlar öz standart dəyərini alır. */
async function insertRows(tx: Tx, table: string, rows: string[]) {
  const known = await tx.select({ name: sql<string>`attname::text` }).from(sql`pg_attribute`)
    .where(sql`attrelid = ${table}::text::regclass AND attnum > 0 AND NOT attisdropped`);
  const names = Object.keys(JSON.parse(rows[0]!) as object);
  const unknown = names.filter((n) => !known.some((k) => k.name === n));
  if (unknown.length) throw new Error(`${table}: bazada belə sütun yoxdur, əvvəlcə migration: ${unknown.join(', ')}`);
  const columns = sql.join(names.map((n) => sql.identifier(n)), sql`, `);
  const conflict = table === PREFILLED ? sql` ON CONFLICT DO NOTHING` : sql``;
  // Özünə istinad edən cədvəl (kateqoriyalar) bir sorğuda yazılır ki, FK sıradan asılı olmasın.
  const [self] = await tx.select({ one: sql`1` }).from(sql`pg_constraint`)
    .where(sql`contype = 'f' AND conrelid = confrelid AND conrelid = ${table}::text::regclass`).limit(1);
  const size = self ? rows.length : CHUNK;
  for (let i = 0; i < rows.length; i += size) {
    const json = `[${rows.slice(i, i + size).join(',')}]`;
    await tx.execute(sql`INSERT INTO ${ident(table)} (${columns})
      SELECT ${columns} FROM jsonb_populate_recordset(NULL::${ident(table)}, ${json}::text::jsonb)${conflict}`);
  }
}

async function byDependency(tx: Tx, tables: string[]): Promise<string[]> {
  const links = await tx.select({
    child: sql<string>`cn.nspname || '.' || c.relname`, parent: sql<string>`pn.nspname || '.' || p.relname`,
  }).from(sql`pg_constraint k
      JOIN pg_class c ON c.oid = k.conrelid JOIN pg_namespace cn ON cn.oid = c.relnamespace
      JOIN pg_class p ON p.oid = k.confrelid JOIN pg_namespace pn ON pn.oid = p.relnamespace`)
    .where(sql`k.contype = 'f' AND k.conrelid <> k.confrelid`);
  const sorted: string[] = [];
  let left = tables;
  while (left.length) {
    const ready = left.filter((t) => !links.some((l) => l.child === t && left.includes(l.parent)));
    if (!ready.length) throw new Error(`Cədvəllər bir-birinə dairəvi bağlıdır: ${left.join(', ')}`);
    sorted.push(...ready);
    left = left.filter((t) => !ready.includes(t));
  }
  return sorted;
}

async function fixSequences(tx: Tx, schemas: string[]) {
  const serials = await tx.select({
    table: sql<string>`table_schema || '.' || table_name`, column: sql<string>`column_name::text`,
  }).from(sql`information_schema.columns`)
    .where(sql`table_schema IN (${inSchemas(schemas)}) AND column_default LIKE 'nextval(%'`);
  for (const { table, column } of serials) {
    const max = sql`(SELECT max(${sql.identifier(column)}) FROM ${ident(table)})`;
    await tx.execute(sql`SELECT setval(pg_get_serial_sequence(${table}, ${column}), coalesce(${max}, 1), ${max} IS NOT NULL)`);
  }
}
