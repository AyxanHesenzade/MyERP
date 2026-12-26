import { BadRequestException, ForbiddenException, Inject, Injectable, NotFoundException } from '@nestjs/common';
import { and, desc, eq, or, sql } from 'drizzle-orm';
import { audit } from '../../../core/audit/audit.js';
import { AuthService } from '../../../core/auth/auth.service.js';
import type { Ctx } from '../../../core/auth/context.js';
import type { Database, Tx } from '../../../core/db/client.js';
import { DB } from '../../../core/db/db.module.js';
import { toCents } from '../../../core/money.js';
import { AccountsService } from '../../finance/service/accounts.service.js';
import { InsightsService } from '../../finance/service/insights.service.js';
import { goals } from '../db/schema.js';

type Goal = typeof goals.$inferSelect;
export interface GoalInput {
  name: string; metric: Goal['metric']; accountId?: string | null; target: string; current?: string | null;
  dueOn?: string | null; visibility: Goal['visibility']; note?: string | null; status: Goal['status'];
}

/** Görünüş hüququnun yeganə yeri. Tapşırıq da hədəfin görünüşünü buradan alır. */
export const visibleGoal = (ctx: Ctx) => and(
  eq(goals.companyId, ctx.companyId), or(eq(goals.visibility, 'shared'), eq(goals.ownerUserId, ctx.userId)));

/** 0-100 arası tam faiz. Aşağı yuvarlaqlaşır: hədəfə çatmayınca 100 görünmür. */
function percent(current: string, target: string): number {
  const p = Number((toCents(current) * 100n) / toCents(target));
  return Math.min(100, Math.max(0, p));
}

@Injectable()
export class GoalsService {
  constructor(
    @Inject(DB) private readonly db: Database,
    @Inject(AuthService) private readonly auth: AuthService,
    @Inject(AccountsService) private readonly accounts: AccountsService,
    @Inject(InsightsService) private readonly insights: InsightsService,
  ) {}

  async list(ctx: Ctx, status: Goal['status'] | 'all') {
    const rows = await this.db.select().from(goals)
      .where(and(visibleGoal(ctx), status === 'all' ? undefined : eq(goals.status, status)))
      .orderBy(sql`${goals.dueOn} ASC NULLS LAST`, desc(goals.createdAt));
    const needed = rows.some((g) => g.metric !== 'manual') && (await this.auth.moduleAccess(ctx, 'finance')) !== 'none';
    const figures = needed ? await this.insights.figures(ctx) : null;
    return rows.map((g) => {
      const shared = g.visibility === 'shared';
      const current = g.metric === 'manual' ? g.manualCurrent
        : g.metric === 'account' ? (figures?.account(g.accountId!) ?? null)
          : ((g.metric === 'balance' ? figures?.balance(shared) : figures?.monthlyIncome(shared)) ?? null);
      return {
        id: g.id, name: g.name, metric: g.metric, accountId: g.accountId, target: g.target, current,
        percent: current === null ? null : percent(current, g.target), currency: g.currency, dueOn: g.dueOn,
        status: g.status, visibility: g.visibility, note: g.note,
      };
    });
  }

  async create(ctx: Ctx, input: GoalInput) {
    await this.requireFinance(ctx, input.metric);
    return this.db.transaction(async (tx) => {
      const { current: _c, ...fields } = input;
      const [row] = await tx.insert(goals).values({
        ...fields, ...(await this.metric(tx, ctx, input)), companyId: ctx.companyId, createdBy: ctx.userId,
        ownerUserId: input.visibility === 'private' ? ctx.userId : null,
      }).returning();
      await this.log(tx, ctx, row!.id, 'create', row!.ownerUserId, undefined, input);
      return { id: row!.id };
    });
  }

  async update(ctx: Ctx, id: string, input: Partial<GoalInput>) {
    const touchesMetric = input.metric !== undefined || input.accountId !== undefined;
    if (input.metric) await this.requireFinance(ctx, input.metric);
    await this.db.transaction(async (tx) => {
      const [row] = await tx.select().from(goals).where(and(visibleGoal(ctx), eq(goals.id, id))).for('update');
      if (!row) throw new NotFoundException('Hədəf tapılmadı');
      const visibility = input.visibility ?? row.visibility;
      if (visibility === 'private' && row.visibility === 'shared' && row.createdBy !== ctx.userId) {
        throw new ForbiddenException('Ortaq hədəfi yalnız onu yaradan şəxsi edə bilər');
      }
      const metric = input.metric ?? row.metric;
      const { current, metric: _m, accountId: _a, ...fields } = input;
      const recheck = touchesMetric || current !== undefined || visibility !== row.visibility;
      await tx.update(goals).set({
        ...fields, updatedAt: new Date(), ownerUserId: visibility === 'private' ? (row.ownerUserId ?? ctx.userId) : null,
        ...(recheck ? await this.metric(tx, ctx, {
          metric, visibility,
          accountId: input.accountId !== undefined ? input.accountId : metric === 'account' ? row.accountId : undefined,
          current: current !== undefined ? current : metric === 'manual' ? row.manualCurrent : undefined,
        }) : {}),
      }).where(eq(goals.id, id));
      const before = { ...row, current: row.manualCurrent };
      await this.log(tx, ctx, id, 'update', row.ownerUserId ?? (visibility === 'private' ? ctx.userId : null),
        Object.fromEntries(Object.keys(input).map((k) => [k, before[k as keyof typeof before]])), input);
    });
  }

  private async metric(tx: Tx, ctx: Ctx, input: Pick<GoalInput, 'metric' | 'accountId' | 'current' | 'visibility'>) {
    const { metric } = input;
    if (metric !== 'account' && input.accountId) throw new BadRequestException('Hesab yalnız hesab üzrə hədəfdə yazılır');
    if (metric !== 'manual' && input.current != null) throw new BadRequestException('Bu hədəfin hazırkı rəqəmini sistem hesablayır');
    if (metric !== 'account') {
      return { metric, accountId: null, currency: ctx.baseCurrency, manualCurrent: metric === 'manual' ? (input.current ?? '0') : null };
    }
    if (!input.accountId) throw new BadRequestException('Hesabı seç');
    const account = await this.accounts.require(tx, ctx, input.accountId, { allowArchived: true });
    if (account.visibility === 'private' && input.visibility === 'shared') {
      throw new BadRequestException('Şəxsi hesabın hədəfi də şəxsi olmalıdır');
    }
    return { metric, accountId: account.id, currency: account.currency, manualCurrent: null };
  }

  private async requireFinance(ctx: Ctx, metric: Goal['metric']) {
    if (metric !== 'manual' && (await this.auth.moduleAccess(ctx, 'finance')) === 'none') {
      throw new ForbiddenException('Bu hədəf üçün Maliyyə şöbəsinə hüquq lazımdır');
    }
  }

  private log(tx: Tx, ctx: Ctx, entityId: string, action: string, owner: string | null, before: unknown, after: unknown) {
    return audit(tx, ctx, { moduleKey: 'goals', entity: 'goal', entityId, action, before, after, privateToUserId: owner });
  }
}
