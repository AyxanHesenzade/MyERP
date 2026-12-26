import { Controller, Get, Inject, Query } from '@nestjs/common';
import { and, desc, eq, isNull, lt, or } from 'drizzle-orm';
import { z } from 'zod';
import { AdminOnly, CurrentCtx, type Ctx } from '../auth/context.js';
import type { Database } from '../db/client.js';
import { DB } from '../db/db.module.js';
import { auditLog, users } from '../db/schema.js';
import { ZodPipe } from '../zod.pipe.js';

const listQuery = z.strictObject({
  limit: z.coerce.number().int().min(1).max(200).default(50),
  cursor: z.string().regex(/^\d{1,18}$/, 'Səhv cursor').transform(BigInt).optional(),
});

@AdminOnly()
@Controller('audit')
export class AuditController {
  constructor(@Inject(DB) private readonly db: Database) {}

  @Get()
  async list(@CurrentCtx() ctx: Ctx, @Query(new ZodPipe(listQuery)) q: z.infer<typeof listQuery>) {
    const rows = await this.db.select({
      id: auditLog.id, at: auditLog.createdAt, user: users.fullName, moduleKey: auditLog.moduleKey, entity: auditLog.entity,
      entityId: auditLog.entityId, action: auditLog.action, before: auditLog.before, after: auditLog.after,
    }).from(auditLog).leftJoin(users, eq(users.id, auditLog.userId))
      .where(and(
        eq(auditLog.companyId, ctx.companyId),
        or(isNull(auditLog.privateToUserId), eq(auditLog.privateToUserId, ctx.userId)),
        q.cursor === undefined ? undefined : lt(auditLog.id, q.cursor)))
      .orderBy(desc(auditLog.id)).limit(q.limit + 1);
    const items = rows.slice(0, q.limit).map((r) => ({ ...r, id: String(r.id) }));
    return { items, nextCursor: rows.length > q.limit ? items.at(-1)!.id : null };
  }
}
