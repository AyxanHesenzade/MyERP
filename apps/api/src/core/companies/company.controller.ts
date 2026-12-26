import { Body, Controller, HttpCode, Inject, Patch } from '@nestjs/common';
import { eq } from 'drizzle-orm';
import { z } from 'zod';
import { audit } from '../audit/audit.js';
import { AdminOnly, CurrentCtx, type Ctx } from '../auth/context.js';
import type { Database } from '../db/client.js';
import { DB } from '../db/db.module.js';
import { companies } from '../db/schema.js';
import { ZodPipe } from '../zod.pipe.js';
import { text } from '../zod.js';

const updateBody = z.strictObject({ name: text(100) });

@AdminOnly()
@Controller('company')
export class CompanyController {
  constructor(@Inject(DB) private readonly db: Database) {}

  @Patch() @HttpCode(204)
  async update(@CurrentCtx() ctx: Ctx, @Body(new ZodPipe(updateBody)) { name }: z.infer<typeof updateBody>) {
    await this.db.transaction(async (tx) => {
      await tx.update(companies).set({ name }).where(eq(companies.id, ctx.companyId));
      await audit(tx, ctx, {
        moduleKey: 'core', entity: 'company', entityId: ctx.companyId, action: 'update',
        before: { name: ctx.companyName }, after: { name },
      });
    });
  }
}
