import { BadRequestException, ConflictException, Inject, Injectable, NotFoundException } from '@nestjs/common';
import { and, asc, desc, eq, or, sql } from 'drizzle-orm';
import { audit } from '../../../core/audit/audit.js';
import { AuthService } from '../../../core/auth/auth.service.js';
import type { Ctx } from '../../../core/auth/context.js';
import { dayIn, noonOf } from '../../../core/dates.js';
import type { Database, Tx } from '../../../core/db/client.js';
import { DB } from '../../../core/db/db.module.js';
import { AccountsService, type Account } from '../../finance/service/accounts.service.js';
import { TransactionsService } from '../../finance/service/transactions.service.js';
import { items } from '../db/schema.js';

type Item = typeof items.$inferSelect;
export interface ItemInput {
  name: string; category?: string | null; purchasedOn?: string | null; purchasePrice?: string | null; currentValue?: string | null;
  visibility: 'shared' | 'private'; note?: string | null; payFrom?: string;
}

const MODULE = 'assets';
const value = sql<string>`coalesce(${items.currentValue}, ${items.purchasePrice})`;

/** Görünüş hüququnun yeganə yeri: ortaq əşyalar və userin öz şəxsi əşyaları. */
const visibleItem = (ctx: Ctx) => and(
  eq(items.companyId, ctx.companyId), or(eq(items.visibility, 'shared'), eq(items.ownerUserId, ctx.userId)));

/** Şəxsi əşyanın adı ortaq hesabın tarixçəsində görünməsin. */
const describe = (item: Pick<Item, 'name' | 'visibility'>, account: Account, action: 'Alış' | 'Satış') =>
  item.visibility === 'private' && account.visibility === 'shared' ? `Şəxsi ${action.toLowerCase()}` : `${action}: ${item.name}`;

@Injectable()
export class ItemsService {
  constructor(
    @Inject(DB) private readonly db: Database,
    @Inject(AuthService) private readonly auth: AuthService,
    @Inject(AccountsService) private readonly accounts: AccountsService,
    @Inject(TransactionsService) private readonly transactions: TransactionsService,
  ) {}

  async list(ctx: Ctx, status: Item['status'] | 'all') {
    const [rows, totals] = await Promise.all([
      this.db.select({
        id: items.id, name: items.name, category: items.category, purchasedOn: items.purchasedOn, purchasePrice: items.purchasePrice,
        currentValue: sql<string | null>`${value}`, currency: items.currency, visibility: items.visibility, status: items.status,
        closedOn: items.closedOn, soldPrice: items.soldPrice, note: items.note,
      }).from(items).where(and(visibleItem(ctx), status === 'all' ? undefined : eq(items.status, status)))
        .orderBy(sql`${items.closedOn} DESC NULLS FIRST`, desc(items.createdAt)),
      // Ümumi dəyər həmişə əldə olan əşyalarındır, siyahının filtrindən asılı deyil.
      this.db.select({ currency: items.currency, value: sql<string>`coalesce(sum(${value}), 0)::numeric(14,2)::text` })
        .from(items).where(and(visibleItem(ctx), eq(items.status, 'owned'))).groupBy(items.currency).orderBy(asc(items.currency)),
    ]);
    return { items: rows, totals };
  }

  async create(ctx: Ctx, { payFrom, ...input }: ItemInput, key?: string) {
    const today = dayIn(ctx.timezone);
    if (input.purchasedOn && input.purchasedOn > today) throw new BadRequestException('Alış tarixi gələcəkdə ola bilməz');
    if (payFrom && !input.purchasePrice) throw new BadRequestException('Pul hesabdan çıxırsa, alış qiymətini yaz');
    if (payFrom) await this.requireFinance(ctx);
    const idempotencyKey = key ? `${ctx.userId}:${key}` : null;
    return this.db.transaction(async (tx) => {
      const account = payFrom ? await this.accounts.require(tx, ctx, payFrom) : null;
      const purchasedOn = input.purchasedOn ?? (account ? today : null);
      const [row] = await tx.insert(items).values({
        ...input, purchasedOn, currency: account?.currency ?? ctx.baseCurrency, idempotencyKey,
        companyId: ctx.companyId, createdBy: ctx.userId, ownerUserId: input.visibility === 'private' ? ctx.userId : null,
      }).onConflictDoNothing({ target: [items.companyId, items.idempotencyKey] }).returning();
      if (!row) {
        const [old] = await tx.select({ id: items.id }).from(items)
          .where(and(eq(items.companyId, ctx.companyId), eq(items.idempotencyKey, idempotencyKey!)));
        return { id: old!.id };
      }
      if (account) {
        await this.transactions.record(tx, ctx, 'expense', {
          amount: row.purchasePrice!, accountId: account.id, description: describe(row, account, 'Alış'),
          occurredAt: noonOf(purchasedOn!, ctx.timezone), source: { module: MODULE, id: row.id },
        }, { channel: 'web' });
      }
      await this.log(tx, ctx, row, 'create', undefined, { ...input, paid: !!account });
      return { id: row.id };
    });
  }

  async update(ctx: Ctx, id: string, input: Partial<Pick<ItemInput, 'name' | 'category' | 'purchasedOn' | 'currentValue' | 'note'>>) {
    if (input.purchasedOn && input.purchasedOn > dayIn(ctx.timezone)) throw new BadRequestException('Alış tarixi gələcəkdə ola bilməz');
    await this.db.transaction(async (tx) => {
      const row = await this.lock(tx, ctx, id);
      await tx.update(items).set({ ...input, updatedAt: new Date() }).where(eq(items.id, id));
      await this.log(tx, ctx, row, 'update', Object.fromEntries(Object.keys(input).map((k) => [k, row[k as keyof Item]])), input);
    });
  }

  async sell(ctx: Ctx, id: string, input: { price: string; accountId?: string; note?: string }) {
    await this.requireFinance(ctx);
    return this.db.transaction(async (tx) => {
      const row = await this.lockOwned(tx, ctx, id);
      const account = await this.accounts.require(tx, ctx, input.accountId);
      if (account.currency !== row.currency) throw new BadRequestException(`Əşyanın valyutası ${row.currency}-dir, həmin valyutada hesab seç`);
      const { balance } = await this.transactions.record(tx, ctx, 'income', {
        amount: input.price, accountId: account.id, description: describe(row, account, 'Satış'), source: { module: MODULE, id },
      }, { channel: 'web' });
      await this.close(tx, ctx, row, { status: 'sold', soldPrice: input.price }, input.note);
      return { balance };
    });
  }

  async dispose(ctx: Ctx, id: string, note?: string) {
    await this.db.transaction(async (tx) => {
      await this.close(tx, ctx, await this.lockOwned(tx, ctx, id), { status: 'disposed' }, note);
    });
  }

  private async close(tx: Tx, ctx: Ctx, row: Item, set: { status: 'sold' | 'disposed'; soldPrice?: string }, note?: string) {
    await tx.update(items).set({
      ...set, closedOn: dayIn(ctx.timezone), note: [row.note, note].filter(Boolean).join('\n') || null,
    }).where(eq(items.id, row.id));
    await this.log(tx, ctx, row, set.status === 'sold' ? 'sell' : 'dispose', { status: row.status }, { ...set, note });
  }

  private requireFinance(ctx: Ctx) {
    return this.auth.requireWrite(ctx, 'finance', 'Pul hərəkəti üçün Maliyyə şöbəsinə yazma hüququ lazımdır');
  }

  /** Sətir kilidlənir: iki dəfə basılan "Sat" iki gəlir yazmasın. */
  private async lockOwned(tx: Tx, ctx: Ctx, id: string) {
    const row = await this.lock(tx, ctx, id);
    if (row.status !== 'owned') throw new ConflictException(row.status === 'sold' ? 'Əşya artıq satılıb' : 'Əşya artıq siyahıdan çıxarılıb');
    return row;
  }

  private async lock(tx: Tx, ctx: Ctx, id: string) {
    const [row] = await tx.select().from(items).where(and(visibleItem(ctx), eq(items.id, id))).for('update');
    if (!row) throw new NotFoundException('Əşya tapılmadı');
    return row;
  }

  private log(tx: Tx, ctx: Ctx, row: Item, action: string, before: unknown, after: unknown) {
    return audit(tx, ctx, { moduleKey: MODULE, entity: 'item', entityId: row.id, action, before, after, privateToUserId: row.ownerUserId });
  }
}
