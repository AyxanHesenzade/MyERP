import { BadRequestException, Inject, Injectable, NotFoundException } from '@nestjs/common';
import { and, asc, eq, inArray, isNull, or, sql } from 'drizzle-orm';
import { audit } from '../../../core/audit/audit.js';
import type { Ctx } from '../../../core/auth/context.js';
import type { Database, Tx } from '../../../core/db/client.js';
import { DB } from '../../../core/db/db.module.js';
import { ContactsService } from '../../../core/contacts/contacts.service.js';
import { contacts } from '../../../core/db/schema.js';
import { debts, debtStatus, transactions } from '../db/schema.js';
import { AccountsService } from './accounts.service.js';
import { fromCents, negate, toCents } from '../../../core/money.js';
import { TransactionsService, type Meta } from './transactions.service.js';

/** cash: pul indi hərəkət edib. existing: sistemdən əvvəlki borc. credit: nisyə alış. */
export type DebtOrigin = 'cash' | 'existing' | 'credit';

const visibleDebt = (ctx: Ctx) => and(
  eq(debts.companyId, ctx.companyId), or(eq(debts.visibility, 'shared'), eq(debts.ownerUserId, ctx.userId)));

@Injectable()
export class DebtsService {
  constructor(
    @Inject(DB) private readonly db: Database,
    @Inject(AccountsService) private readonly accounts: AccountsService,
    @Inject(TransactionsService) private readonly transactions: TransactionsService,
    @Inject(ContactsService) private readonly contacts: ContactsService,
  ) {}

  list(ctx: Ctx, all: boolean) {
    return this.db.select({
      id: debts.id, direction: debts.direction, contact: contacts.name, principal: debts.principal, currency: debts.currency,
      paid: debtStatus.paid, remaining: debtStatus.remaining, status: debtStatus.status,
      openedOn: debts.openedOn, dueOn: debts.dueOn, visibility: debts.visibility, note: debts.note,
      origin: sql<DebtOrigin>`${debts.metadata}->>'origin'`,
    }).from(debts).innerJoin(contacts, eq(contacts.id, debts.contactId))
      .innerJoin(debtStatus, eq(debtStatus.debtId, debts.id))
      .where(and(visibleDebt(ctx), sql`NOT (${debts.metadata} ? 'cancelledAt')`,
        all ? undefined : inArray(debtStatus.status, ['open', 'overdue'])))
      .orderBy(sql`${debts.dueOn} ASC NULLS LAST`, asc(debts.createdAt));
  }

  async create(ctx: Ctx, input: {
    direction: 'payable' | 'receivable'; contact: string; amount: string; origin: DebtOrigin; accountId?: string;
    currency?: string; dueOn?: string; visibility: 'shared' | 'private'; note?: string;
  }, meta: Meta) {
    if (input.origin === 'credit' && input.direction !== 'payable') throw new BadRequestException('Nisyə alış yalnız sənin borcun ola bilər');
    if (input.origin !== 'cash' && input.accountId) throw new BadRequestException('Pul hərəkəti yoxdursa, hesab yazılmır');
    return this.db.transaction(async (tx) => {
      const account = input.origin === 'cash' ? await this.accounts.require(tx, ctx, input.accountId) : null;
      if (account && input.currency && input.currency !== account.currency) throw new BadRequestException('Hesabın valyutası fərqlidir');
      const today = sql<string>`(now() AT TIME ZONE ${ctx.timezone})::date`;
      const [debt] = await tx.insert(debts).values({
        companyId: ctx.companyId, createdBy: ctx.userId, direction: input.direction, principal: input.amount,
        contactId: await this.contacts.resolve(tx, ctx, { name: input.contact }, input.visibility),
        currency: account?.currency ?? input.currency ?? ctx.baseCurrency, openedOn: today, dueOn: input.dueOn, note: input.note,
        visibility: input.visibility, ownerUserId: input.visibility === 'private' ? ctx.userId : null,
        metadata: { origin: input.origin },
      }).returning();
      let balance: string | null = null;
      if (account) {
        const result = await this.transactions.write(tx, ctx, {
          kind: input.direction === 'payable' ? 'debt_in' : 'debt_out', debtId: debt!.id,
          entries: [{ account, amount: input.direction === 'payable' ? input.amount : negate(input.amount) }],
        }, meta);
        balance = result.balance;
        await tx.update(transactions).set({ metadata: { debtOrigin: true } }).where(eq(transactions.id, result.id));
      }
      await audit(tx, ctx, {
        moduleKey: 'finance', entity: 'debt', entityId: debt!.id, action: 'create', after: input, privateToUserId: debt!.ownerUserId,
      });
      return { id: debt!.id, balance };
    });
  }

  /** `amount` yoxdursa, qalan borcun hamısı ödənilir. */
  async pay(ctx: Ctx, id: string, input: { amount?: string; accountId?: string; occurredAt?: Date }, meta: Meta) {
    const left = async (tx: Tx) => (await tx.select().from(debtStatus).where(eq(debtStatus.debtId, id)))[0]!.remaining;
    return this.db.transaction(async (tx) => {
      await this.lock(tx, ctx, id);
      const old = await this.transactions.replay(tx, ctx, meta, (t) => t.debtId === id);
      if (old) return { ...old, remaining: await left(tx) };
      const { debt, remaining } = await this.requireOpen(tx, ctx, id);
      const amount = input.amount ? toCents(input.amount) : remaining;
      if (amount > remaining) throw new BadRequestException(`Qalan borc ${fromCents(remaining)} ${debt.currency}-dir`);
      const account = await this.accounts.require(tx, ctx, input.accountId);
      if (account.currency !== debt.currency) throw new BadRequestException('Hesabın valyutası borcdan fərqlidir');
      const credit = debt.metadata.origin === 'credit';
      const outgoing = debt.direction === 'payable';
      const result = await this.transactions.write(tx, ctx, {
        kind: credit ? 'expense' : outgoing ? 'debt_out' : 'debt_in', debtId: id, occurredAt: input.occurredAt,
        // Borc şəxsidirsə, izahda onun məzmunu açılmır.
        description: credit ? (debt.visibility === 'shared' && debt.note ? `Nisyə: ${debt.note}` : 'Nisyə ödənişi') : undefined,
        entries: [{ account, amount: fromCents(outgoing ? -amount : amount) }],
      }, meta);
      return { ...result, remaining: await left(tx) };
    });
  }

  async writeOff(ctx: Ctx, id: string) {
    await this.db.transaction(async (tx) => {
      const { debt, remaining } = await this.requireOpen(tx, ctx, id);
      await tx.update(debts).set({ writtenOffAt: new Date() }).where(eq(debts.id, id));
      await audit(tx, ctx, {
        moduleKey: 'finance', entity: 'debt', entityId: id, action: 'write_off',
        after: { remaining: fromCents(remaining) }, privateToUserId: debt.ownerUserId,
      });
    });
  }

  /** Səhvən yazılmış borc. Ödənişi varsa, əvvəlcə ödənişlər ləğv edilməlidir. */
  async cancel(ctx: Ctx, id: string) {
    await this.db.transaction(async (tx) => {
      const debt = await this.lock(tx, ctx, id);
      const linked = await tx.select().from(transactions).where(and(eq(transactions.debtId, id), isNull(transactions.voidedAt)));
      if (linked.some((t) => !t.metadata.debtOrigin)) throw new BadRequestException('Borcun ödənişi var, əvvəlcə onu ləğv et');
      for (const t of linked) await this.transactions.markVoid(tx, ctx, t.id, 'Borc ləğv edildi', debt.ownerUserId);
      await tx.update(debts).set({
        writtenOffAt: new Date(), metadata: { ...debt.metadata, cancelledAt: new Date().toISOString() },
      }).where(eq(debts.id, id));
      await audit(tx, ctx, { moduleKey: 'finance', entity: 'debt', entityId: id, action: 'cancel', privateToUserId: debt.ownerUserId });
    });
  }

  private async requireOpen(tx: Tx, ctx: Ctx, id: string) {
    const debt = await this.lock(tx, ctx, id);
    const [status] = await tx.select().from(debtStatus).where(eq(debtStatus.debtId, id));
    if (status!.status === 'closed' || status!.status === 'written_off') throw new BadRequestException('Borc artıq bağlanıb');
    return { debt, remaining: toCents(status!.remaining) };
  }

  private async lock(tx: Tx, ctx: Ctx, id: string) {
    const [debt] = await tx.select().from(debts).where(and(visibleDebt(ctx), eq(debts.id, id))).for('update');
    if (!debt || debt.metadata.cancelledAt) throw new NotFoundException('Borc tapılmadı');
    return debt;
  }
}
