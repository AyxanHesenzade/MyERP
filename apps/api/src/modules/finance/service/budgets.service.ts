import { Inject, Injectable, NotFoundException } from '@nestjs/common';
import { and, asc, eq, isNull, lte, or, gte, sql } from 'drizzle-orm';
import { audit } from '../../../core/audit/audit.js';
import type { Ctx } from '../../../core/auth/context.js';
import { addDays, dayIn, monthStart } from '../../../core/dates.js';
import type { Database, Tx } from '../../../core/db/client.js';
import { DB } from '../../../core/db/db.module.js';
import { companies } from '../../../core/db/schema.js';
import { accounts, budgets, categories, transactionEntries as entries, transactions } from '../db/schema.js';
import { TransactionsService } from './transactions.service.js';

const MODULE = 'finance', ENTITY = 'budget';

/** Limitlər şirkətindir, ona görə yalnız ortaq hesabların xərci sayılır: şəxsi xərc cəmdən də bilinməsin. */
@Injectable()
export class BudgetsService {
  constructor(
    @Inject(DB) private readonly db: Database,
    @Inject(TransactionsService) private readonly transactions: TransactionsService,
  ) {}

  list(ctx: Ctx) {
    const month = monthStart(dayIn(ctx.timezone));
    const spent = sql<string>`(
      SELECT coalesce(-sum(e.amount), 0)::numeric(14,2)::text
        FROM ${entries} e JOIN ${transactions} t ON t.id = e.transaction_id JOIN ${accounts} a ON a.id = e.account_id
        LEFT JOIN ${categories} c ON c.id = e.category_id
       WHERE t.company_id = ${ctx.companyId} AND t.kind = 'expense' AND t.voided_at IS NULL
         AND a.visibility = 'shared' AND a.currency = ${budgets.currency}
         AND t.occurred_at >= (${month}::date::timestamp AT TIME ZONE ${ctx.timezone})
         AND t.occurred_at < ((${month}::date + interval '1 month') AT TIME ZONE ${ctx.timezone})
         AND (${budgets.categoryId} IS NULL OR ${budgets.categoryId} IN (e.category_id, c.parent_id)))`;
    return this.db.select({
      id: budgets.id, categoryId: budgets.categoryId, category: categories.name, amount: budgets.amount, currency: budgets.currency, spent,
    }).from(budgets).leftJoin(categories, eq(categories.id, budgets.categoryId))
      .where(and(eq(budgets.companyId, ctx.companyId), lte(budgets.validFrom, month), or(isNull(budgets.validTo), gte(budgets.validTo, month))))
      .orderBy(sql`${budgets.categoryId} IS NOT NULL`, asc(categories.name));
  }

  async put(ctx: Ctx, input: { categoryId: string | null; amount: string }) {
    const month = monthStart(dayIn(ctx.timezone));
    return this.db.transaction(async (tx) => {
      // Hələ sətir olmaya bilər, ona görə şirkət kilidlənir: iki sorğu iki açıq limit yaratmasın.
      await tx.select({ id: companies.id }).from(companies).where(eq(companies.id, ctx.companyId)).for('no key update');
      if (input.categoryId) await this.transactions.checkCategory(tx, ctx, input.categoryId, 'expense');
      const [open] = await tx.select().from(budgets).where(and(
        eq(budgets.companyId, ctx.companyId), eq(budgets.currency, ctx.baseCurrency), isNull(budgets.validTo),
        input.categoryId ? eq(budgets.categoryId, input.categoryId) : isNull(budgets.categoryId)));
      let id = open?.id;
      if (open && open.validFrom >= month) {
        await tx.update(budgets).set({ amount: input.amount }).where(eq(budgets.id, open.id));
      } else {
        if (open) await this.close(tx, open.id, month);
        const [row] = await tx.insert(budgets).values({
          ...input, companyId: ctx.companyId, createdBy: ctx.userId, currency: ctx.baseCurrency, validFrom: month,
        }).returning({ id: budgets.id });
        id = row!.id;
      }
      await audit(tx, ctx, {
        moduleKey: MODULE, entity: ENTITY, entityId: id!, action: open ? 'update' : 'create',
        before: open && { amount: open.amount }, after: input,
      });
      return { id: id! };
    });
  }

  async remove(ctx: Ctx, id: string) {
    const month = monthStart(dayIn(ctx.timezone));
    await this.db.transaction(async (tx) => {
      const [row] = await tx.select().from(budgets)
        .where(and(eq(budgets.id, id), eq(budgets.companyId, ctx.companyId), isNull(budgets.validTo))).for('update');
      if (!row) throw new NotFoundException('Limit tapılmadı');
      // Bu ay açılan limitin keçmişi yoxdur.
      if (row.validFrom >= month) await tx.delete(budgets).where(eq(budgets.id, id));
      else await this.close(tx, id, month);
      await audit(tx, ctx, {
        moduleKey: MODULE, entity: ENTITY, entityId: id, action: 'delete', before: { categoryId: row.categoryId, amount: row.amount },
      });
    });
  }

  private close(tx: Tx, id: string, month: string) {
    return tx.update(budgets).set({ validTo: addDays(month, -1) }).where(eq(budgets.id, id));
  }
}
