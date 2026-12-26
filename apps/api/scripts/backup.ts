import 'reflect-metadata';
import { DEFAULT_BACKUP_DIR, saveBackup } from '../src/core/backup/backup.service.js';
import { loadEnv } from '../src/core/config/env.js';
import { createDb } from '../src/core/db/client.js';
import { MODULES } from '../src/modules/index.js';

const { sql, db } = createDb(loadEnv(), 1);
try {
  console.log('Yazıldı:', await saveBackup(db, MODULES, DEFAULT_BACKUP_DIR));
} finally {
  await sql.end();
}
