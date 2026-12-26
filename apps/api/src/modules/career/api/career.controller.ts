import { Body, Controller, Delete, Get, HttpCode, Inject, Param, ParseUUIDPipe, Patch, Post, Query } from '@nestjs/common';
import { z } from 'zod';
import { CurrentCtx, UseModule, type Ctx } from '../../../core/auth/context.js';
import { ZodPipe } from '../../../core/zod.pipe.js';
import { amount, at, currency, day, id, text, type In } from '../../../core/zod.js';
import { ApplicationsService } from '../service/applications.service.js';
import { TemplatesService } from '../service/templates.service.js';

const applicationBody = z.strictObject({
  title: text(200), employerName: text(200),
  url: z.url({ protocol: /^https?$/, error: 'Link http:// və ya https:// ilə başlamalıdır' }).max(2000).nullable().optional(),
  stageId: id.optional(), contractType: z.enum(['employment', 'contractor', 'unknown']).optional(),
  offeredSalary: amount.nullable().optional(), currency: currency.optional(),
  appliedOn: day.nullable().optional(), nextActionOn: day.nullable().optional(),
  contact: z.strictObject({
    name: text(100), phone: text(50).nullable().optional(), email: z.email('E-poçt səhvdir').max(200).nullable().optional(),
  }).nullable().optional(),
  note: text(5000).nullable().optional(),
});
const applicationUpdate = applicationBody.partial();
const listQuery = z.strictObject({ state: z.enum(['active', 'closed', 'all']).default('active') });
const noteBody = z.strictObject({ text: text(5000) });
const interviewBody = z.strictObject({
  scheduledAt: at, type: z.enum(['phone', 'online', 'onsite']), place: text(500).nullable().optional(), note: text(5000).nullable().optional(),
});
const interviewUpdate = interviewBody.partial().extend({ result: z.enum(['passed', 'failed', 'cancelled']).nullable().optional() });
const templateBody = z.strictObject({ name: text(100), language: z.enum(['az', 'en', 'ru', 'tr', 'de']), content: text(20_000) });
const templateUpdate = templateBody.partial();
const renderBody = z.strictObject({ applicationId: id });

@UseModule('career')
@Controller('career')
export class CareerController {
  constructor(
    @Inject(ApplicationsService) private readonly applications: ApplicationsService,
    @Inject(TemplatesService) private readonly templates: TemplatesService,
  ) {}

  @Get('stages') stages(@CurrentCtx() ctx: Ctx) { return this.applications.stages(ctx); }

  @Get('applications') list(@CurrentCtx() ctx: Ctx, @Query(new ZodPipe(listQuery)) q: In<typeof listQuery>) {
    return this.applications.list(ctx, q.state);
  }

  @Post('applications') create(@CurrentCtx() ctx: Ctx, @Body(new ZodPipe(applicationBody)) b: In<typeof applicationBody>) {
    return this.applications.create(ctx, b);
  }

  @Get('applications/:id') get(@CurrentCtx() ctx: Ctx, @Param('id', ParseUUIDPipe) aid: string) { return this.applications.get(ctx, aid); }

  @Patch('applications/:id') @HttpCode(204)
  update(@CurrentCtx() ctx: Ctx, @Param('id', ParseUUIDPipe) aid: string, @Body(new ZodPipe(applicationUpdate)) b: In<typeof applicationUpdate>) {
    return this.applications.update(ctx, aid, b);
  }

  @Post('applications/:id/notes')
  note(@CurrentCtx() ctx: Ctx, @Param('id', ParseUUIDPipe) aid: string, @Body(new ZodPipe(noteBody)) b: In<typeof noteBody>) {
    return this.applications.addNote(ctx, aid, b.text);
  }

  @Post('applications/:id/interviews')
  addInterview(@CurrentCtx() ctx: Ctx, @Param('id', ParseUUIDPipe) aid: string, @Body(new ZodPipe(interviewBody)) b: In<typeof interviewBody>) {
    return this.applications.addInterview(ctx, aid, b);
  }

  @Get('interviews/upcoming') upcoming(@CurrentCtx() ctx: Ctx) { return this.applications.upcoming(ctx); }

  @Patch('interviews/:id') @HttpCode(204)
  updateInterview(@CurrentCtx() ctx: Ctx, @Param('id', ParseUUIDPipe) iid: string, @Body(new ZodPipe(interviewUpdate)) b: In<typeof interviewUpdate>) {
    return this.applications.updateInterview(ctx, iid, b);
  }

  @Get('templates') listTemplates(@CurrentCtx() ctx: Ctx) { return this.templates.list(ctx); }

  @Post('templates') createTemplate(@CurrentCtx() ctx: Ctx, @Body(new ZodPipe(templateBody)) b: In<typeof templateBody>) {
    return this.templates.create(ctx, b);
  }

  @Get('templates/:id') getTemplate(@CurrentCtx() ctx: Ctx, @Param('id', ParseUUIDPipe) tid: string) { return this.templates.get(ctx, tid); }

  @Patch('templates/:id') @HttpCode(204)
  updateTemplate(@CurrentCtx() ctx: Ctx, @Param('id', ParseUUIDPipe) tid: string, @Body(new ZodPipe(templateUpdate)) b: In<typeof templateUpdate>) {
    return this.templates.update(ctx, tid, b);
  }

  @Delete('templates/:id') @HttpCode(204)
  removeTemplate(@CurrentCtx() ctx: Ctx, @Param('id', ParseUUIDPipe) tid: string) { return this.templates.remove(ctx, tid); }

  @Post('templates/:id/render') @HttpCode(200)
  render(@CurrentCtx() ctx: Ctx, @Param('id', ParseUUIDPipe) tid: string, @Body(new ZodPipe(renderBody)) b: In<typeof renderBody>) {
    return this.templates.render(ctx, tid, b.applicationId);
  }
}
