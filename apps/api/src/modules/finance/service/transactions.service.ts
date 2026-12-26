import { BadRequestException, ConflictException, Inject, Injectable, NotFoundException } from '@nestjs/common';
import { and, asc, desc, eq, exists, inArray, isNull, lt, notExists, or, sql, type SQL } from 'drizzle-orm';
import { audit } from '../../../core/audit/audit.js';
import type { Ctx, Scope } from '../../../core/auth/context.js';
import type { Database, Tx } from '../../../core/db/client.js';
import { DB } from '../../../core/db/db.module.js';
import { contacts } from '../../../core/db/schema.js';
import {
  accountBalances, accounts, categories, debts, recurring, transactionEntries as entries, transactions, type TransactionKind,
} from '../db/schema.js';
import { AccountsService, visibleAccount, type Account } from './accounts.service.js';
import { fromCents, negate, toCents } from '../../../core/money.js';

export interface Meta { channel: 'web' | 'telegram' | 'system'; idempotencyKey?: string }
export interface SimpleInput {
  amount: string; description: string; accountId?: string; categoryId?: string | null; occurredAt?: Date;
}
/** Əməliyyatın haradan gəldiyi: daimi ödənişin bir günü və ya başqa modulun yazısı. */
interface Origin { recurring?: { id: string; dueOn: string }; source?: { module: string; id: string } }
export interface ListInput {
  from?: string; to?: string; accountId?: string; kind?: TransactionKind; includeVoided: boolean;
  q?: string; limit: number; cursor?: { at: Date; id: string };
}
interface Draft extends Origin {
  kind: TransactionKind; description?: string; occurredAt?: Date; debtId?: string;
  entries: { account: Account; amount: string; categoryId?: string | null }[];
}

const scopedKey = (ctx: Scope, meta: Meta) => (meta.idempotencyKey ? `${meta.channel}:${ctx.userId}:${meta.idempotencyKey}` : null);

/** Axtarışda "İcarə", "icarə" və "ICARƏ" eynidir. Bazanın `lower()`-i Azərbaycan hərflərini tanımaya bilər. */
const UPPER = 'İIıƏÖÜĞŞÇ', LOWER = 'iiiəöüğşç';
const plain = (value: SQL | string) => sql`lower(translate(${value}, ${UPPER}, ${LOWER}))`;

@Injectable()
export class TransactionsService {
  constructor(
    @Inject(DB) private readonly db: Database,
    @Inject(AccountsService) private readonly accounts: AccountsService,
  ) {}

  async addSimple(ctx: Ctx, kind: 'income' | 'expense', input: SimpleInput, meta: Meta) {
    return this.db.transaction((tx) => this.record(tx, ctx, kind, input, meta));
  }

  /** Başqa servis öz transaction-ında xərc və ya gəlir yazmaq üçün bunu çağırır. */
  async record(tx: Tx, ctx: Scope, kind: 'income' | 'expense', input: SimpleInput & Origin, meta: Meta) {
    const account = await this.accounts.require(tx, ctx, input.accountId);
    if (input.categoryId) await this.checkCategory(tx, ctx, input.categoryId, kind);
    return this.write(tx, ctx, {
      kind, description: input.description, occurredAt: input.occurredAt, recurring: input.recurring, source: input.source,
      entries: [{ account, amount: kind === 'expense' ? negate(input.amount) : input.amount, categoryId: input.categoryId }],
    }, meta);
  }

  /** Başqa modulun yazılarına bağlı, ləğv olunmamış əməliyyatlar. Userin görmədiyi hesab sayılmır. */
  bySource(ctx: Ctx, module: string, ids: string[]) {
    if (!ids.length) return Promise.resolve([]);
    return this.db.select({
      id: transactions.id, sourceId: transactions.sourceId, occurredAt: transactions.occurredAt, amount: entries.amount,
      currency: accounts.currency, account: accounts.name,
    }).from(transactions).innerJoin(entries, eq(entries.transactionId, transactions.id)).innerJoin(accounts, eq(accounts.id, entries.accountId))
      .where(and(
        eq(transactions.companyId, ctx.companyId), eq(transactions.sourceModule, module), inArray(transactions.sourceId, ids),
        isNull(transactions.voidedAt), visibleAccount(ctx)))
      .orderBy(desc(transactions.occurredAt));
  }

  /** Görünüşdən asılı olmayaraq, bu yazıya bağlı əməliyyat olubmu. */
  async hasSource(tx: Tx, ctx: Scope, module: string, id: string) {
    return (await tx.$count(transactions, and(
      eq(transactions.companyId, ctx.companyId), eq(transactions.sourceModule, module), eq(transactions.sourceId, id)))) > 0;
  }

  /** Eyni açarla təkrar gələn əməl: əvvəlki nəticə qaytarılır. Əsas sətir kilidlənəndən sonra çağırılır. */
  async replay(tx: Tx, ctx: Scope, meta: Meta, same: (old: typeof transactions.$inferSelect) => boolean) {
    const key = scopedKey(ctx, meta);
    if (!key) return null;
    const [old] = await tx.select().from(transactions)
      .where(and(eq(transactions.companyId, ctx.companyId), eq(transactions.idempotencyKey, key)));
    if (!old) return null;
    if (!same(old)) throw new ConflictException('Bu açar başqa əməliyyatda işlənib');
    const [line] = await tx.select({ accountId: entries.accountId }).from(entries).where(eq(entries.transactionId, old.id)).limit(1);
    return { id: old.id, balance: await this.balance(tx, line!.accountId) };
  }

  async transfer(ctx: Ctx, input: {
    fromAccountId: string; toAccountId: string; amount: string; toAmount?: string; description?: string; occurredAt?: Date;
  }, meta: Meta) {
    if (input.fromAccountId === input.toAccountId) throw new BadRequestException('Eyni hesaba köçürmək olmaz');
    return this.db.transaction(async (tx) => {
      const from = await this.accounts.require(tx, ctx, input.fromAccountId);
      const to = await this.accounts.require(tx, ctx, input.toAccountId);
      const sameCurrency = from.currency === to.currency;
      if (sameCurrency && input.toAmount && toCents(input.toAmount) !== toCents(input.amount)) {
        throw new BadRequestException('Eyni valyutada iki tərəfin məbləği eyni olmalıdır');
      }
      if (!sameCurrency && !input.toAmount) throw new BadRequestException('Valyutalar fərqlidir, qəbul edilən məbləği yaz');
      return this.write(tx, ctx, {
        kind: 'transfer', description: input.description, occurredAt: input.occurredAt,
        entries: [{ account: from, amount: negate(input.amount) }, { account: to, amount: input.toAmount ?? input.amount }],
      }, meta);
    });
  }

  /** Hesabda faktiki nə qədər pul olduğunu qəbul edir, fərqi yazır. Hesab boşdursa, bu, ilk qalıqdır. */
  async setBalance(ctx: Ctx, accountId: string, actual: string, meta: Meta) {
    return this.db.transaction(async (tx) => {
      const account = await this.accounts.require(tx, ctx, accountId, { lock: true });
      const [used] = await tx.select({ id: entries.id }).from(entries).where(eq(entries.accountId, accountId)).limit(1);
      const [current] = await tx.select().from(accountBalances).where(eq(accountBalances.accountId, accountId));
      const diff = toCents(actual) - toCents(current!.balance);
      if (diff === 0n) return { id: null, balance: current!.balance };
      return this.write(tx, ctx, {
        kind: used ? 'adjustment' : 'opening', entries: [{ account, amount: fromCents(diff) }],
      }, meta);
    });
  }

  /** Bütün əməliyyatlar buradan yazılır. Çağıran hesabları `accounts.require` ilə yoxlamış olmalıdır. */
  async write(tx: Tx, ctx: Scope, draft: Draft, meta: Meta) {
    const occurredAt = draft.occurredAt ?? new Date();
    if (occurredAt.getTime() > Date.now() + 60_000) throw new BadRequestException('Gələcək tarix olmaz');
    const idempotencyKey = scopedKey(ctx, meta);
    const account = draft.entries[0]!.account;

    const [row] = await tx.insert(transactions).values({
      companyId: ctx.companyId, createdBy: ctx.userId, kind: draft.kind, description: draft.description?.trim() || null,
      occurredAt, debtId: draft.debtId, channel: meta.channel, idempotencyKey,
      recurringId: draft.recurring?.id, recurringDueOn: draft.recurring?.dueOn,
      sourceModule: draft.source?.module, sourceId: draft.source?.id,
    }).onConflictDoNothing({ target: [transactions.companyId, transactions.idempotencyKey] }).returning();

    if (!row) {
      const [old] = await tx.select().from(transactions)
        .where(and(eq(transactions.companyId, ctx.companyId), eq(transactions.idempotencyKey, idempotencyKey!)));
      if (old!.kind !== draft.kind) throw new ConflictException('Bu açar başqa əməliyyatda işlənib');
      return { id: old!.id, balance: await this.balance(tx, account.id) };
    }
    await tx.insert(entries).values(draft.entries.map((e) => ({
      companyId: ctx.companyId, transactionId: row.id, accountId: e.account.id, amount: e.amount, categoryId: e.categoryId,
    })));
    await audit(tx, ctx, {
      moduleKey: 'finance', entity: 'transaction', entityId: row.id, action: 'create',
      after: {
        kind: draft.kind, description: row.description, occurredAt,
        entries: draft.entries.map((e) => ({ accountId: e.account.id, amount: e.amount })),
      },
      privateToUserId: draft.entries.find((e) => e.account.ownerUserId)?.account.ownerUserId,
    });
    return { id: row.id, balance: await this.balance(tx, account.id) };
  }

  /** Məbləğ dəyişmir: onun üçün ləğv edib yenisi yazılır. */
  async update(ctx: Ctx, id: string, input: {
    description?: string; accountId?: string; categoryId?: string | null; occurredAt?: Date;
  }) {
    await this.db.transaction(async (tx) => {
      const { row, lines, owner } = await this.editable(tx, ctx, id);
      const simple = row.kind === 'income' || row.kind === 'expense';
      if (!simple && (input.accountId || input.categoryId !== undefined)) {
        throw new BadRequestException('Hesab və kateqoriya yalnız xərc və gəlirdə dəyişir');
      }
      if (lines.length > 1 && (input.accountId || input.categoryId !== undefined)) {
        throw new BadRequestException('Bölünmüş əməliyyatda hesab və kateqoriya dəyişmir');
      }
      if (input.occurredAt && input.occurredAt.getTime() > Date.now() + 60_000) throw new BadRequestException('Gələcək tarix olmaz');
      let newOwner = owner;
      if (input.accountId && input.accountId !== lines[0]!.accountId) {
        const account = await this.accounts.require(tx, ctx, input.accountId);
        if (account.currency !== lines[0]!.currency) throw new BadRequestException('Hesabın valyutası fərqlidir');
        newOwner = account.ownerUserId ?? owner;
        await tx.update(entries).set({ accountId: account.id }).where(eq(entries.id, lines[0]!.id));
      }
      if (input.categoryId !== undefined) {
        if (input.categoryId) await this.checkCategory(tx, ctx, input.categoryId, row.kind as 'income' | 'expense');
        await tx.update(entries).set({ categoryId: input.categoryId }).where(eq(entries.id, lines[0]!.id));
      }
      await tx.update(transactions).set({
        description: input.description, occurredAt: input.occurredAt, updatedAt: new Date(),
      }).where(eq(transactions.id, id));
      await audit(tx, ctx, {
        moduleKey: 'finance', entity: 'transaction', entityId: id, action: 'update', privateToUserId: newOwner,
        before: {
          description: row.description, occurredAt: row.occurredAt,
          accountId: lines[0]!.accountId, categoryId: lines[0]!.categoryId,
        },
        after: input,
      });
    });
  }

  async void(ctx: Ctx, id: string, reason?: string) {
    await this.db.transaction(async (tx) => {
      const { row, owner } = await this.editable(tx, ctx, id);
      if (row.metadata.debtOrigin) throw new BadRequestException('Bu, borcun özüdür. Borcu ləğv et');
      await this.markVoid(tx, ctx, id, reason, owner);
    });
  }

  async markVoid(tx: Tx, ctx: Ctx, id: string, reason: string | undefined, owner: string | null) {
    await tx.update(transactions).set({ voidedAt: new Date(), voidedBy: ctx.userId, voidReason: reason }).where(eq(transactions.id, id));
    await audit(tx, ctx, {
      moduleKey: 'finance', entity: 'transaction', entityId: id, action: 'void', after: { reason }, privateToUserId: owner,
    });
  }

  async list(ctx: Ctx, q: ListInput) {
    const local = (day: string, plus = 0) =>
      sql`((${day}::date + ${plus}::int)::timestamp AT TIME ZONE ${ctx.timezone})`;
    const where: (SQL | undefined)[] = [
      eq(transactions.companyId, ctx.companyId),
      exists(this.db.select({ one: sql`1` }).from(entries).innerJoin(accounts, eq(accounts.id, entries.accountId))
        .where(and(eq(entries.transactionId, transactions.id), visibleAccount(ctx),
          q.accountId ? eq(accounts.id, q.accountId) : undefined))),
      q.includeVoided ? undefined : isNull(transactions.voidedAt),
      q.kind ? eq(transactions.kind, q.kind) : undefined,
      q.from ? sql`${transactions.occurredAt} >= ${local(q.from)}` : undefined,
      q.to ? sql`${transactions.occurredAt} < ${local(q.to, 1)}` : undefined,
      q.q ? this.matches(ctx, q.q) : undefined,
      q.cursor ? or(lt(transactions.occurredAt, q.cursor.at),
        and(eq(transactions.occurredAt, q.cursor.at), lt(transactions.id, q.cursor.id))) : undefined,
    ];
    const rows = await this.db.select().from(transactions).where(and(...where))
      .orderBy(desc(transactions.occurredAt), desc(transactions.id)).limit(q.limit + 1);
    const page = rows.slice(0, q.limit);
    const last = page.at(-1);
    return {
      items: await this.present(ctx, page),
      nextCursor: rows.length > q.limit && last ? `${last.occurredAt.toISOString()}_${last.id}` : null,
    };
  }

  /** Yalnız userin cavabda görəcəyi mətnlərdə axtarır, yoxsa gizli izah axtarışla tapılardı. */
  private matches(ctx: Ctx, q: string) {
    const hiddenSide = this.db.select({ one: sql`1` }).from(entries).innerJoin(accounts, eq(accounts.id, entries.accountId))
      .where(and(eq(entries.transactionId, transactions.id), sql`NOT (${visibleAccount(ctx)})`));
    const debtor = this.db.select({ one: sql`1` }).from(debts).innerJoin(contacts, eq(contacts.id, debts.contactId))
      .where(and(eq(debts.id, transactions.debtId), or(eq(debts.visibility, 'shared'), eq(debts.ownerUserId, ctx.userId)),
        sql`strpos(${plain(sql`${contacts.name}`)}, ${plain(q)}) > 0`));
    return or(and(sql`strpos(${plain(sql`${transactions.description}`)}, ${plain(q)}) > 0`, notExists(hiddenSide)), exists(debtor));
  }

  private async present(ctx: Ctx, rows: (typeof transactions.$inferSelect)[]) {
    if (!rows.length) return [];
    const debtIds = rows.flatMap((r) => r.debtId ?? []);
    const planIds = rows.flatMap((r) => r.recurringId ?? []);
    const [lines, debtRows, plans] = await Promise.all([
      this.db.select({
        transactionId: entries.transactionId, amount: entries.amount, accountId: accounts.id, account: accounts.name,
        currency: accounts.currency, categoryId: entries.categoryId, category: categories.name,
        hidden: sql<boolean>`NOT (${visibleAccount(ctx)})`,
      }).from(entries).innerJoin(accounts, eq(accounts.id, entries.accountId))
        .leftJoin(categories, eq(categories.id, entries.categoryId))
        .where(inArray(entries.transactionId, rows.map((r) => r.id))).orderBy(asc(entries.amount)),
      debtIds.length ? this.db.select({ id: debts.id, contact: contacts.name }).from(debts)
        .innerJoin(contacts, eq(contacts.id, debts.contactId))
        .where(and(inArray(debts.id, debtIds), or(eq(debts.visibility, 'shared'), eq(debts.ownerUserId, ctx.userId)))) : [],
      planIds.length ? this.db.select({ id: recurring.id }).from(recurring)
        .innerJoin(accounts, eq(accounts.id, recurring.accountId))
        .where(and(inArray(recurring.id, planIds), visibleAccount(ctx))) : [],
    ]);
    return rows.map((r) => {
      const mine = lines.filter((l) => l.transactionId === r.id);
      const hidden = mine.some((l) => l.hidden);
      return {
        id: r.id, kind: r.kind, occurredAt: r.occurredAt, channel: r.channel, voidedAt: r.voidedAt, createdBy: r.createdBy,
        // Başqasının şəxsi hesabı ilə köçürmədə yalnız ortaq tərəf və məbləğ görünür.
        description: hidden ? null : r.description,
        hasPrivateSide: hidden,
        debt: debtRows.find((d) => d.id === r.debtId) ?? null,
        recurringId: plans.find((p) => p.id === r.recurringId)?.id ?? null,
        entries: mine.filter((l) => !l.hidden).map(({ transactionId: _t, hidden: _h, ...line }) => line),
      };
    });
  }

  /** Ay üzrə gəlir və xərc, yalnız userin gördüyü hesablardan. Xərc müsbət rəqəmlə qaytarılır. */
  async summary(ctx: Ctx, month: string, opts: { sharedOnly?: boolean } = {}) {
    const start = sql`(${`${month}-01`}::date::timestamp AT TIME ZONE ${ctx.timezone})`;
    const end = sql`((${`${month}-01`}::date + interval '1 month') AT TIME ZONE ${ctx.timezone})`;
    const sum = (kind: 'income' | 'expense') =>
      sql<string>`coalesce(sum(abs(${entries.amount})) FILTER (WHERE ${transactions.kind} = ${sql.raw(`'${kind}'`)}), 0)::numeric(14,2)::text`;
    const totals = await this.db.select({ currency: accounts.currency, income: sum('income'), expense: sum('expense') })
      .from(entries).innerJoin(transactions, eq(transactions.id, entries.transactionId))
      .innerJoin(accounts, eq(accounts.id, entries.accountId))
      .where(and(visibleAccount(ctx), opts.sharedOnly ? eq(accounts.visibility, 'shared') : undefined,
        isNull(transactions.voidedAt), inArray(transactions.kind, ['income', 'expense']),
        sql`${transactions.occurredAt} >= ${start}`, sql`${transactions.occurredAt} < ${end}`))
      .groupBy(accounts.currency);
    return {
      month,
      totals: totals.map((t) => ({ ...t, net: fromCents(toCents(t.income) - toCents(t.expense)) })),
    };
  }

  private async editable(tx: Tx, ctx: Ctx, id: string) {
    const [row] = await tx.select().from(transactions)
      .where(and(eq(transactions.id, id), eq(transactions.companyId, ctx.companyId))).for('update');
    const lines = row ? await tx.select({
      id: entries.id, accountId: entries.accountId, categoryId: entries.categoryId, currency: accounts.currency,
      owner: accounts.ownerUserId, visible: sql<boolean>`(${visibleAccount(ctx)})`,
    }).from(entries).innerJoin(accounts, eq(accounts.id, entries.accountId)).where(eq(entries.transactionId, id)) : [];
    if (!row || !lines.every((l) => l.visible)) throw new NotFoundException('Əməliyyat tapılmadı');
    if (row.voidedAt) throw new BadRequestException('Əməliyyat artıq ləğv olunub');
    return { row, lines, owner: lines.find((l) => l.owner)?.owner ?? null };
  }

  async checkCategory(tx: Tx, ctx: Scope, id: string, kind: 'income' | 'expense') {
    const [row] = await tx.select({ kind: categories.kind }).from(categories)
      .where(and(eq(categories.id, id), eq(categories.companyId, ctx.companyId), isNull(categories.archivedAt)));
    if (row?.kind !== kind) throw new BadRequestException('Kateqoriya uyğun deyil');
  }

  private async balance(tx: Tx, accountId: string) {
    const [row] = await tx.select().from(accountBalances).where(eq(accountBalances.accountId, accountId));
    return row!.balance;
  }
}
