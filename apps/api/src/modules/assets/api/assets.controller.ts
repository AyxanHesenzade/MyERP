import { Body, Controller, Get, HttpCode, Inject, Param, ParseUUIDPipe, Patch, Post, Query } from '@nestjs/common';
import { z } from 'zod';
import { CurrentCtx, UseModule, type Ctx } from '../../../core/auth/context.js';
import { IdempotencyKey } from '../../../core/idempotency.js';
import { ZodPipe } from '../../../core/zod.pipe.js';
import { amount, day, id, positiveOrZero, text, visibility, type In } from '../../../core/zod.js';
import { ItemsService } from '../service/items.service.js';

const itemFields = z.strictObject({
  name: text(200), category: text(60).nullable().optional(), purchasedOn: day.nullable().optional(),
  currentValue: positiveOrZero.nullable().optional(), note: text(2000).nullable().optional(),
});
const itemBody = itemFields.extend({
  purchasePrice: amount.nullable().optional(), visibility: visibility.default('shared'), payFrom: id.optional(),
});
const itemUpdate = itemFields.partial();
const sellBody = z.strictObject({ price: amount, accountId: id.optional(), note: text(2000).optional() });
const disposeBody = z.strictObject({ note: text(2000).optional() });
const listQuery = z.strictObject({ status: z.enum(['owned', 'sold', 'disposed', 'all']).default('owned') });

@UseModule('assets')
@Controller('assets/items')
export class AssetsController {
  constructor(@Inject(ItemsService) private readonly items: ItemsService) {}

  @Get() list(@CurrentCtx() ctx: Ctx, @Query(new ZodPipe(listQuery)) q: In<typeof listQuery>) { return this.items.list(ctx, q.status); }

  @Post() create(@CurrentCtx() ctx: Ctx, @Body(new ZodPipe(itemBody)) b: In<typeof itemBody>, @IdempotencyKey() key?: string) {
    return this.items.create(ctx, b, key);
  }

  @Patch(':id') @HttpCode(204)
  update(@CurrentCtx() ctx: Ctx, @Param('id', ParseUUIDPipe) iid: string, @Body(new ZodPipe(itemUpdate)) b: In<typeof itemUpdate>) {
    return this.items.update(ctx, iid, b);
  }

  @Post(':id/sell') @HttpCode(200)
  sell(@CurrentCtx() ctx: Ctx, @Param('id', ParseUUIDPipe) iid: string, @Body(new ZodPipe(sellBody)) b: In<typeof sellBody>) {
    return this.items.sell(ctx, iid, b);
  }

  @Post(':id/dispose') @HttpCode(204)
  dispose(@CurrentCtx() ctx: Ctx, @Param('id', ParseUUIDPipe) iid: string, @Body(new ZodPipe(disposeBody.default({}))) b: In<typeof disposeBody>) {
    return this.items.dispose(ctx, iid, b.note);
  }
}
