import { createParamDecorator, type ExecutionContext } from '@nestjs/common';
import type { Request } from 'express';
import { ZodPipe } from './zod.pipe.js';
import { idempotencyKey } from './zod.js';

/** `Idempotency-Key` başlığı: şəbəkə təkrarı eyni yazını ikinci dəfə yaratmır. */
export const IdempotencyKey = createParamDecorator((_: unknown, c: ExecutionContext) =>
  new ZodPipe(idempotencyKey).transform(c.switchToHttp().getRequest<Request>().headers['idempotency-key']));
