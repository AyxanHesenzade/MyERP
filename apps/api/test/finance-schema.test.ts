import { randomUUID } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { PGlite } from '@electric-sql/pglite';
import { sql } from 'drizzle-orm';
import { drizzle } from 'drizzle-orm/pglite';
import { migrate } from 'drizzle-orm/pglite/migrator';
import { beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { companies, contacts, memberships, users } from '../src/core/db/schema.js';
import { seed } from '../src/seed/initial.js';
import { accounts, debts, transactionEntries, transactions } from '../src/modules/finance/db/schema.js';

const db = drizzle(new PGlite(), { casing: 'snake_case' });
let companyId: string, userId: string, cash: string, card: string;

type Tx = Partial<typeof transactions.$inferInsert> & Pick<typeof transactions.$inferInsert, 'kind'>;
const add = (tx: Tx, entries: [account: string, amount: string][]) =>
  db.transaction(async (t) => {
    const [row] = await t.insert(transactions).values({
      companyId, createdBy: userId, channel: 'web', occurredAt: new Date(), description: 'test', ...tx,
    }).returning({ id: transactions.id });
    if (entries.length) {
      await t.insert(transactionEntries).values(
        entries.map(([accountId, amount]) => ({ companyId, transactionId: row!.id, accountId, amount })));
    }
    return row!.id;
  });
const balance = async (id: string) =>
  (await db.execute<{ balance: string }>(sql`select balance from finance.v_account_balances where account_id = ${id}`)).rows[0]!.balance;
const debt = async (direction: 'payable' | 'receivable', principal: string, extra = {}) => {
  const [c] = await db.insert(contacts).values({ companyId, name: 'Elçin', createdBy: userId }).returning();
  const [d] = await db.insert(debts).values({
    companyId, direction, contactId: c!.id, principal, openedOn: '2026-12-01', createdBy: userId, ...extra,
  }).returning();
  return d!.id;
};
const debtStatus = async (id: string) =>
  (await db.execute<{ remaining: string; status: string }>(
    sql`select remaining, status from finance.v_debt_status where debt_id = ${id}`)).rows[0];
const rejects = async (p: Promise<unknown>, text: string) => {
  const e = await p.then(() => null, (err: Error & { cause?: Error }) => err);
  expect(e, 'baza qəbul etməməli idi').not.toBeNull();
  expect(`${e!.message} ${e!.cause?.message}`).toContain(text);
};

beforeAll(async () => {
  await migrate(db, { migrationsFolder: fileURLToPath(new URL('../drizzle', import.meta.url)) });
  expect(await seed(db, { login: 'ayxan', passwordHash: 'x' })).toBe(true);
  userId = (await db.select().from(users))[0]!.id;
});

beforeEach(async () => {
  const [c] = await db.insert(companies).values({ name: randomUUID() }).returning();
  companyId = c!.id;
  await db.insert(memberships).values({ companyId, userId, role: 'admin' });
  const rows = await db.insert(accounts).values([
    { companyId, createdBy: userId, name: 'Nağd', type: 'cash', isDefault: true },
    { companyId, createdBy: userId, name: 'Kart', type: 'card' },
  ]).returning();
  cash = rows[0]!.id;
  card = rows[1]!.id;
});

describe('seed', () => {
  it('ikinci dəfə heç nə yazmır', async () => {
    const before = await db.$count(accounts);
    expect(await seed(db, { login: 'basqa', passwordHash: 'x' })).toBe(false);
    expect(await db.$count(accounts)).toBe(before);
    expect(await db.$count(users)).toBe(1);
  });
});

describe('qalıq', () => {
  it('ilk qalıq, xərc, gəlir və köçürmədən hesablanır', async () => {
    await add({ kind: 'opening' }, [[cash, '412.00']]);
    await add({ kind: 'expense' }, [[cash, '-6.10']]);
    await add({ kind: 'income' }, [[card, '800.20']]);
    await add({ kind: 'transfer' }, [[card, '-100'], [cash, '100']]);
    expect(await balance(cash)).toBe('505.90');
    expect(await balance(card)).toBe('700.20');
  });
  it('əməliyyatsız hesab 0-dır, ləğv edilən sayılmır', async () => {
    expect(await balance(cash)).toBe('0.00');
    const id = await add({ kind: 'expense' }, [[cash, '-6']]);
    await db.update(transactions).set({ voidedAt: new Date(), voidedBy: userId }).where(sql`id = ${id}`);
    expect(await balance(cash)).toBe('0.00');
  });
});

describe('səhv əməliyyat bazaya düşmür', () => {
  it.each<[string, Tx, () => [string, string][], string]>([
    ['entry-siz', { kind: 'expense' }, () => [], 'entry yoxdur'],
    ['müsbət xərc', { kind: 'expense' }, () => [[cash, '6']], 'səhvdir'],
    ['mənfi gəlir', { kind: 'income' }, () => [[cash, '-6']], 'səhvdir'],
    ['balanssız köçürmə', { kind: 'transfer' }, () => [[cash, '-10'], [card, '9']], 'səhvdir'],
    ['eyni hesaba köçürmə', { kind: 'transfer' }, () => [[cash, '-10'], [cash, '10']], 'səhvdir'],
    ['sıfır məbləğ', { kind: 'expense' }, () => [[cash, '0']], 'entries_amount_ck'],
    ['izahsız xərc', { kind: 'expense', description: '  ' }, () => [[cash, '-6']], 'transactions_description_ck'],
    ['borcsuz borc ödənişi', { kind: 'debt_out' }, () => [[cash, '-6']], 'transactions_debt_ck'],
  ])('%s', async (_name, tx, entries, text) => {
    await rejects(add(tx, entries()), text);
    expect(await balance(cash)).toBe('0.00');
  });

  it('ikinci ilk qalıq', async () => {
    await add({ kind: 'opening' }, [[cash, '10']]);
    await rejects(add({ kind: 'opening' }, [[cash, '20']]), 'artıq var');
  });
  it('eyni mesaj iki dəfə', async () => {
    await add({ kind: 'expense', idempotencyKey: 'tg:1' }, [[cash, '-6']]);
    await rejects(add({ kind: 'expense', idempotencyKey: 'tg:1' }, [[cash, '-6']]), 'transactions_idempotency_uq');
    expect(await balance(cash)).toBe('-6.00');
  });
  it('başqa şirkətin hesabı', async () => {
    const [other] = await db.insert(companies).values({ name: 'Başqa' }).returning();
    const [acc] = await db.insert(accounts).values(
      { companyId: other!.id, createdBy: userId, name: 'Nağd', type: 'cash' }).returning();
    await rejects(add({ kind: 'expense' }, [[acc!.id, '-6']]), 'entries_account_fk');
  });
});

describe('borc', () => {
  it('alınan borc hissə-hissə qaytarılır', async () => {
    const debtId = await debt('payable', '50');
    await add({ kind: 'debt_in', debtId }, [[cash, '50']]);
    expect(await debtStatus(debtId)).toEqual({ remaining: '50.00', status: 'open' });
    await add({ kind: 'debt_out', debtId }, [[cash, '-20']]);
    expect(await debtStatus(debtId)).toEqual({ remaining: '30.00', status: 'open' });
    await add({ kind: 'debt_out', debtId }, [[cash, '-30']]);
    expect(await debtStatus(debtId)).toEqual({ remaining: '0.00', status: 'closed' });
  });
  it('verilən borc qaytarılanda bağlanır', async () => {
    const debtId = await debt('receivable', '100');
    await add({ kind: 'debt_out', debtId }, [[cash, '-100']]);
    expect((await debtStatus(debtId))!.remaining).toBe('100.00');
    await add({ kind: 'debt_in', debtId }, [[cash, '100']]);
    expect((await debtStatus(debtId))!.status).toBe('closed');
  });
  it('nisyə ödənişi həm xərcdir, həm borcu azaldır', async () => {
    const debtId = await debt('payable', '600');
    await add({ kind: 'expense', debtId }, [[cash, '-200']]);
    expect((await debtStatus(debtId))!.remaining).toBe('400.00');
  });
  it('vaxtı keçən borc gecikmiş görünür', async () => {
    expect((await debtStatus(await debt('payable', '5', { dueOn: '2026-12-02' })))!.status).toBe('overdue');
  });
});

it('ay Bakı vaxtı ilə hesablanır', async () => {
  await add({ kind: 'expense', occurredAt: new Date('2026-12-31T21:00:00Z') }, [[cash, '-5']]);
  const { rows } = await db.execute<{ month: string; total: string }>(
    sql`select month::text, total from finance.v_monthly_totals where company_id = ${companyId}`);
  expect(rows).toEqual([{ month: '2027-01-01', total: '-5.00' }]);
});
