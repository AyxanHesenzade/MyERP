import { ForbiddenException, Inject, Injectable, NotFoundException } from '@nestjs/common';
import { and, asc, eq, isNotNull, isNull, or, sql } from 'drizzle-orm';
import { audit } from '../../../core/audit/audit.js';
import type { Ctx } from '../../../core/auth/context.js';
import { showNear } from '../../../core/dates.js';
import type { Database, Tx } from '../../../core/db/client.js';
import { DB } from '../../../core/db/db.module.js';
import type { TodayItem } from '../../../core/registry/manifest.js';
import { goals, tasks } from '../db/schema.js';
import { visibleGoal } from './goals.service.js';

export interface TaskInput { title: string; goalId?: string | null; dueOn?: string | null; done?: boolean }

const visibleTask = (ctx: Ctx) => and(
  eq(tasks.companyId, ctx.companyId), or(and(isNull(tasks.goalId), eq(tasks.createdBy, ctx.userId)), visibleGoal(ctx)));

@Injectable()
export class TasksService {
  constructor(@Inject(DB) private readonly db: Database) {}

  async list(ctx: Ctx, state: 'open' | 'done' | 'all') {
    return (await this.rows(ctx, state)).map(({ goalStatus: _g, ...task }) => task);
  }

  async create(ctx: Ctx, input: TaskInput) {
    return this.db.transaction(async (tx) => {
      const owner = await this.owner(tx, ctx, input.goalId ?? null, ctx.userId);
      const { done, ...fields } = input;
      const [row] = await tx.insert(tasks).values({
        ...fields, companyId: ctx.companyId, createdBy: ctx.userId, doneAt: done ? new Date() : null,
      }).returning({ id: tasks.id });
      await this.log(tx, ctx, row!.id, 'create', owner, undefined, input);
      return { id: row!.id };
    });
  }

  async update(ctx: Ctx, id: string, input: Partial<TaskInput>) {
    await this.db.transaction(async (tx) => {
      const row = await this.lock(tx, ctx, id);
      const oldOwner = await this.owner(tx, ctx, row.goalId, row.createdBy);
      const goalId = input.goalId === undefined ? row.goalId : input.goalId;
      const newOwner = goalId === row.goalId ? oldOwner : await this.owner(tx, ctx, goalId, row.createdBy);
      if (!oldOwner && newOwner && row.createdBy !== ctx.userId) {
        throw new ForbiddenException('Ortaq tapşırığı yalnız onu yaradan şəxsi edə bilər');
      }
      const { done, ...fields } = input;
      await tx.update(tasks).set({
        ...fields, updatedAt: new Date(), doneAt: done === undefined ? undefined : done ? (row.doneAt ?? new Date()) : null,
      }).where(eq(tasks.id, id));
      const before = { ...row, done: !!row.doneAt };
      await this.log(tx, ctx, id, 'update', oldOwner ?? newOwner,
        Object.fromEntries(Object.keys(input).map((k) => [k, before[k as keyof typeof before]])), input);
    });
  }

  async remove(ctx: Ctx, id: string) {
    await this.db.transaction(async (tx) => {
      const row = await this.lock(tx, ctx, id);
      await tx.delete(tasks).where(eq(tasks.id, id));
      await this.log(tx, ctx, id, 'delete', await this.owner(tx, ctx, row.goalId, row.createdBy),
        { title: row.title, goalId: row.goalId, dueOn: row.dueOn, done: !!row.doneAt });
    });
  }

  /** Dayandırılmış və bitmiş hədəfin tapşırığı xatırladılmır. */
  async today(ctx: Ctx, day: string): Promise<TodayItem[]> {
    return (await this.rows(ctx, 'open'))
      .filter((t) => t.dueOn && t.dueOn <= day && (t.goalStatus ?? 'active') === 'active')
      .map((t) => ({
        type: 'task_due', severity: 'normal', priority: 70, on: t.dueOn!, title: t.title,
        detail: [t.goal, showNear(t.dueOn!, day)].filter(Boolean).join(', '), link: '/goals',
      }));
  }

  private rows(ctx: Ctx, state: 'open' | 'done' | 'all') {
    return this.db.select({
      id: tasks.id, goalId: tasks.goalId, goal: goals.name, title: tasks.title, dueOn: tasks.dueOn, doneAt: tasks.doneAt,
      goalStatus: goals.status,
    }).from(tasks).leftJoin(goals, eq(goals.id, tasks.goalId))
      .where(and(visibleTask(ctx), state === 'all' ? undefined : state === 'open' ? isNull(tasks.doneAt) : isNotNull(tasks.doneAt)))
      .orderBy(sql`${tasks.doneAt} DESC NULLS FIRST`, sql`${tasks.dueOn} ASC NULLS LAST`, asc(tasks.createdAt));
  }

  /** Tapşırıq şəxsidirsə, sahibi. Görünməyən hədəf tapılmır. */
  private async owner(tx: Tx, ctx: Ctx, goalId: string | null, createdBy: string): Promise<string | null> {
    if (!goalId) return createdBy;
    const [goal] = await tx.select({ owner: goals.ownerUserId }).from(goals).where(and(visibleGoal(ctx), eq(goals.id, goalId)));
    if (!goal) throw new NotFoundException('Hədəf tapılmadı');
    return goal.owner;
  }

  private async lock(tx: Tx, ctx: Ctx, id: string) {
    const [seen] = await tx.select({ id: tasks.id }).from(tasks).leftJoin(goals, eq(goals.id, tasks.goalId))
      .where(and(visibleTask(ctx), eq(tasks.id, id)));
    const [row] = seen ? await tx.select().from(tasks).where(eq(tasks.id, id)).for('update') : [];
    if (!row) throw new NotFoundException('Tapşırıq tapılmadı');
    return row;
  }

  private log(tx: Tx, ctx: Ctx, entityId: string, action: string, owner: string | null, before: unknown, after?: unknown) {
    return audit(tx, ctx, { moduleKey: 'goals', entity: 'task', entityId, action, before, after, privateToUserId: owner });
  }
}
