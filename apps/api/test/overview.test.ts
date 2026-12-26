import { afterAll, beforeAll, expect, it } from 'vitest';
import { addDays, dayIn } from '../src/core/dates.js';
import { startApp } from './app.js';

let t: Awaited<ReturnType<typeof startApp>>;
type Client = Awaited<ReturnType<typeof t.login>>;
let me: Client, wife: Client, wifeId: string, application: string;
const today = dayIn('Asia/Baku');
const types = async (c = me) => (await c.get('/overview/today')).body.map((i: { type: string }) => i.type);

beforeAll(async () => {
  t = await startApp();
  ({ me, wife, wifeId } = await t.pair());
});
afterAll(() => t.close());

it('boş gündə boş siyahıdır', async () => {
  expect((await me.get('/overview/today')).body).toEqual([]);
  expect((await t.client().get('/overview/today')).status).toBe(401);
});

it('ən vacibi yuxarıdadır, uzaq və bitmiş işlər çıxmır', async () => {
  // Qəsdən tərs sıra ilə yazılır.
  await me.post('/goals/tasks', { title: 'Tapşırıq', dueOn: today });
  await me.post('/goals/tasks', { title: 'Uzaq', dueOn: addDays(today, 1) });
  application = (await me.post('/career/applications', { title: 'RN', employerName: 'Azercell', nextActionOn: today })).body.id;
  await me.put('/finance/budgets', { categoryId: null, amount: '10' });
  await me.post('/finance/expenses', { amount: '10', description: 'tam limit' });
  expect(await types(), 'limitə bərabər xərc aşmaq deyil').not.toContain('budget_exceeded');
  await me.post('/finance/expenses', { amount: '0.01', description: 'aşdı' });
  const debt = (contact: string, dueOn: string) => me.post('/finance/debts', { direction: 'payable', contact, amount: '50', origin: 'existing', dueOn });
  await debt('Üç gün', addDays(today, 3));
  await debt('Dörd gün', addDays(today, 4));
  await me.post('/finance/recurring', { name: 'Maaş', kind: 'income', amount: '900', frequency: 'monthly', nextRunOn: today });
  await me.post('/finance/recurring', { name: 'Avto', kind: 'expense', amount: '9', frequency: 'monthly', nextRunOn: today, mode: 'auto' });
  await me.post(`/career/applications/${application}/interviews`, { scheduledAt: new Date(Date.now() + 60_000).toISOString(), type: 'phone' });
  await me.post(`/career/applications/${application}/interviews`, { scheduledAt: new Date(Date.now() + 72 * 3_600_000).toISOString(), type: 'phone' });
  await debt('Gecikən', addDays(today, -1));

  const items = (await me.get('/overview/today')).body;
  expect(items.map((i: { type: string; severity: string; link: string }) => [i.type, i.severity, i.link])).toEqual([
    ['debt_overdue', 'high', '/finance?tab=debts'], ['interview', 'high', `/career/${application}`],
    ['recurring_due', 'normal', '/finance?tab=recurring'], ['debt_due', 'normal', '/finance?tab=debts'],
    ['budget_exceeded', 'normal', '/finance?tab=budgets'], ['application_action', 'normal', `/career/${application}`],
    ['task_due', 'normal', '/goals'],
  ]);
  expect(Object.keys(items[0]).sort()).toEqual(['detail', 'link', 'severity', 'title', 'type']);
  expect(items[0].title).toBe('Gecikən: 50.00 AZN borcun var');
});

it('yalnız hüququ olan aktiv modullardan, başqasının şəxsi işi çıxmır', async () => {
  const shared = ['debt_overdue', 'recurring_due', 'debt_due', 'budget_exceeded'];
  expect(await types(wife)).toEqual(shared);
  await me.patch(`/members/${wifeId}`, { modules: { finance: 'read' } });
  expect(await types(wife)).toEqual(shared);
  await me.patch(`/members/${wifeId}`, { modules: { finance: 'none' } });
  expect(await types(wife)).toEqual([]);
  await me.patch('/modules/career', { isEnabled: false });
  expect(await types()).not.toContain('interview');
  await me.patch('/modules/career', { isEnabled: true });
  expect(await types()).toContain('interview');
});

it('dayandırılmış hədəfin tapşırığı çıxmır, siyahı 8 sətirdən uzun olmur', async () => {
  const goalId = (await me.post('/goals', { name: 'Köhnə', metric: 'manual', target: '5', status: 'dropped' })).body.id;
  await me.post('/goals/tasks', { title: 'Köhnə iş', goalId, dueOn: today });
  expect(JSON.stringify((await me.get('/overview/today')).body)).not.toContain('Köhnə');
  for (let i = 0; i < 5; i++) await me.post('/goals/tasks', { title: `İş ${i}`, dueOn: addDays(today, -i) });
  const items = (await me.get('/overview/today')).body;
  expect(items).toHaveLength(8);
  expect(items[0].type).toBe('debt_overdue');
});
