import { Body, Controller, Get, HttpCode, Inject, Param, Patch } from '@nestjs/common';
import { z } from 'zod';
import { AdminOnly, CurrentCtx, type Ctx } from '../auth/context.js';
import { ZodPipe } from '../zod.pipe.js';
import { RegistryService } from './registry.service.js';

const updateBody = z.strictObject({ isEnabled: z.boolean() });

@Controller('modules')
export class RegistryController {
  constructor(@Inject(RegistryService) private readonly registry: RegistryService) {}

  @Get() list(@CurrentCtx() ctx: Ctx) { return this.registry.list(ctx); }

  @AdminOnly() @Patch(':key') @HttpCode(204)
  update(@CurrentCtx() ctx: Ctx, @Param('key') key: string, @Body(new ZodPipe(updateBody)) body: z.infer<typeof updateBody>) {
    return this.registry.setEnabled(ctx, key, body.isEnabled);
  }
}
