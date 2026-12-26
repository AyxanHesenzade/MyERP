import { Body, Controller, Delete, Get, HttpCode, Inject, Param, ParseUUIDPipe, Patch, Post, Query } from '@nestjs/common';
import { z } from 'zod';
import { CurrentCtx, UseModule, type Ctx } from '../../../core/auth/context.js';
import { ZodPipe } from '../../../core/zod.pipe.js';
import { amount, day, id, positiveOrZero, text, visibility, type In } from '../../../core/zod.js';
import { GoalsService } from '../service/goals.service.js';
import { TasksService } from '../service/tasks.service.js';

const status = z.enum(['active', 'done', 'dropped']);
const goalFields = z.strictObject({
  name: text(200), metric: z.enum(['balance', 'account', 'monthly_income', 'manual']), accountId: id.nullable().optional(),
  target: amount, current: positiveOrZero.nullable().optional(), dueOn: day.nullable().optional(),
  visibility, note: text(2000).nullable().optional(), status,
});
const goalBody = goalFields.extend({ visibility: visibility.default('shared'), status: status.default('active') });
const goalUpdate = goalFields.partial();
const goalQuery = z.strictObject({ status: z.enum(['active', 'done', 'dropped', 'all']).default('active') });
const taskBody = z.strictObject({
  title: text(300), goalId: id.nullable().optional(), dueOn: day.nullable().optional(), done: z.boolean().optional(),
});
const taskUpdate = taskBody.partial();
const taskQuery = z.strictObject({ state: z.enum(['open', 'done', 'all']).default('open') });

@UseModule('goals')
@Controller('goals')
export class GoalsController {
  constructor(
    @Inject(GoalsService) private readonly goals: GoalsService,
    @Inject(TasksService) private readonly tasks: TasksService,
  ) {}

  @Get('tasks') listTasks(@CurrentCtx() ctx: Ctx, @Query(new ZodPipe(taskQuery)) q: In<typeof taskQuery>) { return this.tasks.list(ctx, q.state); }

  @Post('tasks') createTask(@CurrentCtx() ctx: Ctx, @Body(new ZodPipe(taskBody)) b: In<typeof taskBody>) { return this.tasks.create(ctx, b); }

  @Patch('tasks/:id') @HttpCode(204)
  updateTask(@CurrentCtx() ctx: Ctx, @Param('id', ParseUUIDPipe) tid: string, @Body(new ZodPipe(taskUpdate)) b: In<typeof taskUpdate>) {
    return this.tasks.update(ctx, tid, b);
  }

  @Delete('tasks/:id') @HttpCode(204)
  removeTask(@CurrentCtx() ctx: Ctx, @Param('id', ParseUUIDPipe) tid: string) { return this.tasks.remove(ctx, tid); }

  @Get() list(@CurrentCtx() ctx: Ctx, @Query(new ZodPipe(goalQuery)) q: In<typeof goalQuery>) { return this.goals.list(ctx, q.status); }

  @Post() create(@CurrentCtx() ctx: Ctx, @Body(new ZodPipe(goalBody)) b: In<typeof goalBody>) { return this.goals.create(ctx, b); }

  @Patch(':id') @HttpCode(204)
  update(@CurrentCtx() ctx: Ctx, @Param('id', ParseUUIDPipe) gid: string, @Body(new ZodPipe(goalUpdate)) b: In<typeof goalUpdate>) {
    return this.goals.update(ctx, gid, b);
  }
}
