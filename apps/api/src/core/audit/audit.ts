import type { Scope } from '../auth/context.js';
import type { Tx } from '../db/client.js';
import { auditLog } from '../db/schema.js';

/** Dəyişikliklə eyni transaction-da çağırılır. Parol və token ötürülmür. */
export async function audit(tx: Tx, ctx: Scope, entry: {
  moduleKey: string; entity: string; entityId: string; action: string;
  before?: unknown; after?: unknown; privateToUserId?: string | null;
}) {
  await tx.insert(auditLog).values({
    companyId: ctx.companyId, userId: ctx.actor === 'system' ? null : ctx.userId, actor: ctx.actor ?? 'user', ...entry,
  });
}
