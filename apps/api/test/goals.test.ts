import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { dayIn } from '../src/core/dates.js';
import { startApp } from './app.js';

let t: Awaited<ReturnType<typeof startApp>>;
type Client = Awaited<ReturnType<typeof t.login>>;
let me: Client, wife: Client, wifeId: string, cash: string, hidden: string;
const today = dayIn('Asia/Baku');

beforeAll(async () => {
  t = await startApp();
  ({ me, wife, wifeId } = await t.pair());
  cash = (await me.get('/finance/accounts')).body.find((a: { isDefault: boolean }) => a.isDefault).id;
  hidden = (await wife.post('/finance/accounts', { name: 'Gizli', type: 'savings', visibility: 'private' })).body.id;
});
afterAll(() => t.close());

const add = async (body: object, c = me): Promise<string> => {
  const r = await c.post('/goals', { name: 'Hədəf', target: '1000', metric: 'manual', ...body });
  expect(r.status, JSON.stringify(r.body)).toBe(201);
  return r.body.id;
};
const find = async (id: string, c = me) => (await c.get('/goals?status=all')).body.find((g: { id: string }) => g.id === id);
const tasks = async (c = me, state = 'all') => (await c.get(`/goals/tasks?state=${state}`)).body;

describe('hədəf rəqəmi', () => {
  it('qalıq, hesab və aylıq gəlir maliyyədən hesablanır', async () => {
    const ids = [await add({ metric: 'balance' }), await add({ metric: 'account', accountId: cash }), await add({ metric: 'monthly_income' })];
    const own = await add({ metric: 'balance', visibility: 'private' }, wife);
    await me.post(`/finance/accounts/${cash}/balance`, { actual: '100' });
    await me.post('/finance/incomes', { amount: '899.99', description: 'maaş', accountId: cash });
    await wife.post('/finance/incomes', { amount: '50', description: 'x', accountId: hidden });
    const now = async (c = me) => Promise.all(ids.map(async (id) => { const g = await find(id, c); return [g.current, g.percent]; }));
    expect(await now()).toEqual([['999.99', 99], ['999.99', 99], ['899.99', 89]]);
    expect(await now(wife), 'ortaq hədəfdə hamı eyni rəqəmi görür').toEqual(await now());
    expect(await find(own, wife)).toMatchObject({ current: '1049.99', percent: 100, currency: 'AZN' });
    expect(await find(own)).toBeUndefined();

    await me.patch(`/members/${wifeId}`, { modules: { finance: 'none' } });
    expect(await now(wife)).toEqual([[null, null], [null, null], [null, null]]);
    expect((await wife.post('/goals', { name: 'x', target: '1', metric: 'balance' })).status).toBe(403);
    expect((await wife.patch(`/goals/${ids[0]}`, { note: 'qeyd' })).status).toBe(204);
    await me.patch(`/members/${wifeId}`, { modules: { finance: 'write' } });
  });

  it('manual əl ilə dəyişir, qalanlarında current yazılmır', async () => {
    const id = await add({ current: '250', dueOn: '2027-06-01' });
    expect(await find(id)).toEqual({
      id, name: 'Hədəf', metric: 'manual', accountId: null, target: '1000.00', current: '250.00', percent: 25, currency: 'AZN',
      dueOn: '2027-06-01', status: 'active', visibility: 'shared', note: null,
    });
    await me.patch(`/goals/${id}`, { current: '1500', status: 'done' });
    expect(await find(id)).toMatchObject({ current: '1500.00', percent: 100, status: 'done' });
    expect((await me.get('/goals')).body.some((g: { id: string }) => g.id === id)).toBe(false);
    expect((await me.patch(`/goals/${id}`, { metric: 'balance', current: '5' })).status).toBe(400);
    expect((await me.patch(`/goals/${id}`, { metric: 'account' })).status).toBe(400);
    expect((await me.patch(`/goals/${id}`, { metric: 'account', accountId: cash })).status).toBe(204);
    expect((await me.patch(`/goals/${id}`, { metric: 'manual' })).status).toBe(204);
    expect(await find(id)).toMatchObject({ metric: 'manual', accountId: null, current: '0.00' });
    for (const bad of [{ target: '0' }, { metric: 'balance', current: '1' }, { metric: 'balance', accountId: cash }, { metric: 'account' }]) {
      expect((await me.post('/goals', { name: 'x', target: '5', metric: 'manual', ...bad })).status, JSON.stringify(bad)).toBe(400);
    }
  });
});

describe('məxfilik', () => {
  it('şəxsi hesab ortaq hədəflə açılmır', async () => {
    const body = { name: 'x', target: '5', metric: 'account', accountId: hidden };
    expect((await me.post('/goals', body)).status).toBe(404);
    expect((await wife.post('/goals', body)).status).toBe(400);
    const id = await add({ ...body, visibility: 'private' }, wife);
    expect((await wife.patch(`/goals/${id}`, { visibility: 'shared' })).status).toBe(400);
    expect((await me.patch(`/goals/${id}`, { name: 'x' })).status).toBe(404);
  });

  it('ortaq hədəfi yalnız yaradan şəxsi edir', async () => {
    const id = await add({ name: 'Ev' });
    expect((await wife.patch(`/goals/${id}`, { visibility: 'private' })).status).toBe(403);
    expect((await me.patch(`/goals/${id}`, { visibility: 'private', name: 'Sürpriz ev' })).status).toBe(204);
    expect(await find(id, wife)).toBeUndefined();
  });

  it('hədəfsiz tapşırıq yalnız sahibinindir, hədəfli olan hədəfin görünüşünü alır', async () => {
    const goalId = await add({ name: 'Səfər' });
    const secretGoal = await add({ name: 'Sirli', visibility: 'private' }, wife);
    const shared = (await wife.post('/goals/tasks', { title: 'Bilet al', goalId })).body.id;
    const own = (await wife.post('/goals/tasks', { title: 'Sirr iş', dueOn: today })).body.id;
    await wife.post('/goals/tasks', { title: 'Sirr addım', goalId: secretGoal });
    expect((await tasks()).map((x: { title: string }) => x.title)).toEqual(['Bilet al']);
    expect((await tasks())[0]).toEqual({ id: shared, goalId, goal: 'Səfər', title: 'Bilet al', dueOn: null, doneAt: null });
    expect((await me.patch(`/goals/tasks/${own}`, { done: true })).status).toBe(404);
    expect((await me.del(`/goals/tasks/${own}`)).status).toBe(404);
    expect((await me.post('/goals/tasks', { title: 'x', goalId: secretGoal })).status).toBe(404);
    expect((await me.patch(`/goals/tasks/${shared}`, { goalId: null })).status, 'başqasının ortaq tapşırığı').toBe(403);
    expect((await wife.patch(`/goals/tasks/${shared}`, { goalId: null })).status).toBe(204);
    expect(await tasks()).toEqual([]);
    const log = JSON.stringify((await me.get('/audit?limit=200')).body);
    for (const word of ['Sirr', 'Sirli']) expect(log).not.toContain(word);
  });

  it('tapşırıq bitir, geri açılır, silinir', async () => {
    const { id } = (await me.post('/goals/tasks', { title: 'Zəng' })).body;
    await me.patch(`/goals/tasks/${id}`, { done: true });
    expect((await tasks(me, 'done'))[0].doneAt).toBeTruthy();
    expect(await tasks(me, 'open')).toEqual([]);
    await me.patch(`/goals/tasks/${id}`, { done: false });
    expect(await tasks(me, 'open')).toHaveLength(1);
    expect((await me.del(`/goals/tasks/${id}`)).status).toBe(204);
    expect(await tasks()).toEqual([]);
  });
});
