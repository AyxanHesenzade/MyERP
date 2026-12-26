import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { ADMIN, startApp } from './app.js';

let t: Awaited<ReturnType<typeof startApp>>;
type Client = Awaited<ReturnType<typeof t.login>>;
let me: Client, wife: Client, cash: string, card: string;

beforeAll(async () => {
  t = await startApp();
  me = await t.activate(ADMIN.login, ADMIN.password);
  const u = await me.post('/members', { fullName: 'Üzv', login: 'uzv' });
  wife = await t.activate('uzv', u.body.temporaryPassword);
});
afterAll(() => t.close());

// Hər test öz hesabları ilə işləyir.
beforeEach(async () => {
  cash = (await me.post('/finance/accounts', { name: 'Nağd', type: 'cash' })).body.id;
  card = (await me.post('/finance/accounts', { name: 'Kart', type: 'card' })).body.id;
  await me.patch(`/finance/accounts/${cash}`, { isDefault: true });
});

const balance = async (id: string, c = me) =>
  (await c.get('/finance/accounts')).body.find((a: { id: string }) => a.id === id)?.balance;
const history = async (accountId: string, c = me, extra = '') =>
  (await c.get(`/finance/transactions?accountId=${accountId}${extra}`)).body.items;

describe('xərc və gəlir', () => {
  it('"6, taksi" standart hesabdan çıxır, olduğu kimi saxlanır', async () => {
    expect((await me.post(`/finance/accounts/${cash}/balance`, { actual: '412' })).body.balance).toBe('412.00');
    const r = await me.post('/finance/expenses', { amount: '6', description: 'taksi' });
    expect([r.status, r.body.balance]).toEqual([201, '406.00']);
    const [row] = await history(cash);
    expect(row).toMatchObject({ kind: 'expense', description: 'taksi', entries: [{ amount: '-6.00', account: 'Nağd', category: null }] });
    expect(Math.abs(Date.now() - Date.parse(row.occurredAt))).toBeLessThan(10_000);
  });

  it('vergül qəbul olunur, səhv məbləğ yox', async () => {
    expect((await me.post('/finance/expenses', { amount: '6,50', description: 'çay' })).body.balance).toBe('-6.50');
    for (const amount of ['0', '-6', 'altı', '6.555', '', 6, '1e3']) {
      expect((await me.post('/finance/expenses', { amount, description: 'x' })).status, String(amount)).toBe(400);
    }
    expect((await me.post('/finance/expenses', { amount: '6', description: '  ' })).status).toBe(400);
    expect((await me.post('/finance/expenses', { amount: '6', description: 'x', occurredAt: '2099-01-01T00:00:00Z' })).status).toBe(400);
    expect(await balance(cash)).toBe('-6.50');
  });

  it('eyni açarla iki sorğu bir dəfə yazılır', async () => {
    const send = () => me.post('/finance/expenses', { amount: '5', description: 'su' }, { 'idempotency-key': `key-${cash}` });
    const [a, b] = await Promise.all([send(), send()]);
    expect(a.body.id).toBe(b.body.id);
    expect(await balance(cash)).toBe('-5.00');
  });

  it('"Kartdan idi" hesabı dəyişir, ləğv qalığı qaytarır', async () => {
    const { id } = (await me.post('/finance/expenses', { amount: '6', description: 'taksi' })).body;
    expect((await me.patch(`/finance/transactions/${id}`, { accountId: card })).status).toBe(204);
    expect([await balance(cash), await balance(card)]).toEqual(['0.00', '-6.00']);
    expect((await me.post(`/finance/transactions/${id}/void`)).status).toBe(204);
    expect(await balance(card)).toBe('0.00');
    expect((await me.post(`/finance/transactions/${id}/void`)).status).toBe(400);
    expect(await history(card)).toEqual([]);
    expect(await history(card, me, '&includeVoided=true')).toHaveLength(1);
  });

  it('kateqoriya istəyə görədir, tipi uyğun olmalıdır', async () => {
    const list = (await me.get('/finance/categories')).body;
    const taxi = list.find((c: { name: string }) => c.name === 'Nəqliyyat').id;
    expect((await me.post('/finance/expenses', { amount: '1', description: 'x', categoryId: taxi })).status).toBe(201);
    expect((await me.post('/finance/incomes', { amount: '1', description: 'x', categoryId: taxi })).status).toBe(400);
  });
});

describe('köçürmə, qalıq, hesab', () => {
  it('köçürmə iki hesabı dəyişir, gəlir-xərc sayılmır', async () => {
    const month = new Date().toISOString().slice(0, 7);
    const before = (await me.get(`/finance/summary?month=${month}`)).body;
    expect((await me.post('/finance/transfers', { fromAccountId: card, toAccountId: cash, amount: '100' })).status).toBe(201);
    expect([await balance(card), await balance(cash)]).toEqual(['-100.00', '100.00']);
    expect((await me.get(`/finance/summary?month=${month}`)).body).toEqual(before);
    expect((await me.post('/finance/transfers', { fromAccountId: cash, toAccountId: cash, amount: '1' })).status).toBe(400);
  });

  it('valyuta fərqlidirsə, ikinci məbləğ istənir', async () => {
    const usd = (await me.post('/finance/accounts', { name: 'USD', type: 'cash', currency: 'USD' })).body.id;
    const body = { fromAccountId: cash, toAccountId: usd, amount: '170' };
    expect((await me.post('/finance/transfers', body)).status).toBe(400);
    expect((await me.post('/finance/transfers', { ...body, toAmount: '100' })).status).toBe(201);
    expect(await balance(usd)).toBe('100.00');
  });

  it('birinci qalıq opening, sonrakı fərq adjustment olur', async () => {
    await me.post(`/finance/accounts/${cash}/balance`, { actual: '47' });
    expect((await me.post(`/finance/accounts/${cash}/balance`, { actual: '40' })).body.balance).toBe('40.00');
    expect((await history(cash)).map((x: { kind: string }) => x.kind)).toEqual(['adjustment', 'opening']);
  });

  it('pullu və ya standart hesab arxivlənmir', async () => {
    await me.post(`/finance/accounts/${card}/balance`, { actual: '5' });
    expect((await me.patch(`/finance/accounts/${card}`, { archived: true })).status).toBe(400);
    expect((await me.patch(`/finance/accounts/${cash}`, { archived: true })).status).toBe(400);
    await me.post(`/finance/accounts/${card}/balance`, { actual: '0' });
    expect((await me.patch(`/finance/accounts/${card}`, { archived: true })).status).toBe(204);
    expect((await me.post('/finance/expenses', { amount: '1', description: 'x', accountId: card })).status).toBe(400);
    const ids = async (q = '') => (await me.get(`/finance/accounts${q}`)).body.map((a: { id: string }) => a.id);
    expect(await ids()).not.toContain(card);
    expect(await ids('?all=true')).toContain(card);
    expect((await me.patch(`/finance/accounts/${card}`, { archived: false })).status).toBe(204);
    expect(await ids()).toContain(card);
    await me.patch(`/finance/accounts/${card}`, { archived: true });
  });

  it('hesabat ayı və siyahı Bakı vaxtı ilədir, səhifələmə heç nə itirmir', async () => {
    for (const [d, occurredAt] of [['iyun', '2026-06-30T19:59:00Z'], ['iyul', '2026-06-30T20:01:00Z'], ['iyul2', '2026-06-30T20:01:00Z']]) {
      await me.post('/finance/expenses', { amount: '10', description: d, occurredAt });
    }
    const totals = async (m: string) => (await me.get(`/finance/summary?month=${m}`)).body.totals;
    expect(await totals('2026-06')).toEqual([{ currency: 'AZN', income: '0.00', expense: '10.00', net: '-10.00' }]);
    expect((await totals('2026-07'))[0].expense).toBe('20.00');
    expect(await history(cash, me, '&from=2026-07-01&to=2026-07-01')).toHaveLength(2);

    const seen: string[] = [];
    let cursor = '';
    do {
      const { items, nextCursor } = (await me.get(`/finance/transactions?accountId=${cash}&limit=1${cursor && `&cursor=${cursor}`}`)).body;
      seen.push(...items.map((i: { description: string }) => i.description));
      cursor = nextCursor;
    } while (cursor);
    expect(seen.sort()).toEqual(['iyul', 'iyul2', 'iyun']);
  });
});

describe('borc', () => {
  const debt = (id: string, c = me) => c.get('/finance/debts?all=true').then((r) => r.body.find((d: { id: string }) => d.id === id));

  it('al, hissə-hissə qaytar, artıq qaytarma', async () => {
    const r = await me.post('/finance/debts', { direction: 'payable', contact: 'Elçin', amount: '50' });
    expect(r.body.balance).toBe('50.00');
    const pay = `/finance/debts/${r.body.id}/payments`;
    expect((await me.post(pay, { amount: '20' })).body).toMatchObject({ remaining: '30.00', balance: '30.00' });
    expect((await me.post(pay, { amount: '30.01' })).status).toBe(400);
    expect((await me.post(pay)).body.remaining).toBe('0.00');
    expect((await debt(r.body.id)).status).toBe('closed');
    expect((await me.post(pay, { amount: '1' })).status).toBe(400);
  });

  it('eyni anda iki tam ödənişdən biri keçir', async () => {
    const { id } = (await me.post('/finance/debts', { direction: 'payable', contact: 'Elçin', amount: '50' })).body;
    const codes = (await Promise.all([1, 2].map(() => me.post(`/finance/debts/${id}/payments`, { amount: '50' })))).map((r) => r.status);
    expect(codes.sort()).toEqual([201, 400]);
    expect(await balance(cash)).toBe('0.00');
  });

  it('köhnə borc pula toxunmur, nisyə ödənişi xərcdir', async () => {
    const old = await me.post('/finance/debts', { direction: 'receivable', contact: 'Dost', amount: '100', origin: 'existing' });
    expect(old.body.balance).toBeNull();
    expect((await me.post(`/finance/debts/${old.body.id}/payments`)).body.balance).toBe('100.00');
    const phone = await me.post('/finance/debts', { direction: 'payable', contact: 'Mağaza', amount: '600', origin: 'credit', note: 'telefon' });
    await me.post(`/finance/debts/${phone.body.id}/payments`, { amount: '200' });
    expect((await history(cash))[0]).toMatchObject({ kind: 'expense', description: 'Nisyə: telefon' });
    expect((await debt(phone.body.id)).remaining).toBe('400.00');
  });

  it('səhv borc ləğv olunur, pul geri qayıdır', async () => {
    const { id } = (await me.post('/finance/debts', { direction: 'receivable', contact: 'Dost', amount: '30' })).body;
    const [origin] = await history(cash);
    expect((await me.post(`/finance/transactions/${origin.id}/void`)).status).toBe(400);
    const p = (await me.post(`/finance/debts/${id}/payments`, { amount: '10' })).body.id;
    expect((await me.post(`/finance/debts/${id}/cancel`)).status).toBe(400);
    await me.post(`/finance/transactions/${p}/void`);
    expect((await me.post(`/finance/debts/${id}/cancel`)).status).toBe(204);
    expect(await balance(cash)).toBe('0.00');
    expect(await debt(id)).toBeUndefined();
  });
});

describe('məxfilik', () => {
  it('şəxsi hesabı admin də görmür və işlədə bilmir', async () => {
    const own = (await wife.post('/finance/accounts', { name: 'Gizli', type: 'cash', visibility: 'private' })).body.id;
    const spent = (await wife.post('/finance/expenses', { amount: '15', description: 'hədiyyə', accountId: own })).body.id;
    expect(await balance(own, wife)).toBe('-15.00');
    expect(await balance(own)).toBeUndefined();
    expect(await history(own)).toEqual([]);
    expect(JSON.stringify((await me.get('/finance/transactions?limit=200')).body)).not.toContain('hədiyyə');
    expect((await me.post('/finance/expenses', { amount: '1', description: 'x', accountId: own })).status).toBe(404);
    expect((await me.post(`/finance/transactions/${spent}/void`)).status).toBe(404);
    expect((await me.patch(`/finance/accounts/${own}`, { name: 'x' })).status).toBe(404);
  });

  it('ortaq-şəxsi köçürmədə o biri tərəf yalnız ortaq hissəni görür', async () => {
    const own = (await wife.post('/finance/accounts', { name: 'Gizli', type: 'cash', visibility: 'private' })).body.id;
    await wife.post('/finance/transfers', { fromAccountId: cash, toAccountId: own, amount: '50', description: 'sirr' });
    const [row] = await history(cash);
    expect(row).toMatchObject({ hasPrivateSide: true, description: null, entries: [{ accountId: cash, amount: '-50.00' }] });
    expect(JSON.stringify(row)).not.toContain(own);
    expect((await history(cash, wife))[0].entries).toHaveLength(2);
  });

  it('şəxsi borcun adamı ortaq hesabda görünmür', async () => {
    const { id } = (await wife.post('/finance/debts', { direction: 'payable', contact: 'Gizli Adam', amount: '40', visibility: 'private' })).body;
    expect(await balance(cash)).toBe('40.00');
    expect((await history(cash))[0].debt).toBeNull();
    expect((await history(cash, wife))[0].debt.contact).toBe('Gizli Adam');
    expect((await me.get('/finance/debts?all=true')).body.some((d: { id: string }) => d.id === id)).toBe(false);
    expect((await me.post(`/finance/debts/${id}/payments`)).status).toBe(404);
  });
});
