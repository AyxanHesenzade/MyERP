import 'reflect-metadata';
import { randomBytes } from 'node:crypto';
import { existsSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { hash } from '@node-rs/argon2';
import { backupSchemas, DEFAULT_BACKUP_DIR } from '../src/core/backup/backup.service.js';
import { restore } from '../src/core/backup/dump.js';
import { loadEnv } from '../src/core/config/env.js';
import { createDb } from '../src/core/db/client.js';
import { MODULES } from '../src/modules/index.js';

/** `.env`-dəki bazaya yazır. Baza boş olmalı, migration-lar işlənmiş olmalıdır. */
const file = process.argv.slice(2).find((a) => a !== '--');
if (!file) {
  console.error('Fayl yazılmayıb: pnpm db:restore <fayl>');
  process.exit(1);
}
const data = await readFile(existsSync(file) ? file : join(DEFAULT_BACKUP_DIR, file));
const password = randomBytes(12).toString('base64url');
const { sql, db } = createDb(loadEnv(), 1);
try {
  const count = await restore(db, backupSchemas(MODULES), data, {
    ownerHash: await hash(password), lockedHash: await hash(randomBytes(32)),
  });
  console.log(`Bərpa olundu: ${count} sətir. Sistem sahibinin müvəqqəti parolu: ${password}`);
  console.log('Qalan userlərin parolunu paneldən sıfırla.');
} catch (e) {
  console.error('Bərpa olunmadı:', (e as Error).message.slice(0, 300));
  process.exitCode = 1;
} finally {
  await sql.end();
}
