import { loadEnv } from '../src/core/config/env.js';
import { createDb } from '../src/core/db/client.js';

const { sql } = createDb(loadEnv(), 1);
try {
  const [row] = await sql`select current_user as usr, split_part(version(), ' ', 2) as version`;
  const tables = await sql`
    select table_schema as schema, count(*)::int as count from information_schema.tables
    where table_schema in ('core', 'finance', 'clients', 'career', 'education', 'learning', 'assets', 'goals', 'public') group by 1 order by 1`;
  console.log('Qoşuldu:', row, 'Cədvəllər:', [...tables]);
} catch (e) {
  console.error('Qoşulmadı:', (e as { code?: string }).code, (e as Error).message);
  process.exitCode = 1;
} finally {
  await sql.end();
}
