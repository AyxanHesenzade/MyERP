import { afterAll, beforeAll, expect, it } from 'vitest';
import { addDays, dayIn, instantOf } from '../src/core/dates.js';
import { average } from '../src/modules/education/service/education.service.js';
import { startApp } from './app.js';

let t: Awaited<ReturnType<typeof startApp>>;
type Client = Awaited<ReturnType<typeof t.login>>;
let me: Client, wife: Client, wifeId: string, program: string, course: string;
const today = dayIn('Asia/Baku');

const ok = async (r: { status: number; body: any }, status = 201) => { expect(r.status, JSON.stringify(r.body)).toBe(status); return r.body; };
const detail = async () => (await me.get('/education')).body.flatMap((p: any) => p.courses).find((c: any) => c.id === course);
const lessons = async (from: string, to = from) => (await me.get(`/education/schedule?from=${from}&to=${to}`)).body;

beforeAll(async () => {
  t = await startApp();
  ({ me, wife, wifeId } = await t.pair());
  program = (await ok(await me.post('/education/programs', { level: 'phd', name: 'Biznes', school: 'Universitet', timezone: 'Europe/Istanbul' }))).id;
  // 2027-02-01 bazar ertəsidir.
  course = (await ok(await me.post('/education/courses', {
    programId: program, name: 'Metodologiya', startsOn: '2027-02-01', endsOn: '2027-02-28',
    slots: [{ weekday: 1, startsAt: '18:00', endsAt: '20:00' }, { weekday: 3, startsAt: '23:30', endsAt: '23:50' }],
  }))).id;
});
afterAll(() => t.close());

it('saat qurşağı düz çevrilir', () => {
  expect(instantOf('2027-02-01', '18:00', 'Europe/Istanbul').toISOString()).toBe('2027-02-01T15:00:00.000Z');
  expect(instantOf('2027-07-01', '10:00', 'Europe/Berlin').toISOString()).toBe('2027-07-01T08:00:00.000Z');
  expect(instantOf('2027-01-01', '10:00', 'Europe/Berlin').toISOString()).toBe('2027-01-01T09:00:00.000Z');
});

it('orta bal faizlə, faiz yoxdursa sadə hesablanır', () => {
  expect(average([])).toBeNull();
  expect(average([{ score: null, weight: '40' }])).toBeNull();
  expect(average([{ score: '70.00', weight: '40.00' }, { score: '90.00', weight: '60.00' }, { score: null, weight: '10' }])).toBe('82.00');
  expect(average([{ score: '70', weight: null }, { score: '75', weight: null }, { score: '75', weight: null }])).toBe('73.33');
});

it('həftəlik cədvəl semestr daxilində, şirkətin günü ilə', async () => {
  const [monday] = await lessons('2027-02-01');
  expect(monday).toMatchObject({ course: 'Metodologiya', startsAt: '2027-02-01T15:00:00.000Z', endsAt: '2027-02-01T17:00:00.000Z', cancelled: false, extra: false });
  expect(await lessons('2027-02-02')).toEqual([]);
  expect(await lessons('2027-02-03'), 'İstanbulda 23:30, Bakıda ertəsi gün 00:30').toEqual([]);
  expect(await lessons('2027-02-04')).toHaveLength(1);
  expect(await lessons('2027-01-25')).toEqual([]);
  expect(await lessons('2027-03-01')).toEqual([]);
  expect(await lessons('2027-02-01', '2027-02-28')).toHaveLength(8);
  for (const q of ['from=2027-02-05&to=2027-02-01', 'from=2027-01-01&to=2027-12-31', 'from=x&to=y']) {
    expect((await me.get(`/education/schedule?${q}`)).status, q).toBe(400);
  }
});

it('ləğv olunan və əlavə dərs', async () => {
  const url = `/education/courses/${course}/changes`;
  const { id } = await ok(await me.post(url, { kind: 'cancelled', onDay: '2027-02-08' }));
  expect((await me.post(url, { kind: 'cancelled', onDay: '2027-02-08' })).status).toBe(409);
  expect((await lessons('2027-02-08'))[0]).toMatchObject({ cancelled: true, changeId: id });
  await ok(await me.del(`/education/changes/${id}`), 204);
  expect((await lessons('2027-02-08'))[0].cancelled).toBe(false);
  await ok(await me.post(url, { kind: 'extra', onDay: '2027-02-09', startsAt: '10:00', endsAt: '11:00' }));
  expect((await lessons('2027-02-09'))[0]).toMatchObject({ extra: true, startsAt: '2027-02-09T07:00:00.000Z' });
  expect((await me.post(url, { kind: 'extra', onDay: '2027-02-09', startsAt: '11:00', endsAt: '10:00' })).status).toBe(400);
  expect((await me.post(url, { kind: 'extra', onDay: '2027-02-09' })).status).toBe(400);
});

it('imtahan, bal və xatırlatma', async () => {
  const add = async (body: object) => (await ok(await me.post(`/education/courses/${course}/works`, body))).id as string;
  const exam = await add({ kind: 'exam', title: 'Vize', dueOn: addDays(today, 7), startsAt: '18:00', weight: '40' });
  const far = await add({ kind: 'exam', title: 'Final', dueOn: addDays(today, 8), weight: '60' });
  const late = await add({ kind: 'assignment', title: 'Məqalə', dueOn: addDays(today, -1) });
  const remind = async () => (await me.get('/overview/today')).body.filter((i: any) => i.link.startsWith('/education')).map((i: any) => [i.type, i.title, i.severity]);
  expect(await remind()).toEqual([['exam', 'Metodologiya: Vize', 'normal'], ['assignment_due', 'Metodologiya: Məqalə', 'high']]);
  await ok(await me.patch(`/education/works/${late}`, { done: true }), 204);
  await ok(await me.patch(`/education/works/${exam}`, { score: '70' }), 204);
  expect(await remind()).toEqual([]);
  await ok(await me.patch(`/education/works/${far}`, { score: '90,5' }), 204);
  const c = await detail();
  expect(c.average).toBe('82.30');
  expect(c.works.find((w: any) => w.id === exam).at).toBe(instantOf(addDays(today, 7), '18:00', 'Europe/Istanbul').toISOString());
  for (const bad of [{ score: '101' }, { weight: '0' }, { startsAt: '25:00' }, { dueOn: null }]) {
    expect((await me.patch(`/education/works/${exam}`, bad)).status, JSON.stringify(bad)).toBe(400);
  }
  await ok(await me.del(`/education/works/${late}`), 204);
  expect((await detail()).works).toHaveLength(2);
});

it('fənnin düzəlişi cədvəli əvəz edir, bitən fənn cədvəldən çıxır', async () => {
  const url = `/education/courses/${course}`;
  await ok(await me.patch(url, { teacher: 'Müəllim', slots: [{ weekday: 2, startsAt: '09:00', endsAt: '10:00' }] }), 204);
  expect((await detail()).slots).toMatchObject([{ weekday: 2, startsAt: '09:00', endsAt: '10:00' }]);
  await ok(await me.patch(url, { note: 'qeyd' }), 204);
  expect((await detail()).slots).toHaveLength(1);
  for (const bad of [{ endsOn: '2027-01-01' }, { link: 'javascript:alert(1)' }, { slots: [{ weekday: 8, startsAt: '09:00', endsAt: '10:00' }] }]) {
    expect((await me.patch(url, bad)).status, JSON.stringify(bad)).toBe(400);
  }
  await ok(await me.patch(url, { status: 'finished', grade: 'AA' }), 204);
  expect(await lessons('2027-02-01', '2027-02-28')).toEqual([]);
  await ok(await me.patch(url, { status: 'active' }), 204);
  expect((await me.post('/education/programs', { level: 'phd', name: 'x', school: 'x', timezone: 'Mars/Base' })).status).toBe(400);
});

it('başqasının təhsili görünmür, admin olsa da', async () => {
  await me.patch(`/members/${wifeId}`, { role: 'admin' });
  const work = (await detail()).works[0].id;
  expect((await wife.get('/education')).body).toEqual([]);
  expect((await wife.get('/education/schedule?from=2027-02-01&to=2027-02-28')).body).toEqual([]);
  for (const r of [
    await wife.patch(`/education/programs/${program}`, { name: 'x' }), await wife.del(`/education/programs/${program}`),
    await wife.post('/education/courses', { programId: program, name: 'x' }), await wife.patch(`/education/courses/${course}`, { name: 'x' }),
    await wife.del(`/education/courses/${course}`), await wife.post(`/education/courses/${course}/changes`, { kind: 'cancelled', onDay: today }),
    await wife.post(`/education/courses/${course}/works`, { kind: 'exam', title: 'x' }), await wife.patch(`/education/works/${work}`, { score: '1' }),
    await wife.del(`/education/works/${work}`),
  ]) expect(r.status).toBe(404);
  expect((await wife.get('/audit?limit=200')).body.items.some((i: any) => i.moduleKey === 'education')).toBe(false);
  await me.patch(`/members/${wifeId}`, { modules: { education: 'none' } });
  expect((await wife.get('/education')).status).toBe(403);
});

it('fənn silinəndə hər şeyi silinir, fənni olan təhsil silinmir', async () => {
  expect((await me.del(`/education/programs/${program}`)).status).toBe(409);
  await ok(await me.del(`/education/courses/${course}`), 204);
  await ok(await me.del(`/education/programs/${program}`), 204);
  expect((await me.get('/education')).body).toEqual([]);
});
