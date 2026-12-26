import { eq } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { auditLog, users } from '../src/core/db/schema.js';
import { ADMIN, PASSWORD, startApp } from './app.js';

let t: Awaited<ReturnType<typeof startApp>>;
let admin: Awaited<ReturnType<typeof t.login>>;
beforeAll(async () => { t = await startApp(); });
afterAll(() => t.close());

const addUser = async (login: string, role = 'user') => {
  const r = await admin.post('/members', { fullName: login, login, role });
  expect(r.status).toBe(201);
  return r.body as { id: string; temporaryPassword: string };
};

describe('giriş', () => {
  it('sessiyasız heç nə açılmır, health açıqdır', async () => {
    for (const p of ['/auth/me', '/members', '/finance/accounts']) expect((await t.client().get(p)).status).toBe(401);
    expect((await t.client('erp_sid=uydurma').get('/auth/me')).status).toBe(401);
    expect((await t.client().get('/health')).status).toBe(200);
  });

  it('cookie qorunur, müvəqqəti parol dəyişmədən iş görmək olmur', async () => {
    const r = await t.client().post('/auth/login', { login: ' AYXAN ', password: ADMIN.password });
    expect(r.status).toBe(200);
    expect(r.cookie).toMatch(/HttpOnly/i);
    expect(r.cookie).toMatch(/SameSite=Lax/i);
    expect(JSON.stringify(r.body)).not.toMatch(/hash|token|sessionId/i);
    const c = t.client(r.cookie!.split(';')[0]);
    const blocked = await c.get('/finance/accounts');
    expect([blocked.status, blocked.body.code]).toEqual([403, 'PASSWORD_CHANGE_REQUIRED']);
    const other = await t.login(ADMIN.login, ADMIN.password);
    expect((await c.post('/auth/password', { currentPassword: 'səhv', newPassword: PASSWORD })).status).toBe(400);
    expect((await c.post('/auth/password', { currentPassword: ADMIN.password, newPassword: 'qisa' })).status).toBe(400);
    expect((await c.post('/auth/password', { currentPassword: ADMIN.password, newPassword: PASSWORD })).status).toBe(204);
    expect((await c.get('/finance/accounts')).status).toBe(200);
    expect((await other.get('/auth/me')).status, 'qalan sessiyalar bağlanır').toBe(401);
    admin = c;
  });

  it('çıxışdan sonra cookie işləmir', async () => {
    const c = await t.login(ADMIN.login, PASSWORD);
    expect((await c.post('/auth/logout')).status).toBe(204);
    expect((await c.get('/auth/me')).status).toBe(401);
  });

  it('5 səhv paroldan sonra düzgün parol da müvəqqəti bağlanır', async () => {
    const u = await addUser('kilid');
    for (let i = 0; i < 5; i++) expect((await t.client().post('/auth/login', { login: 'kilid', password: 'x' })).status).toBe(401);
    expect((await t.client().post('/auth/login', { login: 'kilid', password: u.temporaryPassword })).status).toBe(401);
    await t.db.update(users).set({ lockedUntil: new Date(Date.now() - 1000) }).where(eq(users.login, 'kilid'));
    expect((await t.client().post('/auth/login', { login: 'kilid', password: u.temporaryPassword })).status).toBe(200);
  });
});

describe('userlər', () => {
  it('user başqa user yarada bilmir, login təkrarlanmır', async () => {
    const u = await addUser('adi');
    const c = await t.activate('adi', u.temporaryPassword);
    expect((await c.get('/members')).status).toBe(403);
    expect((await c.post('/members', { fullName: 'x', login: 'xxx' })).status).toBe(403);
    expect((await admin.post('/members', { fullName: 'x', login: 'ADI' })).status).toBe(409);
  });

  it('şöbə hüququ: none, read, write', async () => {
    const u = await addUser('huquq');
    const c = await t.activate('huquq', u.temporaryPassword);
    const expense = { amount: '1', description: 'test' };
    expect((await c.post('/finance/expenses', expense)).status).toBe(201);
    await admin.patch(`/members/${u.id}`, { modules: { finance: 'read' } });
    expect((await c.get('/finance/accounts')).status).toBe(200);
    expect((await c.post('/finance/expenses', expense)).status).toBe(403);
    await admin.patch(`/members/${u.id}`, { modules: { finance: 'none' } });
    expect((await c.get('/finance/accounts')).status).toBe(403);
    expect((await admin.patch(`/members/${u.id}`, { modules: { yoxdur: 'read' } })).status).toBe(400);
  });

  it('deaktiv user dərhal çıxarılır, parol sıfırlama sessiyanı bağlayır', async () => {
    const u = await addUser('gedən');
    const c = await t.activate('gedən', u.temporaryPassword);
    const reset = await admin.post(`/members/${u.id}/reset-password`);
    expect((await c.get('/auth/me')).status).toBe(401);
    const again = await t.login('gedən', reset.body.temporaryPassword);
    await admin.patch(`/members/${u.id}`, { disabled: true });
    expect((await again.get('/auth/me')).status).toBe(401);
    expect((await t.client().post('/auth/login', { login: 'gedən', password: reset.body.temporaryPassword })).status).toBe(401);
  });

  it('sistem sahibinə başqa admin toxuna bilmir', async () => {
    const u = await addUser('admin2', 'admin');
    const c = await t.activate('admin2', u.temporaryPassword);
    const owner = (await c.get('/members')).body.find((m: { login: string }) => m.login === ADMIN.login);
    expect((await c.patch(`/members/${owner.id}`, { disabled: true })).status).toBe(403);
    expect((await c.post(`/members/${owner.id}/reset-password`)).status).toBe(403);
  });

  it('parol audit-ə düşmür', async () => {
    const u = await addUser('audit');
    await admin.post(`/members/${u.id}/reset-password`);
    const rows = JSON.stringify(await t.db.select({ a: auditLog.after, b: auditLog.before }).from(auditLog));
    expect(rows).not.toContain(u.temporaryPassword);
    expect(rows).not.toMatch(/password|argon2/i);
  });
});
