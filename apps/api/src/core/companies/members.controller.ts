import { Body, Controller, Get, HttpCode, Inject, Param, ParseUUIDPipe, Patch, Post } from '@nestjs/common';
import { z } from 'zod';
import { AdminOnly, CurrentCtx, type Ctx } from '../auth/context.js';
import { ZodPipe } from '../zod.pipe.js';
import { MembersService } from './members.service.js';

const role = z.enum(['admin', 'user']);
const createBody = z.strictObject({
  fullName: z.string().trim().min(1).max(100),
  login: z.string().trim().toLowerCase().min(3).max(200).regex(/^\S+$/, 'Boşluq olmaz'),
  role: role.default('user'),
});
const updateBody = z.strictObject({
  role: role.optional(),
  disabled: z.boolean().optional(),
  modules: z.record(z.string(), z.enum(['none', 'read', 'write'])).optional(),
});

@AdminOnly()
@Controller('members')
export class MembersController {
  constructor(@Inject(MembersService) private readonly members: MembersService) {}

  @Get() list(@CurrentCtx() ctx: Ctx) { return this.members.list(ctx); }

  @Post() create(@CurrentCtx() ctx: Ctx, @Body(new ZodPipe(createBody)) body: z.infer<typeof createBody>) {
    return this.members.create(ctx, body);
  }

  @Patch(':id') @HttpCode(204)
  update(@CurrentCtx() ctx: Ctx, @Param('id', ParseUUIDPipe) id: string,
    @Body(new ZodPipe(updateBody)) body: z.infer<typeof updateBody>) {
    return this.members.update(ctx, id, body);
  }

  @Post(':id/reset-password') @HttpCode(200)
  reset(@CurrentCtx() ctx: Ctx, @Param('id', ParseUUIDPipe) id: string) { return this.members.resetPassword(ctx, id); }
}
