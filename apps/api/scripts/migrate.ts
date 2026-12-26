import 'reflect-metadata';
import { fileURLToPath } from 'node:url';
import { NestFactory } from '@nestjs/core';
import { migrate } from 'drizzle-orm/postgres-js/migrator';
import { AppModule } from '../src/app.module.js';
import { loadEnv } from '../src/core/config/env.js';
import { createDb } from '../src/core/db/client.js';
import { RegistryService } from '../src/core/registry/registry.service.js';

const { sql, db } = createDb(loadEnv(), 1);
try {
  await migrate(db, { migrationsFolder: fileURLToPath(new URL('../drizzle', import.meta.url)) });
} finally {
  await sql.end();
}
// Yeni modullar bazaya burada yazılır: Vercel-də BE açılanda yazmır.
const app = await NestFactory.createApplicationContext(AppModule, { logger: ['error'] });
await app.get(RegistryService).sync();
await app.close();
console.log('Migration tamamlandı');
