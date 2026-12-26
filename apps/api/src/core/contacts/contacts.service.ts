import { Injectable } from '@nestjs/common';
import { and, eq, isNull, sql } from 'drizzle-orm';
import type { Scope } from '../auth/context.js';
import type { Tx } from '../db/client.js';
import { contacts } from '../db/schema.js';

export interface ContactInput { name: string; phone?: string | null; email?: string | null }

@Injectable()
export class ContactsService {
  /** Adı eyni olan adam təkrar yaradılmır. Şəxsi yazı yalnız şəxsi adamla, ortaq yazı yalnız ortaq adamla bağlanır. */
  async resolve(tx: Tx, ctx: Scope, { name, phone, email }: ContactInput, visibility: 'shared' | 'private') {
    const mine = visibility === 'private';
    const [found] = await tx.select({ id: contacts.id }).from(contacts).where(and(
      eq(contacts.companyId, ctx.companyId), sql`lower(${contacts.name}) = lower(${name})`, isNull(contacts.archivedAt),
      mine ? eq(contacts.ownerUserId, ctx.userId) : eq(contacts.visibility, 'shared'))).limit(1);
    if (found) {
      if (phone !== undefined || email !== undefined) {
        await tx.update(contacts).set({ phone, email }).where(eq(contacts.id, found.id));
      }
      return found.id;
    }
    const [row] = await tx.insert(contacts).values({
      companyId: ctx.companyId, name, phone, email, visibility, ownerUserId: mine ? ctx.userId : null, createdBy: ctx.userId,
    }).returning({ id: contacts.id });
    return row!.id;
  }
}
