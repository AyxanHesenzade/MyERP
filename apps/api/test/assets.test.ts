import { eq } from 'drizzle-orm';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { addDays, dayIn } from '../src/core/dates.js';
import { transactions } from '../src/modules/finance/db/schema.js';
import { startApp } from './app.js';

let t: Awaited<ReturnType<typeof startApp>>;
type Client = Awaited<ReturnType<typeof t.login>>;
let me: Client, wife: Client, wifeId: string, cash: string;
const today = dayIn('Asia/Baku');

beforeAll(async () => {
  t = await startApp();
  ({ me, wife, wifeId } = await t.pair());
});
afterAll(() => t.close());
beforeEach(async () => {
  cash = (await me.post('/finance/accounts', { name: 'Nağd', type: 'cash' })).body.id;
  await me.patch(`/finance/accounts/${cash}`, { isDefault: true });
});

const items = async (status = 'all', c = me) => (await c.get(`/assets/items?status=${status}`)).body;
const find = async (id: string, c = me) => (await items('all', c)).items.find((i: { id: string }) => i.id === id);
const history = async (c = me) => (await c.get(`/finance/transactions?accountId=${cash}`)).body.items;
const total = async (c = me) => Number((await items('owned', c)).totals.find((x: { currency: string }) => x.currency === 'AZN')?.value ?? 0);

describe('alış', () => {
  it('payFrom ilə əşya və xərc birlikdə yazılır', async () => {
    const before = await total();
    const r = await me.post('/assets/items', { name: 'Telefon', category: 'Texnika', purchasePrice: '600', purchasedOn: '2026-12-01', payFrom: cash });
    expect(r.status).toBe(201);
    expect(await find(r.body.id)).toEqual({
      id: r.body.id, name: 'Telefon', category: 'Texnika', purchasedOn: '2026-12-01', purchasePrice: '600.00', currentValue: '600.00',
      currency: 'AZN', visibility: 'shared', status: 'owned', closedOn: null, soldPrice: null, note: null,
    });
    const [tx] = await history();
    expect(tx).toMatchObject({ kind: 'expense', description: 'Alış: Telefon', occurredAt: '2026-12-01T08:00:00.000Z', entries: [{ amount: '-600.00' }] });
    const [row] = await t.db.select().from(transactions).where(eq(transactions.id, tx.id));
    expect(row).toMatchObject({ sourceModule: 'assets', sourceId: r.body.id });
    expect((await total()) - before).toBe(600);
  });

  it('payFrom yoxdursa, pula toxunmur; xəta olanda heç biri yazılmır', async () => {
    await me.post('/assets/items', { name: 'Divan', purchasePrice: '300' });
    expect(await history()).toEqual([]);
    const count = (await items()).items.length;
    const ghost = '00000000-0000-4000-8000-000000000000';
    expect((await me.post('/assets/items', { name: 'x', purchasePrice: '5', payFrom: ghost })).status).toBe(404);
    expect((await me.post('/assets/items', { name: 'x', payFrom: cash })).status).toBe(400);
    expect((await me.post('/assets/items', { name: 'x', purchasePrice: '5', payFrom: cash, purchasedOn: addDays(today, 2) })).status).toBe(400);
    expect((await items()).items).toHaveLength(count);
    expect(await history()).toEqual([]);
  });

  it('eyni açarla iki sorğu bir əşya və bir xərcdir', async () => {
    const send = () => me.post('/assets/items', { name: 'Masa', purchasePrice: '80', payFrom: cash }, { 'idempotency-key': `item-${cash}` });
    const [a, b] = await Promise.all([send(), send()]);
    expect(a.body.id).toBe(b.body.id);
    expect(await history()).toHaveLength(1);
  });

  it('hazırkı dəyər alış qiymətini əvəz edir, silinəndə geri qayıdır', async () => {
    const { id } = (await me.post('/assets/items', { name: 'Maşın', purchasePrice: '9000' })).body;
    await me.patch(`/assets/items/${id}`, { currentValue: '7500' });
    expect((await find(id)).currentValue).toBe('7500.00');
    await me.patch(`/assets/items/${id}`, { currentValue: null });
    expect((await find(id)).currentValue).toBe('9000.00');
    expect((await me.patch(`/assets/items/${id}`, { purchasePrice: '1' })).status).toBe(400);
    expect((await me.patch(`/assets/items/${id}`, {})).status).toBe(204);
  });
});

describe('satış', () => {
  it('gəlir yazır, iki dəfə satılmır, ümumi dəyərdən çıxır', async () => {
    const { id } = (await me.post('/assets/items', { name: 'Velosiped', purchasePrice: '200', note: 'göy' })).body;
    const before = await total();
    const replies = await Promise.all([1, 2].map(() => me.post(`/assets/items/${id}/sell`, { price: '150', note: 'Elçinə' })));
    expect(replies.map((r) => r.status).sort()).toEqual([200, 409]);
    expect(replies.find((r) => r.status === 200)!.body).toEqual({ balance: '150.00' });
    expect((await history()).map((x: { kind: string; description: string }) => [x.kind, x.description])).toEqual([['income', 'Satış: Velosiped']]);
    expect(await find(id)).toMatchObject({ status: 'sold', soldPrice: '150.00', closedOn: today, note: 'göy\nElçinə' });
    expect(before - (await total())).toBe(200);
    expect((await me.post(`/assets/items/${id}/dispose`)).status).toBe(409);
  });

  it('pul yazılmasa, əşya da satılmır', async () => {
    const usd = (await me.post('/finance/accounts', { name: 'USD', type: 'cash', currency: 'USD' })).body.id;
    const { id } = (await me.post('/assets/items', { name: 'Kamera', purchasePrice: '200' })).body;
    expect((await me.post(`/assets/items/${id}/sell`, { price: '150', accountId: usd })).status).toBe(400);
    expect((await find(id)).status).toBe('owned');
    expect((await me.post(`/assets/items/${id}/dispose`, { note: 'itdi' })).status).toBe(204);
    expect(await find(id)).toMatchObject({ status: 'disposed', soldPrice: null, note: 'itdi' });
    expect(await history()).toEqual([]);
  });
});

it('şəxsi əşya görünmür, ortaq hesabda adı açılmır', async () => {
  const before = await total();
  const { id } = (await wife.post('/assets/items', { name: 'Üzük', purchasePrice: '700', visibility: 'private', payFrom: cash })).body;
  expect(await find(id)).toBeUndefined();
  expect(await total()).toBe(before);
  expect(await find(id, wife)).toBeDefined();
  for (const r of [
    await me.patch(`/assets/items/${id}`, { name: 'x' }), await me.post(`/assets/items/${id}/sell`, { price: '1' }), await me.post(`/assets/items/${id}/dispose`),
  ]) expect(r.status).toBe(404);
  await wife.post(`/assets/items/${id}/sell`, { price: '650' });
  expect((await history()).map((x: { description: string }) => x.description)).toEqual(['Şəxsi satış', 'Şəxsi alış']);
  expect(JSON.stringify((await me.get('/audit?limit=200')).body)).not.toContain('Üzük');
  expect(JSON.stringify((await wife.get(`/finance/transactions?q=${encodeURIComponent('üzük')}`)).body.items)).toBe('[]');
});

it('finance hüququ olmadan pul hərəkəti olmur, əşya isə yazılır', async () => {
  await me.patch(`/members/${wifeId}`, { modules: { finance: 'read' } });
  expect((await wife.post('/assets/items', { name: 'x', purchasePrice: '5', payFrom: cash })).status).toBe(403);
  const r = await wife.post('/assets/items', { name: 'Kitab', purchasePrice: '5' });
  expect(r.status).toBe(201);
  expect((await wife.post(`/assets/items/${r.body.id}/sell`, { price: '5' })).status).toBe(403);
  await me.patch(`/members/${wifeId}`, { modules: { assets: 'read' } });
  expect((await wife.get('/assets/items')).status).toBe(200);
  expect((await wife.post('/assets/items', { name: 'x' })).status).toBe(403);
});
