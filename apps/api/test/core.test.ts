import { cp, mkdtemp, mkdir, readdir, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { gunzipSync } from 'node:zlib';
import { PGlite } from '@electric-sql/pglite';
import { eq, sql } from 'drizzle-orm';
import { drizzle } from 'drizzle-orm/pglite';
import { migrate } from 'drizzle-orm/pglite/migrator';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { backupSchemas, BackupService } from '../src/core/backup/backup.service.js';
import { restore } from '../src/core/backup/dump.js';
import type { Database } from '../src/core/db/client.js';
import { auditLog, companyModules, jobState, sessions, users } from '../src/core/db/schema.js';
import { RegistryService } from '../src/core/registry/registry.service.js';
import { SchedulerService } from '../src/core/scheduler/scheduler.service.js';
import { MODULES } from '../src/modules/index.js';
import { applicationStages } from '../src/modules/career/db/schema.js';
import { seed } from '../src/seed/initial.js';
import { startApp } from './app.js';

let t: Awaited<ReturnType<typeof startApp>>;
type Client = Awaited<ReturnType<typeof t.login>>;
let me: Client, wife: Client, wifeId: string;
beforeAll(async () => {
  t = await startApp();
  ({ me, wife, wifeId } = await t.pair());
});
afterAll(() => t.close());

const freshDb = async () => {
  const db = drizzle(new PGlite(), { casing: 'snake_case' });
  await migrate(db, { migrationsFolder: fileURLToPath(new URL('../drizzle', import.meta.url)) });
  return db;
};

describe('modullar', () => {
  it('hüquq və vəziyyət cari user üçündür', async () => {
    expect((await me.get('/modules')).body).toEqual([
      { key: 'finance', name: 'Maliyyə', isEnabled: true, access: 'write' }, { key: 'clients', name: 'Müştərilər', isEnabled: true, access: 'write' },
      { key: 'career', name: 'Karyera', isEnabled: true, access: 'write' },
      { key: 'education', name: 'Təhsil', isEnabled: true, access: 'write' }, { key: 'assets', name: 'Əmlak', isEnabled: true, access: 'write' }, { key: 'goals', name: 'Hədəflər', isEnabled: true, access: 'write' }]);
    await me.patch(`/members/${wifeId}`, { modules: { career: 'none', goals: 'read' } });
    expect((await wife.get('/modules')).body.map((m: { access: string }) => m.access)).toEqual(['write', 'write', 'none', 'write', 'write', 'read']);
    expect((await wife.get('/career/stages')).status).toBe(403);
    expect((await wife.get('/goals')).status).toBe(200);
    expect((await wife.post('/goals/tasks', { title: 'x' })).status).toBe(403);
    expect((await wife.patch('/modules/goals', { isEnabled: false })).status).toBe(403);
  });

  it('söndürülən modul bağlanır, məlumatı və vəziyyəti təkrar açılışda qalır', async () => {
    const { id } = (await me.post('/assets/items', { name: 'Stol' })).body;
    expect((await me.patch('/modules/assets', { isEnabled: false })).status).toBe(204);
    expect((await me.get('/assets/items')).status).toBe(403);
    await t.app.get(RegistryService).sync();
    expect((await me.get('/modules')).body[4]).toMatchObject({ key: 'assets', isEnabled: false, access: 'none' });
    await me.patch('/modules/assets', { isEnabled: true });
    expect((await me.get('/assets/items')).body.items[0].id).toBe(id);
    expect((await me.patch('/modules/yoxdur', { isEnabled: true })).status).toBe(404);
    expect(await t.db.$count(applicationStages)).toBe(7);
    expect(await t.db.$count(companyModules)).toBe(6);
  });
});

it('şirkətin adını yalnız admin dəyişir', async () => {
  expect((await wife.patch('/company', { name: 'x' })).status).toBe(403);
  expect((await me.patch('/company', { name: '' })).status).toBe(400);
  expect((await me.patch('/company', { name: 'Yeni MMC' })).status).toBe(204);
  expect((await wife.get('/auth/me')).body.companyName).toBe('Yeni MMC');
});

it('tarixçə: yalnız admin, səhifələnir, başqasının şəxsi yazısı çıxmır', async () => {
  const own = (await wife.post('/finance/accounts', { name: 'Gizli hesab', type: 'cash', visibility: 'private' })).body.id;
  await wife.post('/finance/expenses', { amount: '3', description: 'gizli xərc', accountId: own });
  await me.post('/finance/accounts', { name: 'Mənim şəxsi', type: 'cash', visibility: 'private' });
  expect((await wife.get('/audit')).status).toBe(403);
  const all = (await me.get('/audit?limit=200')).body;
  expect(all.nextCursor).toBeNull();
  expect(JSON.stringify(all)).not.toMatch(/gizli/i);
  expect(JSON.stringify(all)).toContain('Mənim şəxsi');
  expect(all.items[0]).toEqual({
    id: expect.any(String), at: expect.any(String), user: 'Ayxan', moduleKey: 'finance', entity: 'account', entityId: expect.any(String),
    action: 'create', before: null, after: expect.anything(),
  });
  const seen: string[] = [];
  let cursor: string | null = '';
  do {
    const page: { items: { id: string }[]; nextCursor: string | null } = (await me.get(`/audit?limit=2${cursor && `&cursor=${cursor}`}`)).body;
    seen.push(...page.items.map((i) => i.id));
    cursor = page.nextCursor;
  } while (cursor);
  expect(seen).toEqual(all.items.map((i: { id: string }) => i.id));
  expect((await me.get('/audit?cursor=abc')).status).toBe(400);
});

describe('scheduler', () => {
  it('eyni iş eyni vaxtda bir dəfə gedir, vaxtı çatmayınca təkrarlanmır', async () => {
    const s = t.app.get(SchedulerService);
    let runs = 0;
    const job = { key: 'test.once', everyMinutes: 60, run: async () => { runs++; await new Promise((r) => setTimeout(r, 50)); } };
    expect((await Promise.all([s.runJob(job), s.runJob(job)])).sort()).toEqual([false, true]);
    expect(await s.runJob(job)).toBe(false);
    await t.db.update(jobState).set({ lastSuccessAt: new Date(Date.now() - 61 * 60_000) }).where(eq(jobState.jobKey, job.key));
    expect(await s.runJob(job)).toBe(true);
    expect(runs).toBe(2);
  });

  it('xəta serveri salmır, yazılır və növbəti dəfə yenidən cəhd olunur', async () => {
    const s = t.app.get(SchedulerService);
    let fail = true;
    const job = { key: 'test.fail', everyMinutes: 60, run: async () => { if (fail) throw new Error('alınmadı'); } };
    expect(await s.runJob(job)).toBe(true);
    const state = async () => (await t.db.select().from(jobState).where(eq(jobState.jobKey, job.key)))[0];
    expect(await state()).toMatchObject({ lastError: 'alınmadı', lastSuccessAt: null, lockedUntil: null });
    fail = false;
    expect(await s.runJob(job)).toBe(true);
    expect((await state())!.lastError).toBeNull();
    expect((await me.get('/health')).status).toBe(200);
  });

  it('kilid götürülübsə gözləyir, kilidin vaxtı keçibsə davam edir', async () => {
    const s = t.app.get(SchedulerService);
    const job = { key: 'test.lock', everyMinutes: 60, run: async () => {} };
    await t.db.insert(jobState).values({ jobKey: job.key, lockedUntil: new Date(Date.now() + 60_000) });
    expect(await s.runJob(job)).toBe(false);
    await t.db.update(jobState).set({ lockedUntil: new Date(Date.now() - 1000) }).where(eq(jobState.jobKey, job.key));
    expect(await s.runJob(job)).toBe(true);
  });

  it('tick bütün işləri işlədir', async () => {
    await t.app.get(SchedulerService).tick();
    const rows = await t.db.select().from(jobState);
    for (const key of ['finance.recurring', 'core.backup']) {
      expect(rows.find((r) => r.jobKey === key)).toMatchObject({ lastError: null, lastSuccessAt: expect.any(Date) });
    }
    expect(await readdir(t.backupDir)).toHaveLength(1);
  });
});

describe('backup', () => {
  it('sirlər yazılmır, son 8 fayl qalır, yad fayla toxunulmur', async () => {
    const backup = t.app.get(BackupService);
    await mkdir(t.backupDir, { recursive: true });
    const foreign = ['qeyd.txt', 'ayxanerp-kohne.json.gz'];
    for (const f of foreign) await writeFile(join(t.backupDir, f), 'x');
    for (let i = 1; i <= 9; i++) await writeFile(join(t.backupDir, `ayxanerp-2020-01-0${i}T00-00-00-000Z.json.gz`), 'x');
    const path = await backup.save();
    const files = await readdir(t.backupDir);
    expect(files).toEqual(expect.arrayContaining(foreign));
    expect(files.filter((f) => /^ayxanerp-2/.test(f))).toHaveLength(8);
    expect(files).toContain(path.split(/[\\/]/).at(-1));
    const content = gunzipSync(await readFile(path)).toString('utf8');
    expect(content).not.toMatch(/argon2|password_hash|token_hash|code_hash/);
    expect(Object.keys(JSON.parse(content).tables)).not.toContain('core.sessions');
  });

  it('boş bazaya tam bərpa olunur, dolu bazaya yox', async () => {
    await me.post('/finance/debts', { direction: 'payable', contact: 'Elçin', amount: '12.30' });
    await me.post('/finance/transfers', {
      fromAccountId: (await me.get('/finance/accounts')).body[0].id, toAccountId: (await me.get('/finance/accounts')).body[1].id, amount: '1.10',
    });
    await me.post('/finance/recurring', { name: 'İnternet', kind: 'expense', amount: '30', frequency: 'monthly', nextRunOn: '2027-01-31' });
    await me.put('/finance/budgets', { categoryId: null, amount: '100' });
    const app = (await me.post('/career/applications', { title: 'a', employerName: 'b', contact: { name: 'HR' } })).body.id;
    await me.post(`/career/applications/${app}/interviews`, { scheduledAt: new Date().toISOString(), type: 'phone' });
    await me.post('/career/templates', { name: 'x', language: 'az', content: 'sətir\n"dırnaq" \\ {ad}' });
    const goalId = (await me.post('/goals', { name: 'g', metric: 'manual', target: '5' })).body.id;
    await me.post('/goals/tasks', { title: 'x', goalId });
    // Alt kateqoriya anasından əvvəl yazılmış ola bilər.
    await t.db.execute(sql`INSERT INTO finance.categories (company_id, parent_id, kind, name, created_by)
      SELECT company_id, id, 'expense', 'Taksi', created_by FROM finance.categories WHERE name = 'Nəqliyyat'`);

    const data = await readFile(await t.app.get(BackupService).save());
    const target = await freshDb();
    const db = target as unknown as Database;
    const passwords = { ownerHash: 'sahib', lockedHash: 'bagli' };
    const count = await restore(db, backupSchemas(MODULES), data, passwords);
    const tables = JSON.parse(gunzipSync(data).toString('utf8')).tables as Record<string, string[]>;
    expect(count).toBe(Object.values(tables).flat().length);

    const skipped = ['core.users', 'core.sessions', 'core.job_state'];
    const names = (await target.execute<{ name: string }>(sql`SELECT table_schema || '.' || table_name AS name FROM information_schema.tables
      WHERE table_type = 'BASE TABLE' AND table_schema IN ('core','finance','clients','career','education','assets','goals')`)).rows.map((r) => r.name);
    expect(names.length).toBeGreaterThan(25);
    for (const name of names.filter((n) => !skipped.includes(n))) {
      const rows = async (from: typeof target) =>
        (await from.execute<{ r: string }>(sql.raw(`SELECT to_jsonb(t)::text AS r FROM ${name} t ORDER BY 1`))).rows;
      expect(await rows(target), name).toEqual(await rows(t.db));
    }
    const balances = sql`SELECT * FROM finance.v_account_balances ORDER BY account_id`;
    expect((await target.execute(balances)).rows).toEqual((await t.db.execute(balances)).rows);
    expect((await target.select().from(users)).map((u) => [u.login, u.passwordHash, u.mustChangePassword]).sort())
      .toEqual([['ayxan', 'sahib', true], ['uzv', 'bagli', true]]);
    expect(await target.$count(sessions)).toBe(0);

    // Sayğac davam edir: yeni yazı köhnə id ilə toqquşmur.
    const [last] = await target.select({ id: sql<string>`max(id)::text` }).from(auditLog);
    const [added] = await target.insert(auditLog).values({ actor: 'system', moduleKey: 'x', entity: 'x', entityId: 'x', action: 'x' }).returning();
    expect(added!.id).toBe(BigInt(last!.id) + 1n);
    await expect(restore(db, backupSchemas(MODULES), data, passwords)).rejects.toThrow('Baza boş deyil');
  });
});

it('mövcud bazada yeni modullar və mərhələlər ilk açılışda yazılır', async () => {
  // Köhnə baza: 0000 və 0001 işlənib, ilk məlumat var. 0002 onun üstünə gəlir, admin finance-ı söndürüb.
  const source = fileURLToPath(new URL('../drizzle', import.meta.url));
  const old = await mkdtemp(join(tmpdir(), 'ayxanerp-old-'));
  await cp(source, old, { recursive: true });
  const journal = JSON.parse(await readFile(join(old, 'meta', '_journal.json'), 'utf8')) as { entries: unknown[] };
  await writeFile(join(old, 'meta', '_journal.json'), JSON.stringify({ ...journal, entries: journal.entries.slice(0, 2) }));
  const db = drizzle(new PGlite(), { casing: 'snake_case' });
  await migrate(db, { migrationsFolder: old });
  await rm(old, { recursive: true, force: true });
  await seed(db, { login: 'ayxan', passwordHash: 'x' });
  await db.execute(sql`INSERT INTO finance.recurring (company_id, name, kind, account_id, amount, frequency, next_run_on, created_by)
    SELECT company_id, 'Maaş', 'income', id, 900, 'monthly', '2027-01-05', created_by FROM finance.accounts WHERE is_default`);
  await migrate(db, { migrationsFolder: source });
  expect((await db.execute(sql`SELECT name, anchor_day FROM finance.recurring`)).rows).toEqual([{ name: 'Maaş', anchor_day: null }]);
  await db.update(companyModules).set({ isEnabled: false });
  const real = t.app.get(RegistryService);
  const registry = new RegistryService(db as unknown as Database, null as never, MODULES);
  Object.assign(registry, { get: real.get });
  await registry.sync();
  await registry.sync();
  const rows = await db.select().from(companyModules).orderBy(companyModules.moduleKey);
  expect(rows.map((r) => [r.moduleKey, r.isEnabled])).toEqual([['assets', true], ['career', true], ['clients', true], ['education', true], ['finance', false], ['goals', true]]);
  expect(await db.$count(applicationStages)).toBe(7);
});

describe('veb', () => {
  it('statik fayl, FE ünvanı və /api 404', async () => {
    const dir = await mkdtemp(join(tmpdir(), 'ayxanerp-web-'));
    await mkdir(join(dir, 'assets'));
    await writeFile(join(dir, 'index.html'), '<title>ERP</title>');
    await writeFile(join(dir, 'assets', 'a.js'), 'let a');
    const web = await startApp(0, 'api', dir);
    try {
      const get = (p: string) => fetch(web.base + p);
      for (const p of ['/', '/finance?tab=debts', '/career/123']) {
        const r = await get(p);
        expect([r.status, await r.text(), r.headers.get('cache-control')], p).toEqual([200, '<title>ERP</title>', 'no-cache']);
      }
      const js = await get('/assets/a.js');
      expect([js.status, await js.text()]).toEqual([200, 'let a']);
      expect((await get('/assets/yox.js')).status).toBe(404);
      for (const p of ['/api/yoxdur', '/api']) {
        const r = await get(p);
        expect([r.status, r.headers.get('content-type')], p).toEqual([404, expect.stringContaining('application/json')]);
      }
      expect((await get('/api/health')).status).toBe(200);
      expect((await fetch(`${web.base}/finance`, { method: 'POST' })).status).toBe(404);
    } finally {
      await web.close();
      await rm(dir, { recursive: true, force: true });
    }
  });
});
