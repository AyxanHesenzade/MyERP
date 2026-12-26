import { BadRequestException, Inject, Injectable, NotFoundException } from '@nestjs/common';
import { and, asc, desc, eq, isNull, or, type SQL } from 'drizzle-orm';
import { audit } from '../../../core/audit/audit.js';
import type { Ctx, Scope } from '../../../core/auth/context.js';
import type { Database, Tx } from '../../../core/db/client.js';
import { DB } from '../../../core/db/db.module.js';
import { accountBalances, accounts, categories, recurring } from '../db/schema.js';

export type Account = typeof accounts.$inferSelect;

/** Görünüş hüququnun yeganə yeri: ortaq hesablar və userin öz şəxsi hesabları. */
export const visibleAccount = (ctx: Scope): SQL => and(
  eq(accounts.companyId, ctx.companyId),
  or(eq(accounts.visibility, 'shared'), eq(accounts.ownerUserId, ctx.userId)))!;

@Injectable()
export class AccountsService {
  constructor(@Inject(DB) private readonly db: Database) {}

  list(ctx: Ctx, includeArchived = false) {
    return this.db.select({
      id: accounts.id, name: accounts.name, type: accounts.type, currency: accounts.currency,
      visibility: accounts.visibility, isDefault: accounts.isDefault, archivedAt: accounts.archivedAt,
      balance: accountBalances.balance,
    }).from(accounts).innerJoin(accountBalances, eq(accountBalances.accountId, accounts.id))
      .where(and(visibleAccount(ctx), includeArchived ? undefined : isNull(accounts.archivedAt)))
      .orderBy(asc(accounts.sortOrder), asc(accounts.createdAt));
  }

  categories(ctx: Ctx) {
    return this.db.select({ id: categories.id, parentId: categories.parentId, kind: categories.kind, name: categories.name })
      .from(categories).where(and(eq(categories.companyId, ctx.companyId), isNull(categories.archivedAt)))
      .orderBy(asc(categories.kind), asc(categories.name));
  }

  async create(ctx: Ctx, input: Pick<Account, 'name' | 'type' | 'visibility'> & { currency?: string }) {
    return this.db.transaction(async (tx) => {
      const [row] = await tx.insert(accounts).values({
        ...input, currency: input.currency ?? ctx.baseCurrency, companyId: ctx.companyId, createdBy: ctx.userId, sortOrder: 100,
        ownerUserId: input.visibility === 'private' ? ctx.userId : null,
      }).returning();
      await audit(tx, ctx, {
        moduleKey: 'finance', entity: 'account', entityId: row!.id, action: 'create', after: input, privateToUserId: row!.ownerUserId,
      });
      return { id: row!.id };
    });
  }

  async update(ctx: Ctx, id: string, input: { name?: string; archived?: boolean; isDefault?: true }) {
    await this.db.transaction(async (tx) => {
      const account = await this.require(tx, ctx, id, { allowArchived: true, lock: true });
      const isDefault = input.isDefault ?? account.isDefault;
      const archived = input.archived ?? !!account.archivedAt;
      if (isDefault && archived) throw new BadRequestException('Standart hesab arxivlənmir, əvvəlcə başqasını standart et');
      if (input.archived && !account.archivedAt) {
        const [b] = await tx.select().from(accountBalances).where(eq(accountBalances.accountId, id));
        if (Number(b!.balance) !== 0) throw new BadRequestException('Hesabda pul var, əvvəlcə köçür və ya düzəliş et');
        const plans = await tx.$count(recurring, and(eq(recurring.accountId, id), eq(recurring.isActive, true)));
        if (plans) throw new BadRequestException('Bu hesabda aktiv daimi ödəniş var, əvvəlcə onu dayandır və ya hesabını dəyiş');
      }
      if (input.isDefault && !account.isDefault) {
        await tx.update(accounts).set({ isDefault: false }).where(and(
          eq(accounts.companyId, ctx.companyId), eq(accounts.isDefault, true), eq(accounts.visibility, account.visibility),
          account.ownerUserId ? eq(accounts.ownerUserId, account.ownerUserId) : undefined));
      }
      await tx.update(accounts).set({
        name: input.name, isDefault, archivedAt: archived ? (account.archivedAt ?? new Date()) : null,
      }).where(eq(accounts.id, id));
      await audit(tx, ctx, {
        moduleKey: 'finance', entity: 'account', entityId: id, action: 'update', privateToUserId: account.ownerUserId,
        before: { name: account.name, isDefault: account.isDefault, archived: !!account.archivedAt }, after: input,
      });
    });
  }

  /** `id` verilməyibsə, standart hesab: əvvəl userin şəxsi standartı, sonra ortaq. */
  async require(tx: Tx, ctx: Scope, id: string | undefined, opts: { allowArchived?: boolean; lock?: boolean } = {}): Promise<Account> {
    const query = tx.select().from(accounts).where(and(
      visibleAccount(ctx), id ? eq(accounts.id, id) : eq(accounts.isDefault, true)))
      .orderBy(desc(accounts.visibility), asc(accounts.createdAt)).limit(1);
    const [row] = await (opts.lock ? query.for('update') : query);
    if (!row) throw new NotFoundException(id ? 'Hesab tapılmadı' : 'Standart hesab yoxdur');
    if (row.archivedAt && !opts.allowArchived) throw new BadRequestException('Hesab arxivdədir');
    return row;
  }
}
