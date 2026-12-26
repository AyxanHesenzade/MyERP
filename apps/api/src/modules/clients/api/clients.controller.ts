import { Body, Controller, Delete, Get, HttpCode, Inject, Param, ParseUUIDPipe, Patch, Post } from '@nestjs/common';
import { z } from 'zod';
import { CurrentCtx, UseModule, type Ctx } from '../../../core/auth/context.js';
import { IdempotencyKey } from '../../../core/idempotency.js';
import { ZodPipe } from '../../../core/zod.pipe.js';
import { amount, currency, day, id, text, visibility, type In } from '../../../core/zod.js';
import { ProjectsService } from '../service/projects.service.js';

const fields = z.strictObject({
  client: z.strictObject({ name: text(200), phone: text(40).nullable().optional(), email: z.email('Email səhvdir').max(200).nullable().optional() }),
  name: text(200), price: amount.nullable().optional(), currency: currency.optional(), dueOn: day.nullable().optional(),
  status: z.enum(['talk', 'active', 'done', 'cancelled']),
  link: z.url({ protocol: /^https?$/, message: 'Link http və ya https ilə başlamalıdır' }).max(1000).nullable().optional(),
  note: text(2000).nullable().optional(),
});
const body = fields.extend({ status: fields.shape.status.default('active'), visibility: visibility.default('shared') });
const updateBody = fields.partial();
const payBody = z.strictObject({ amount, accountId: id.optional() });

@UseModule('clients')
@Controller('clients/projects')
export class ClientsController {
  constructor(@Inject(ProjectsService) private readonly projects: ProjectsService) {}

  @Get() list(@CurrentCtx() ctx: Ctx) { return this.projects.list(ctx); }

  @Post() create(@CurrentCtx() ctx: Ctx, @Body(new ZodPipe(body)) b: In<typeof body>) { return this.projects.create(ctx, b); }

  @Patch(':id') @HttpCode(204)
  update(@CurrentCtx() ctx: Ctx, @Param('id', ParseUUIDPipe) pid: string, @Body(new ZodPipe(updateBody)) b: In<typeof updateBody>) {
    return this.projects.update(ctx, pid, b);
  }

  @Delete(':id') @HttpCode(204)
  remove(@CurrentCtx() ctx: Ctx, @Param('id', ParseUUIDPipe) pid: string) { return this.projects.remove(ctx, pid); }

  @Post(':id/payments')
  pay(@CurrentCtx() ctx: Ctx, @Param('id', ParseUUIDPipe) pid: string, @Body(new ZodPipe(payBody)) b: In<typeof payBody>, @IdempotencyKey() key?: string) {
    return this.projects.pay(ctx, pid, b, key);
  }
}
