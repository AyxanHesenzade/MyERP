import { Body, Controller, Delete, Get, HttpCode, Inject, Param, ParseUUIDPipe, Patch, Post } from '@nestjs/common';
import { z } from 'zod';
import { CurrentCtx, UseModule, type Ctx } from '../../../core/auth/context.js';
import { ZodPipe } from '../../../core/zod.pipe.js';
import { day, id, text, type In } from '../../../core/zod.js';
import { LearningService } from '../service/learning.service.js';

const status = z.enum(['active', 'paused']);
const trackBody = z.strictObject({ name: text(100), status: status.default('active') });
const trackUpdate = z.strictObject({ name: text(100), status }).partial();
const entryFields = z.strictObject({ topic: text(200), note: text(2000).nullable().optional(), onDay: day.optional() });
const entryBody = entryFields.extend({ trackId: id });
const entryUpdate = entryFields.partial();
const reviewBody = z.strictObject({ remembered: z.boolean() });

@UseModule('learning')
@Controller('learning')
export class LearningController {
  constructor(@Inject(LearningService) private readonly learning: LearningService) {}

  @Get() overview(@CurrentCtx() ctx: Ctx) { return this.learning.overview(ctx); }

  @Get('reviews') reviews(@CurrentCtx() ctx: Ctx) { return this.learning.reviews(ctx); }

  @Get('tracks/:id/entries') list(@CurrentCtx() ctx: Ctx, @Param('id', ParseUUIDPipe) tid: string) { return this.learning.list(ctx, tid); }

  @Post('tracks') createTrack(@CurrentCtx() ctx: Ctx, @Body(new ZodPipe(trackBody)) b: In<typeof trackBody>) { return this.learning.createTrack(ctx, b); }

  @Patch('tracks/:id') @HttpCode(204)
  updateTrack(@CurrentCtx() ctx: Ctx, @Param('id', ParseUUIDPipe) tid: string, @Body(new ZodPipe(trackUpdate)) b: In<typeof trackUpdate>) {
    return this.learning.updateTrack(ctx, tid, b);
  }

  @Delete('tracks/:id') @HttpCode(204)
  removeTrack(@CurrentCtx() ctx: Ctx, @Param('id', ParseUUIDPipe) tid: string) { return this.learning.removeTrack(ctx, tid); }

  @Post('entries') createEntry(@CurrentCtx() ctx: Ctx, @Body(new ZodPipe(entryBody)) b: In<typeof entryBody>) { return this.learning.createEntry(ctx, b); }

  @Post('entries/:id/review') @HttpCode(204)
  review(@CurrentCtx() ctx: Ctx, @Param('id', ParseUUIDPipe) eid: string, @Body(new ZodPipe(reviewBody)) b: In<typeof reviewBody>) {
    return this.learning.review(ctx, eid, b.remembered);
  }

  @Patch('entries/:id') @HttpCode(204)
  updateEntry(@CurrentCtx() ctx: Ctx, @Param('id', ParseUUIDPipe) eid: string, @Body(new ZodPipe(entryUpdate)) b: In<typeof entryUpdate>) {
    return this.learning.updateEntry(ctx, eid, b);
  }

  @Delete('entries/:id') @HttpCode(204)
  removeEntry(@CurrentCtx() ctx: Ctx, @Param('id', ParseUUIDPipe) eid: string) { return this.learning.removeEntry(ctx, eid); }
}
