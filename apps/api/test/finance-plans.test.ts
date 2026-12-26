import { eq } from 'drizzle-orm';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { addDays, addMonths, dayIn, monthEnd, monthStart, nextDate, noonOf } from '../src/core/dates.js';
import { jobState, users } from '../src/core/db/schema.js';
import { SchedulerService } from '../src/core/scheduler/scheduler.service.js';
import { budgets, recurring, transactions } from '../src/modules/finance/db/schema.js';
import { startApp } from './app.js';

let t: Awaited<ReturnType<typeof startApp>>;
type Client = Awaited<ReturnType<typeof t.login>>;
let me: Client, wife: Client, cash: string, hidden: string;
const TZ = 'Asia/Baku';
const today = dayIn(TZ);

beforeAll(async () => {
  t = await startApp();
  ({ me, wife } = await t.pair());
  hidden = (await wife.post('/finance/accounts', { name: 'Gizli', type: 'cash', visibility: 'private' })).body.id;
});
afterAll(() => t.close());
beforeEach(async () => {
  await t.db.update(recurring).set({ isActive: false });
  cash = (await me.post('/finance/accounts', { name: 'Nağd', type: 'cash' })).body.id;
  await me.patch(`/finance/accounts/${cash}`, { isDefault: true });
});

const plan = (extra = {}, c = me) => c.post('/finance/recurring', {
  name: 'İnternet', kind: 'expense', amount: '30', frequency: 'monthly', nextRunOn: today, ...extra,
});
const find = async (id: string, c = me) => (await c.get('/finance/recurring')).body.find((r: { id: string }) => r.id === id);
const history = async (id: string, c = me) => (await c.get(`/finance/transactions?accountId=${id}&limit=200`)).body.items;
const runAuto = async () => {
  await t.db.update(jobState).set({ lastSuccessAt: null }).where(eq(jobState.jobKey, 'finance.recurring'));
  const s = t.app.get(SchedulerService);
  await s.runJob(s.jobs().find((j) => j.key === 'finance.recurring')!);
};

describe('tarix', () => {
  it('ayın 31-i fevralda son gün olur, martda yenə 31', () => {
    const days = ['2027-01-31'];
    for (let i = 0; i < 4; i++) days.push(nextDate(days.at(-1)!, 'monthly', 1, 31));
    expect(days).toEqual(['2027-01-31', '2027-02-28', '2027-03-31', '2027-04-30', '2027-05-31']);
    expect(nextDate('2027-02-28', 'yearly', 1, 29)).toBe('2028-02-29');
    expect(nextDate('2028-02-29', 'yearly', 1, 29)).toBe('2029-02-28');
    expect(nextDate('2026-12-28', 'weekly', 2)).toBe('2027-01-11');
    expect(addMonths('2026-11-30', 3)).toBe('2027-02-28');
    expect([monthStart('2028-02-11'), monthEnd('2028-02-11')]).toEqual(['2028-02-01', '2028-02-29']);
    expect(noonOf('2026-01-05', TZ).toISOString()).toBe('2026-01-05T08:00:00.000Z');
    expect(dayIn(TZ, new Date('2026-12-31T20:30:00Z'))).toBe('2027-01-01');
  });
});

describe('daimi ödəniş', () => {
  it('təsdiqdən sonra yazılır və növbəti aya keçir', async () => {
    const { id } = (await plan()).body;
    expect(await find(id)).toMatchObject({
      name: 'İnternet', accountId: cash, account: 'Nağd', categoryId: null, amount: '30.00', currency: 'AZN', interval: 1,
      endOn: null, mode: 'confirm', isActive: true, isDue: true,
    });
    const r = await me.post(`/finance/recurring/${id}/confirm`, { amount: '32,50' });
    expect([r.status, r.body.balance, r.body.nextRunOn]).toEqual([201, '-32.50', addMonths(today, 1)]);
    expect(await find(id)).toMatchObject({ isDue: false, amount: '30.00' });
    expect((await history(cash))[0]).toMatchObject({ id: r.body.id, description: 'İnternet', recurringId: id, kind: 'expense' });
    expect((await me.post(`/finance/recurring/${id}/confirm`)).status).toBe(400);
    expect((await me.post(`/finance/recurring/${id}/skip`)).status).toBe(400);
  });

  it('eyni anda iki təsdiqdən biri keçir', async () => {
    const { id } = (await plan()).body;
    const codes = (await Promise.all([1, 2].map(() => me.post(`/finance/recurring/${id}/confirm`)))).map((r) => r.status);
    expect(codes.sort()).toEqual([201, 400]);
    expect(await history(cash)).toHaveLength(1);
  });

  it('iki dövr buraxılıbsa, eyni açar yenə bir dəfə yazır, ötürmə də bir dövrdür', async () => {
    const { id } = (await plan({ frequency: 'weekly', nextRunOn: addDays(today, -21) })).body;
    const h = { 'idempotency-key': `confirm-${id}` };
    const [a, b] = [await me.post(`/finance/recurring/${id}/confirm`, {}, h), await me.post(`/finance/recurring/${id}/confirm`, {}, h)];
    expect(b.body).toEqual(a.body);
    expect((await find(id)).nextRunOn).toBe(addDays(today, -14));
    for (let i = 0; i < 2; i++) expect((await me.post(`/finance/recurring/${id}/skip`, {}, h)).status).toBe(204);
    expect((await find(id)).nextRunOn).toBe(addDays(today, -7));
    expect(await history(cash)).toHaveLength(1);
  });

  it('bitmə tarixindən sonra dayanır, keçmiş tarixi təkrar yazmır', async () => {
    const { id } = (await plan({ endOn: addDays(today, 5) })).body;
    await me.post(`/finance/recurring/${id}/confirm`);
    expect(await find(id)).toMatchObject({ isActive: false, isDue: false });
    expect((await me.patch(`/finance/recurring/${id}`, { isActive: true })).status).toBe(400);
    expect((await me.patch(`/finance/recurring/${id}`, { isActive: true, endOn: null, nextRunOn: today })).status).toBe(204);
    expect((await me.post(`/finance/recurring/${id}/confirm`)).status).toBe(409);
    expect((await me.post(`/finance/recurring/${id}/skip`)).status).toBe(204);
  });

  it('auto: buraxılmış hər dövr öz tarixi ilə yazılır, təkrar işləmə heç nə əlavə etmir', async () => {
    const [user] = await t.db.select().from(users).where(eq(users.login, 'ayxan'));
    const { id } = (await plan({ mode: 'auto', name: 'Kirayə', frequency: 'monthly' })).body;
    await t.db.update(recurring).set({ nextRunOn: '2026-01-31', anchorDay: 31, endOn: '2026-04-30', createdBy: user!.id })
      .where(eq(recurring.id, id));
    expect((await me.post(`/finance/recurring/${id}/confirm`)).status, 'autonu sistem yazır').toBe(400);
    expect((await find(id)).isDue).toBe(false);
    await runAuto();
    await runAuto();
    const rows = await history(cash);
    expect(rows.map((r: { occurredAt: string }) => dayIn(TZ, new Date(r.occurredAt)))).toEqual(['2026-04-30', '2026-03-31', '2026-02-28', '2026-01-31']);
    expect(rows[0]).toMatchObject({ channel: 'system', description: 'Kirayə', recurringId: id });
    expect((await find(id)).isActive).toBe(false);
    const log = (await me.get('/audit?limit=200')).body.items.filter((a: { entityId: string }) => a.entityId === rows[0].id);
    expect(log[0]).toMatchObject({ user: null, action: 'create' });
  });

  it('modul söndürülübsə, auto işləmir', async () => {
    const { id } = (await plan({ mode: 'auto' })).body;
    await me.patch('/modules/finance', { isEnabled: false });
    await runAuto();
    await me.patch('/modules/finance', { isEnabled: true });
    expect(await history(cash)).toEqual([]);
    await runAuto();
    expect(await history(cash)).toHaveLength(1);
    expect((await find(id)).nextRunOn).toBe(addMonths(today, 1));
  });

  it('PATCH yalnız göndərilən sahəni dəyişir, 31-i itirmir', async () => {
    const { id } = (await plan({ interval: 2 })).body;
    await t.db.update(recurring).set({ nextRunOn: '2027-02-28', anchorDay: 31, mode: 'auto' }).where(eq(recurring.id, id));
    expect((await me.patch(`/finance/recurring/${id}`, { name: 'Yeni', nextRunOn: '2027-02-28' })).status).toBe(204);
    const [row] = await t.db.select().from(recurring).where(eq(recurring.id, id));
    expect(row).toMatchObject({ name: 'Yeni', interval: 2, mode: 'auto', anchorDay: 31 });
    const categories = (await me.get('/finance/categories')).body;
    const food = categories.find((c: { name: string }) => c.name === 'Ərzaq').id;
    expect((await me.patch(`/finance/recurring/${id}`, { categoryId: food })).status).toBe(204);
    expect((await me.patch(`/finance/recurring/${id}`, { kind: 'income', categoryId: food })).status).toBe(400);
    expect((await me.patch(`/finance/recurring/${id}`, { kind: 'income' })).status).toBe(204);
    expect((await find(id)).categoryId).toBeNull();
    expect((await me.patch(`/finance/recurring/${id}`, {})).status).toBe(204);
  });

  it('dayandırılıb açılan plan keçmiş dövrləri yazmır', async () => {
    const { id } = (await plan({ mode: 'auto', frequency: 'weekly', nextRunOn: addDays(today, -20) })).body;
    await me.patch(`/finance/recurring/${id}`, { isActive: false });
    await me.patch(`/finance/recurring/${id}`, { isActive: true });
    expect((await find(id)).nextRunOn).toBe(addDays(today, 1));
  });

  it('səhv məlumat qəbul olunmur', async () => {
    for (const bad of [
      { amount: '0' }, { frequency: 'daily' }, { interval: 0 }, { nextRunOn: '2027-02-30' }, { nextRunOn: '2006-01-01' },
      { endOn: addDays(today, -1) }, { mode: 'x' }, { visibility: 'private' },
    ]) expect((await plan(bad)).status, JSON.stringify(bad)).toBe(400);
    expect((await plan({ accountId: hidden })).status).toBe(404);
  });

  it('aktiv planı olan hesab arxivlənmir', async () => {
    const card = (await me.post('/finance/accounts', { name: 'Kart', type: 'card' })).body.id;
    const { id } = (await plan({ accountId: card })).body;
    expect((await me.patch(`/finance/accounts/${card}`, { archived: true })).status).toBe(400);
    await me.patch(`/finance/recurring/${id}`, { isActive: false });
    expect((await me.patch(`/finance/accounts/${card}`, { archived: true })).status).toBe(204);
    expect((await me.patch(`/finance/recurring/${id}`, { isActive: true })).status).toBe(400);
  });

  it('şəxsi hesabın planı gizlidir, ortaq hesabdan ödənəndə adı açılmır', async () => {
    const { id } = (await plan({ name: 'Sirli abunə', accountId: hidden }, wife)).body;
    expect(await find(id)).toBeUndefined();
    for (const r of [
      await me.patch(`/finance/recurring/${id}`, { name: 'x' }), await me.post(`/finance/recurring/${id}/confirm`),
      await me.post(`/finance/recurring/${id}/skip`),
    ]) expect(r.status).toBe(404);
    expect((await wife.post(`/finance/recurring/${id}/confirm`, { accountId: cash })).status).toBe(201);
    expect((await history(cash))[0]).toMatchObject({ description: 'Şəxsi ödəniş', recurringId: null });
    expect((await history(cash, wife))[0].recurringId).toBe(id);
    expect(JSON.stringify((await me.get('/audit?limit=200')).body)).not.toContain('Sirli');
  });
});

describe('limit', () => {
  const spend = (amount: string, extra = {}, c = me) => c.post('/finance/expenses', { amount, description: 'x', accountId: cash, ...extra });
  const get = async (categoryId: string | null) => (await me.get('/finance/budgets')).body.find((b: { categoryId: string }) => b.categoryId === categoryId);

  it('ümumi limit hər ortaq xərci, kateqoriya limiti yalnız özünü sayır', async () => {
    const food = (await me.get('/finance/categories')).body.find((c: { name: string }) => c.name === 'Ərzaq').id;
    const all = await me.put('/finance/budgets', { categoryId: null, amount: '100' });
    expect([all.status, typeof all.body.id]).toEqual([200, 'string']);
    await me.put('/finance/budgets', { categoryId: food, amount: '50' });
    const start = (await get(null)).spent;
    await spend('10', { categoryId: food });
    await spend('5');
    await spend('99', { accountId: hidden }, wife);
    const voided = (await spend('7')).body.id;
    await me.post(`/finance/transactions/${voided}/void`);
    await spend('40', { categoryId: food, occurredAt: `${addDays(monthStart(today), -1)}T12:00:00Z` });
    expect(await get(food)).toMatchObject({ category: 'Ərzaq', amount: '50.00', currency: 'AZN', spent: '10.00' });
    expect(Number((await get(null)).spent) - Number(start)).toBe(15);
    const income = (await me.get('/finance/categories')).body.find((c: { name: string }) => c.name === 'Maaş').id;
    expect((await me.put('/finance/budgets', { categoryId: income, amount: '5' })).status).toBe(400);
  });

  it('il ortasında dəyişən limit keçmiş ayı saxlayır, silinən bu aydan bağlanır', async () => {
    const taxi = (await me.get('/finance/categories')).body.find((c: { name: string }) => c.name === 'Nəqliyyat').id;
    const first = (await me.put('/finance/budgets', { categoryId: taxi, amount: '50' })).body.id;
    expect((await me.put('/finance/budgets', { categoryId: taxi, amount: '60' })).body.id, 'eyni ayda eyni sətir').toBe(first);
    const oldStart = addMonths(monthStart(today), -3);
    await t.db.update(budgets).set({ validFrom: oldStart }).where(eq(budgets.id, first));
    const both = await Promise.all([70, 70].map((n) => me.put('/finance/budgets', { categoryId: taxi, amount: String(n) })));
    expect(both[0]!.body.id).toBe(both[1]!.body.id);
    const rows = await t.db.select().from(budgets).where(eq(budgets.categoryId, taxi)).orderBy(budgets.validFrom);
    expect(rows.map((r) => [r.amount, r.validFrom, r.validTo])).toEqual([
      ['60.00', oldStart, addDays(monthStart(today), -1)], ['70.00', monthStart(today), null]]);
    expect((await me.del(`/finance/budgets/${first}`)).status, 'bağlanmış limit silinmir').toBe(404);
    expect((await me.del(`/finance/budgets/${both[0]!.body.id}`)).status).toBe(204);
    expect(await get(taxi)).toBeUndefined();
    expect(await t.db.$count(budgets, eq(budgets.categoryId, taxi))).toBe(1);
  });
});

describe('ala bilərəm?', () => {
  it('qalıqdan ay sonuna qədər daimi xərc və borclar çıxılır, gəlir ayrıca göstərilir', async () => {
    const until = monthEnd(today);
    const before = (await me.get('/finance/can-afford?amount=1')).body;
    await me.post(`/finance/accounts/${cash}/balance`, { actual: '5000.10' });
    await plan({ name: 'Gecikən', amount: '40.05', nextRunOn: addMonths(monthStart(today), -1), endOn: monthStart(today) });
    await plan({ name: 'Maaş', kind: 'income', amount: '900', nextRunOn: until });
    await plan({ name: 'Gələn ay', amount: '77', nextRunOn: addDays(until, 1) });
    await me.post('/finance/debts', { direction: 'payable', contact: 'Elçin', amount: '100', origin: 'existing', dueOn: '2026-01-01' });
    await me.post('/finance/debts', { direction: 'payable', contact: 'Uzaq', amount: '100', origin: 'existing', dueOn: addDays(until, 1) });
    await me.post('/finance/debts', { direction: 'payable', contact: 'Tarixsiz', amount: '100', origin: 'existing' });
    await me.post('/finance/debts', { direction: 'receivable', contact: 'Dost', amount: '100', origin: 'existing', dueOn: until });
    await wife.post('/finance/debts', { direction: 'payable', contact: 'Gizli Adam', amount: '9', origin: 'existing', visibility: 'private', dueOn: until });
    const r = (await me.get('/finance/can-afford?amount=200')).body;
    const available = (Number(before.balance) + 5000.10 - 80.10 - 100).toFixed(2);
    expect(r).toMatchObject({
      reservedRecurring: '80.10', reservedDebts: '100.00', available, after: (Number(available) - 200).toFixed(2), until,
      canAfford: Number(available) >= 200, expectedIncome: '900.00',
    });
    expect(r.items).toEqual([
      { name: 'Elçin', amount: '100.00', dueOn: '2026-01-01', type: 'debt' },
      { name: 'Gecikən', amount: '40.05', dueOn: addMonths(monthStart(today), -1), type: 'recurring' },
      { name: 'Gecikən', amount: '40.05', dueOn: monthStart(today), type: 'recurring' },
    ].sort((a, b) => a.dueOn.localeCompare(b.dueOn)));
    expect((await me.get(`/finance/can-afford?amount=${available}`)).body).toMatchObject({ canAfford: true, after: '0.00' });
    expect((await me.get(`/finance/can-afford?amount=${(Number(available) + 0.01).toFixed(2)}`)).body).toMatchObject({ canAfford: false, after: '-0.01' });
    expect((await me.get('/finance/can-afford')).status).toBe(400);
  });
});

describe('axtarış və təkrar göndərmə', () => {
  const search = async (q: string, c = me) =>
    (await c.get(`/finance/transactions?accountId=${cash}&q=${encodeURIComponent(q)}`)).body.items.map((i: { description: string }) => i.description);

  it('izah və borcun adamı üzrə tapır, Azərbaycan hərfləri və % işarəsi düzgündür', async () => {
    await me.post('/finance/expenses', { amount: '1', description: 'İCARƏ haqqı' });
    await me.post('/finance/expenses', { amount: '1', description: '50% endirim' });
    await me.post('/finance/debts', { direction: 'payable', contact: 'Şahin', amount: '5' });
    expect(await search('icarə')).toEqual(['İCARƏ haqqı']);
    expect(await search('%')).toEqual(['50% endirim']);
    expect(await search('ŞAHİN')).toHaveLength(1);
    expect(await search('yoxdur')).toEqual([]);
  });

  it('gizli izah və gizli adam axtarışla tapılmır', async () => {
    await wife.post('/finance/transfers', { fromAccountId: cash, toAccountId: hidden, amount: '5', description: 'hədiyyə pulu' });
    await wife.post('/finance/debts', { direction: 'payable', contact: 'Məxfi', amount: '4', visibility: 'private' });
    for (const q of ['hədiyyə', 'məxfi']) {
      expect(await search(q), q).toEqual([]);
      expect(await search(q, wife), q).toHaveLength(1);
    }
  });

  it('borc ödənişi eyni açarla bir dəfə yazılır', async () => {
    const { id } = (await me.post('/finance/debts', { direction: 'payable', contact: 'Elçin', amount: '50' })).body;
    const pay = () => me.post(`/finance/debts/${id}/payments`, { amount: '50' }, { 'idempotency-key': `pay-${id}` });
    const [a, b] = [await pay(), await pay()];
    expect([a.status, b.status]).toEqual([201, 201]);
    expect(b.body).toEqual(a.body);
    expect(await t.db.$count(transactions, eq(transactions.debtId, id))).toBe(2);
  });
});
