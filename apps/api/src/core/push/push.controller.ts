import { Body, Controller, Get, HttpCode, Inject, Post } from '@nestjs/common';
import { z } from 'zod';
import { CurrentCtx, type Ctx } from '../auth/context.js';
import { ZodPipe } from '../zod.pipe.js';
import { PushService } from './push.service.js';

const endpoint = z.url({ protocol: /^https$/ }).max(1000);
const key = z.string().regex(/^[\w-]+=*$/).max(200);
const deviceBody = z.strictObject({ endpoint, p256dh: key, auth: key });
const endpointBody = z.strictObject({ endpoint });

@Controller('push')
export class PushController {
  constructor(@Inject(PushService) private readonly push: PushService) {}

  @Get('key') key() { return { publicKey: this.push.publicKey() }; }

  @Post('subscribe') @HttpCode(204)
  subscribe(@CurrentCtx() ctx: Ctx, @Body(new ZodPipe(deviceBody)) b: z.infer<typeof deviceBody>) { return this.push.subscribe(ctx, b); }

  @Post('unsubscribe') @HttpCode(204)
  unsubscribe(@CurrentCtx() ctx: Ctx, @Body(new ZodPipe(endpointBody)) b: z.infer<typeof endpointBody>) { return this.push.unsubscribe(ctx, b.endpoint); }

  @Post('test') @HttpCode(204)
  test(@CurrentCtx() ctx: Ctx, @Body(new ZodPipe(endpointBody)) b: z.infer<typeof endpointBody>) { return this.push.test(ctx, b.endpoint); }
}
