import 'reflect-metadata';
import { randomUUID } from 'node:crypto';
import { rm } from 'node:fs/promises';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { PGlite } from '@electric-sql/pglite';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { Test } from '@nestjs/testing';
import { hash } from '@node-rs/argon2';
import { drizzle } from 'drizzle-orm/pglite';
import { migrate } from 'drizzle-orm/pglite/migrator';
import { AppModule } from '../src/app.module.js';
import { BACKUP_DIR } from '../src/core/backup/backup.service.js';
import { DB, DbModule } from '../src/core/db/db.module.js';
import { RegistryService } from '../src/core/registry/registry.service.js';
import { serveWeb } from '../src/core/web/web.js';
import { Global, Module } from '@nestjs/common';
import { seed } from '../src/seed/initial.js';

export const ADMIN = { login: 'ayxan', password: 'ilk-parol-123' };
export const PASSWORD = 'yeni-parol-123';

export interface Reply { status: number; body: any; cookie?: string }

/** Real HTTP server, yaddaşda real Postgres (PGlite). Supabase-ə toxunmur. */
export async function startApp(port = 0, prefix = '', webDist?: string) {
  const db = drizzle(new PGlite(), { casing: 'snake_case' });
  await migrate(db, { migrationsFolder: fileURLToPath(new URL('../drizzle', import.meta.url)) });
  await seed(db, { login: ADMIN.login, passwordHash: await hash(ADMIN.password) });

  @Global()
  @Module({ providers: [{ provide: DB, useValue: db }], exports: [DB] })
  class TestDbModule {}

  const backupDir = join(tmpdir(), `ayxanerp-test-${randomUUID()}`);
  const ref = await Test.createTestingModule({ imports: [AppModule] }).overrideModule(DbModule).useModule(TestDbModule)
    .overrideProvider(BACKUP_DIR).useValue(backupDir).compile();
  const app = ref.createNestApplication<NestExpressApplication>({ logger: ['error'] });
  if (prefix) app.setGlobalPrefix(prefix);
  if (webDist) serveWeb(app, webDist);
  await app.get(RegistryService).sync();
  await app.listen(port, '127.0.0.1');
  const base = `http://127.0.0.1:${(app.getHttpServer().address() as AddressInfo).port}`;

  const root = prefix ? `/${prefix}` : '';
  const client = (cookie = '') => {
    const call = async (method: string, path: string, body?: unknown, headers: Record<string, string> = {}): Promise<Reply> => {
      const res = await fetch(base + root + path, {
        method, headers: { cookie, ...(body === undefined ? {} : { 'content-type': 'application/json' }), ...headers },
        body: body === undefined ? undefined : JSON.stringify(body),
      });
      const text = await res.text();
      return { status: res.status, body: text ? JSON.parse(text) : null, cookie: res.headers.get('set-cookie') ?? undefined };
    };
    return {
      get: (p: string) => call('GET', p),
      post: (p: string, b: unknown = {}, h?: Record<string, string>) => call('POST', p, b, h),
      patch: (p: string, b: unknown) => call('PATCH', p, b),
      put: (p: string, b: unknown) => call('PUT', p, b),
      del: (p: string) => call('DELETE', p),
    };
  };
  const login = async (l: string, password: string) => {
    const r = await client().post('/auth/login', { login: l, password });
    if (r.status !== 200) throw new Error(`login ${r.status}`);
    return client(r.cookie!.split(';')[0]);
  };
  /** Login edib müvəqqəti parolu dəyişir. */
  const activate = async (l: string, temporary: string) => {
    const c = await login(l, temporary);
    const r = await c.post('/auth/password', { currentPassword: temporary, newPassword: PASSWORD });
    if (r.status !== 204) throw new Error(`password ${r.status}`);
    return c;
  };
  /** Admin və adi üzv, ikisi də aktiv. */
  const pair = async () => {
    const me = await activate(ADMIN.login, ADMIN.password);
    const u = await me.post('/members', { fullName: 'Üzv', login: 'uzv' });
    return { me, wife: await activate('uzv', u.body.temporaryPassword), wifeId: u.body.id as string };
  };
  const close = async () => { await app.close(); await rm(backupDir, { recursive: true, force: true }); };
  return { app, base, db, backupDir, client, login, activate, pair, close };
}
