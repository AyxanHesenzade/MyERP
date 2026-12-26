import { Body, Controller, Delete, Get, HttpCode, Inject, Param, ParseUUIDPipe, Patch, Post, Query } from '@nestjs/common';
import { z } from 'zod';
import { CurrentCtx, UseModule, type Ctx } from '../../../core/auth/context.js';
import { ZodPipe } from '../../../core/zod.pipe.js';
import { day, id, positiveOrZero, text, type In } from '../../../core/zod.js';
import { EducationService } from '../service/education.service.js';

const time = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'Saat yaz, məsələn 18:30');
const score = positiveOrZero.refine((v) => Number(v) <= 100, 'Ən çoxu 100');
const zone = z.string().max(60).refine((v) => Intl.supportedValuesOf('timeZone').includes(v), 'Saat qurşağı tanınmadı');
const link = z.url({ protocol: /^https?$/, message: 'Link http və ya https ilə başlamalıdır' }).max(1000);
const ordered = (s: { startsAt?: string; endsAt?: string }) => !s.startsAt || !s.endsAt || s.endsAt > s.startsAt;
const ORDER = { path: ['endsAt'], message: 'Bitmə saatı başlamadan sonra olmalıdır' };

const programFields = z.strictObject({
  level: z.enum(['bachelor', 'master', 'phd', 'course']), name: text(200), school: text(200), period: text(40).nullable().optional(),
  timezone: zone, gpa: score.nullable().optional(), status: z.enum(['active', 'finished', 'dropped']),
});
const programBody = programFields.extend({ timezone: zone.default('Asia/Baku'), status: programFields.shape.status.default('active') });
const programUpdate = programFields.partial();

const slot = z.strictObject({ weekday: z.number().int().min(1).max(7), startsAt: time, endsAt: time }).refine(ordered, ORDER);
const courseFields = z.strictObject({
  name: text(200), teacher: text(200).nullable().optional(), term: text(60).nullable().optional(), link: link.nullable().optional(),
  note: text(2000).nullable().optional(), startsOn: day.nullable().optional(), endsOn: day.nullable().optional(),
  grade: text(20).nullable().optional(), status: z.enum(['active', 'finished']), slots: z.array(slot).max(20).optional(),
});
const courseBody = courseFields.extend({ programId: id, status: courseFields.shape.status.default('active') });
const courseUpdate = courseFields.partial();

const changeBody = z.discriminatedUnion('kind', [
  z.strictObject({ kind: z.literal('cancelled'), onDay: day }),
  z.strictObject({ kind: z.literal('extra'), onDay: day, startsAt: time, endsAt: time }).refine(ordered, ORDER),
]);
const workBody = z.strictObject({
  kind: z.enum(['exam', 'assignment']), title: text(200), dueOn: day.nullable().optional(), startsAt: time.nullable().optional(),
  weight: score.refine((v) => Number(v) > 0, 'Sıfırdan böyük olmalıdır').nullable().optional(), score: score.nullable().optional(), done: z.boolean().optional(),
});
const workUpdate = workBody.partial();
const scheduleQuery = z.strictObject({ from: day, to: day });

@UseModule('education')
@Controller('education')
export class EducationController {
  constructor(@Inject(EducationService) private readonly education: EducationService) {}

  @Get() list(@CurrentCtx() ctx: Ctx) { return this.education.list(ctx); }

  @Get('schedule') schedule(@CurrentCtx() ctx: Ctx, @Query(new ZodPipe(scheduleQuery)) q: In<typeof scheduleQuery>) {
    return this.education.schedule(ctx, q.from, q.to);
  }

  @Post('programs') createProgram(@CurrentCtx() ctx: Ctx, @Body(new ZodPipe(programBody)) b: In<typeof programBody>) {
    return this.education.createProgram(ctx, b);
  }

  @Patch('programs/:id') @HttpCode(204)
  updateProgram(@CurrentCtx() ctx: Ctx, @Param('id', ParseUUIDPipe) pid: string, @Body(new ZodPipe(programUpdate)) b: In<typeof programUpdate>) {
    return this.education.updateProgram(ctx, pid, b);
  }

  @Delete('programs/:id') @HttpCode(204)
  removeProgram(@CurrentCtx() ctx: Ctx, @Param('id', ParseUUIDPipe) pid: string) { return this.education.removeProgram(ctx, pid); }

  @Post('courses') createCourse(@CurrentCtx() ctx: Ctx, @Body(new ZodPipe(courseBody)) b: In<typeof courseBody>) {
    return this.education.createCourse(ctx, b);
  }

  @Patch('courses/:id') @HttpCode(204)
  updateCourse(@CurrentCtx() ctx: Ctx, @Param('id', ParseUUIDPipe) cid: string, @Body(new ZodPipe(courseUpdate)) b: In<typeof courseUpdate>) {
    return this.education.updateCourse(ctx, cid, b);
  }

  @Delete('courses/:id') @HttpCode(204)
  removeCourse(@CurrentCtx() ctx: Ctx, @Param('id', ParseUUIDPipe) cid: string) { return this.education.removeCourse(ctx, cid); }

  @Post('courses/:id/changes')
  addChange(@CurrentCtx() ctx: Ctx, @Param('id', ParseUUIDPipe) cid: string, @Body(new ZodPipe(changeBody)) b: In<typeof changeBody>) {
    return this.education.addChange(ctx, cid, b);
  }

  @Delete('changes/:id') @HttpCode(204)
  removeChange(@CurrentCtx() ctx: Ctx, @Param('id', ParseUUIDPipe) xid: string) { return this.education.removeChange(ctx, xid); }

  @Post('courses/:id/works')
  createWork(@CurrentCtx() ctx: Ctx, @Param('id', ParseUUIDPipe) cid: string, @Body(new ZodPipe(workBody)) b: In<typeof workBody>) {
    return this.education.createWork(ctx, cid, b);
  }

  @Patch('works/:id') @HttpCode(204)
  updateWork(@CurrentCtx() ctx: Ctx, @Param('id', ParseUUIDPipe) wid: string, @Body(new ZodPipe(workUpdate)) b: In<typeof workUpdate>) {
    return this.education.updateWork(ctx, wid, b);
  }

  @Delete('works/:id') @HttpCode(204)
  removeWork(@CurrentCtx() ctx: Ctx, @Param('id', ParseUUIDPipe) wid: string) { return this.education.removeWork(ctx, wid); }
}
