import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { addDays, dayIn, showDay } from '../src/core/dates.js';
import { startApp } from './app.js';

let t: Awaited<ReturnType<typeof startApp>>;
type Client = Awaited<ReturnType<typeof t.login>>;
let me: Client, wife: Client, stage: Record<string, string>;
const today = dayIn('Asia/Baku');

beforeAll(async () => {
  t = await startApp();
  ({ me, wife } = await t.pair());
  stage = Object.fromEntries((await me.get('/career/stages')).body.map((s: { name: string; id: string }) => [s.name, s.id]));
});
afterAll(() => t.close());

const apply = async (extra = {}, c = me): Promise<string> => {
  const r = await c.post('/career/applications', { title: 'React Native', employerName: 'Azercell', ...extra });
  expect(r.status, JSON.stringify(r.body)).toBe(201);
  return r.body.id;
};
const get = async (id: string, c = me) => (await c.get(`/career/applications/${id}`)).body;
const soon = (hours: number) => new Date(Date.now() + hours * 3_600_000).toISOString();

describe('müraciət', () => {
  it('ilkin mərhələlər sırası ilə gəlir', async () => {
    expect((await me.get('/career/stages')).body.map((s: { name: string; category: string }) => [s.name, s.category])).toEqual([
      ['Hazırlanır', 'active'], ['Göndərildi', 'active'], ['Müsahibə', 'active'], ['Təklif', 'active'],
      ['Qəbul', 'won'], ['Rədd', 'lost'], ['Cavab yoxdur', 'lost']]);
  });

  it('standart dəyərlərlə yaranır, göndəriləndə tarixlər özü yazılır, bağlananda xatırlatma silinir', async () => {
    const id = await apply({ contact: { name: 'Leyla', phone: '050' }, nextActionOn: today });
    expect(await get(id)).toMatchObject({
      stage: { id: stage['Hazırlanır'], name: 'Hazırlanır', category: 'active' }, contractType: 'unknown', offeredSalary: null,
      currency: 'AZN', appliedOn: null, nextActionOn: today, contact: { name: 'Leyla', phone: '050', email: null },
      nextInterviewAt: null, interviews: [], events: [{ type: 'created' }],
    });
    expect((await me.patch(`/career/applications/${id}`, { stageId: stage['Göndərildi'] })).status).toBe(204);
    const sent = await get(id);
    expect(sent).toMatchObject({ appliedOn: today, nextActionOn: addDays(today, 5) });
    expect(sent.events[0]).toMatchObject({ type: 'stage', text: 'Hazırlanır → Göndərildi' });
    await me.patch(`/career/applications/${id}`, { stageId: stage['Göndərildi'], note: 'x', contact: { name: 'Leyla', email: 'l@a.az' } });
    expect(await get(id)).toMatchObject({ note: 'x', contact: { phone: '050', email: 'l@a.az' } });
    expect((await get(id)).events).toHaveLength(2);
    await me.patch(`/career/applications/${id}`, { stageId: stage['Rədd'], nextActionOn: addDays(today, 9) });
    expect(await get(id)).toMatchObject({ nextActionOn: null, appliedOn: today, contact: { name: 'Leyla' } });
    await me.patch(`/career/applications/${id}`, { contact: null });
    expect((await get(id)).contact).toBeNull();
  });

  it('verilən tarix saxlanır', async () => {
    const id = await apply({ stageId: stage['Göndərildi'], appliedOn: '2026-12-01', nextActionOn: '2027-01-15' });
    expect(await get(id)).toMatchObject({ appliedOn: '2026-12-01', nextActionOn: '2027-01-15' });
  });

  it('state süzgəci', async () => {
    const open = await apply(), closed = await apply({ stageId: stage['Qəbul'] });
    const ids = async (s: string) => (await me.get(`/career/applications${s}`)).body.map((a: { id: string }) => a.id);
    expect(await ids('')).toContain(open);
    expect(await ids('')).not.toContain(closed);
    expect(await ids('?state=closed')).toContain(closed);
    expect(await ids('?state=closed')).not.toContain(open);
    expect(await ids('?state=all')).toEqual(expect.arrayContaining([open, closed]));
  });

  it('səhv məlumat qəbul olunmur', async () => {
    for (const bad of [
      { url: 'javascript:alert(1)' }, { url: 'ftp://a.az' }, { url: 'hellojob' }, { offeredSalary: '-5' }, { contractType: 'x' },
      { stageId: '00000000-0000-4000-8000-000000000000' }, { title: ' ' }, { contact: { name: 'x', email: 'yox' } },
    ]) expect((await me.post('/career/applications', { title: 'a', employerName: 'b', ...bad })).status, JSON.stringify(bad)).toBe(400);
    await apply({ url: 'https://hellojob.az/vakansiya/1?a=b' });
  });
});

describe('müsahibə', () => {
  it('əlavə olunur, nəticə yazılanda yaxınlardan çıxır', async () => {
    const id = await apply({ title: 'Java' });
    await me.post(`/career/applications/${id}/interviews`, { scheduledAt: soon(-5), type: 'phone' });
    const at = soon(30);
    const r = await me.post(`/career/applications/${id}/interviews`, { scheduledAt: at, type: 'online', place: 'Meet' });
    expect(r.status).toBe(201);
    const upcoming = async () => (await me.get('/career/interviews/upcoming')).body.filter((i: { applicationId: string }) => i.applicationId === id);
    expect(await upcoming()).toEqual([{ id: r.body.id, applicationId: id, title: 'Java', employerName: 'Azercell', scheduledAt: at, type: 'online', place: 'Meet' }]);
    expect(Date.parse((await get(id)).nextInterviewAt)).toBe(Date.parse(at));
    expect((await me.patch(`/career/interviews/${r.body.id}`, { result: 'passed' })).status).toBe(204);
    expect(await upcoming()).toEqual([]);
    const full = await get(id);
    expect(full.nextInterviewAt).toBeNull();
    expect(full.interviews).toHaveLength(2);
    expect(full.interviews[1]).toMatchObject({ result: 'passed', type: 'online' });
    expect(full.events[0].text).toContain('keçdi');
    await me.patch(`/career/interviews/${r.body.id}`, { result: null });
    expect(await upcoming()).toHaveLength(1);
    await me.patch(`/career/applications/${id}`, { stageId: stage['Rədd'] });
    expect(await upcoming()).toEqual([]);
  });

  it('qeyd tarixçəyə düşür', async () => {
    const id = await apply();
    expect((await me.post(`/career/applications/${id}/notes`, { text: 'Zəng etdim' })).status).toBe(201);
    expect((await get(id)).events[0]).toMatchObject({ type: 'note', text: 'Zəng etdim' });
    expect((await me.post(`/career/applications/${id}/notes`, { text: '' })).status).toBe(400);
  });
});

describe('şablon', () => {
  it('yer tutucular doldurulur, tanınmayan qalır', async () => {
    const { id } = (await me.post('/career/templates', { name: 'Əsas', language: 'az', content: '{sirket}, {vezife}. {ad}, {tarix} {nese}' })).body;
    const applicationId = await apply({ employerName: 'A$& {ad}', title: 'Dev' });
    const r = await me.post(`/career/templates/${id}/render`, { applicationId });
    expect([r.status, r.body.text]).toEqual([200, `A$& {ad}, Dev. Ayxan, ${showDay(today)} {nese}`]);
    expect((await me.patch(`/career/templates/${id}`, { language: 'en' })).status).toBe(204);
    expect((await me.get('/career/templates')).body).toEqual([{ id, name: 'Əsas', language: 'en', content: '{sirket}, {vezife}. {ad}, {tarix} {nese}' }]);
    expect((await wife.post(`/career/templates/${id}/render`, { applicationId })).status).toBe(404);
    expect((await wife.del(`/career/templates/${id}`)).status).toBe(404);
    expect((await me.del(`/career/templates/${id}`)).status).toBe(204);
    expect((await me.get(`/career/templates/${id}`)).status).toBe(404);
  });
});

it('başqasının karyerası heç yerdə görünmür, admin də görmür', async () => {
  const id = await apply({ employerName: 'Gizli Şirkət', contact: { name: 'Gizli HR' }, nextActionOn: today }, wife);
  const iv = (await wife.post(`/career/applications/${id}/interviews`, { scheduledAt: soon(2), type: 'phone' })).body.id;
  await wife.post('/career/templates', { name: 'Gizli şablon', language: 'az', content: 'x' });
  for (const r of [
    await me.get(`/career/applications/${id}`), await me.patch(`/career/applications/${id}`, { title: 'x' }),
    await me.post(`/career/applications/${id}/notes`, { text: 'x' }), await me.patch(`/career/interviews/${iv}`, { result: 'failed' }),
    await me.post(`/career/applications/${id}/interviews`, { scheduledAt: soon(2), type: 'phone' }),
  ]) expect(r.status).toBe(404);
  for (const p of ['/career/applications?state=all', '/career/interviews/upcoming', '/career/templates', '/overview/today', '/audit?limit=200']) {
    expect(JSON.stringify((await me.get(p)).body), p).not.toContain('Gizli');
  }
});
