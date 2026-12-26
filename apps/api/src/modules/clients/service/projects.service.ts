import { BadRequestException, ConflictException, Inject, Injectable, NotFoundException } from '@nestjs/common';
import { and, asc, eq, or, sql } from 'drizzle-orm';
import { audit } from '../../../core/audit/audit.js';
import { AuthService } from '../../../core/auth/auth.service.js';
import type { Ctx } from '../../../core/auth/context.js';
import { ContactsService, type ContactInput } from '../../../core/contacts/contacts.service.js';
import { addDays, showNear } from '../../../core/dates.js';
import type { Database, Tx } from '../../../core/db/client.js';
import { DB } from '../../../core/db/db.module.js';
import { contacts } from '../../../core/db/schema.js';
import { fromCents, toCents } from '../../../core/money.js';
import type { TodayItem } from '../../../core/registry/manifest.js';
import { AccountsService } from '../../finance/service/accounts.service.js';
import { TransactionsService } from '../../finance/service/transactions.service.js';
import { projects } from '../db/schema.js';

type Project = typeof projects.$inferSelect;
export interface ProjectInput {
  client: ContactInput; name: string; price?: string | null; currency?: string; dueOn?: string | null; status: Project['status'];
  link?: string | null; note?: string | null; visibility: Project['visibility'];
}
const MODULE = 'clients';
const REMIND_DAYS = 3;

/** Görünüş hüququnun yeganə yeri. */
const visible = (ctx: Ctx) => and(
  eq(projects.companyId, ctx.companyId), or(eq(projects.visibility, 'shared'), eq(projects.ownerUserId, ctx.userId)));

@Injectable()
export class ProjectsService {
  constructor(
    @Inject(DB) private readonly db: Database,
    @Inject(AuthService) private readonly auth: AuthService,
    @Inject(ContactsService) private readonly contacts: ContactsService,
    @Inject(AccountsService) private readonly accounts: AccountsService,
    @Inject(TransactionsService) private readonly transactions: TransactionsService,
  ) {}

  /** `paid` və `remaining` Maliyyəni görməyən user üçün `null`-dur. */
  async list(ctx: Ctx) {
    const [rows, canSee] = await Promise.all([
      this.db.select({ project: projects, contact: contacts }).from(projects).innerJoin(contacts, eq(contacts.id, projects.contactId))
        .where(visible(ctx)).orderBy(sql`${projects.dueOn} ASC NULLS LAST`, asc(projects.createdAt)),
      this.auth.moduleAccess(ctx, 'finance').then((a) => a !== 'none'),
    ]);
    const payments = canSee ? await this.transactions.bySource(ctx, MODULE, rows.map((r) => r.project.id)) : [];
    return rows.map(({ project: p, contact: c }) => {
      const mine = payments.filter((x) => x.sourceId === p.id);
      const paid = mine.reduce((n, x) => n + toCents(x.amount), 0n);
      const left = p.price === null ? null : toCents(p.price) - paid;
      return {
        id: p.id, name: p.name, client: { id: c.id, name: c.name, phone: c.phone, email: c.email }, price: p.price, currency: p.currency,
        paid: canSee ? fromCents(paid) : null, remaining: canSee && left !== null ? fromCents(left > 0n ? left : 0n) : null,
        dueOn: p.dueOn, status: p.status, link: p.link, note: p.note, visibility: p.visibility,
        payments: mine.map(({ sourceId: _s, ...x }) => x),
      };
    });
  }

  create(ctx: Ctx, { client, ...input }: ProjectInput) {
    return this.db.transaction(async (tx) => {
      const contactId = await this.contacts.resolve(tx, ctx, client, input.visibility);
      const [row] = await tx.insert(projects).values({
        ...input, currency: input.currency ?? ctx.baseCurrency, contactId, companyId: ctx.companyId, createdBy: ctx.userId,
        ownerUserId: input.visibility === 'private' ? ctx.userId : null,
      }).returning();
      await this.log(tx, ctx, row!, 'create', undefined, { ...input, client: client.name });
      return { id: row!.id };
    });
  }

  async update(ctx: Ctx, id: string, { client, ...input }: Partial<Omit<ProjectInput, 'visibility'>>) {
    await this.db.transaction(async (tx) => {
      const row = await this.lock(tx, ctx, id);
      if (input.currency && input.currency !== row.currency && (await this.transactions.hasSource(tx, ctx, MODULE, id))) {
        throw new BadRequestException('Ödənişi olan layihənin valyutası dəyişmir');
      }
      const contactId = client ? await this.contacts.resolve(tx, ctx, client, row.visibility) : undefined;
      await tx.update(projects).set({ ...input, contactId, updatedAt: new Date() }).where(eq(projects.id, id));
      await this.log(tx, ctx, row, 'update', Object.fromEntries(Object.keys(input).map((k) => [k, row[k as keyof Project]])),
        { ...input, ...(client && { client: client.name }) });
    });
  }

  async remove(ctx: Ctx, id: string) {
    await this.db.transaction(async (tx) => {
      const row = await this.lock(tx, ctx, id);
      if (await this.transactions.hasSource(tx, ctx, MODULE, id)) throw new ConflictException('Ödənişi olan layihə silinmir, "Ləğv olunub" et');
      await tx.delete(projects).where(eq(projects.id, id));
      await this.log(tx, ctx, row, 'delete', { name: row.name, price: row.price });
    });
  }

  /** Ödəniş maliyyədə gəlirdir. Səhv yazılıbsa, orada ləğv olunur və buradan da düşür. */
  async pay(ctx: Ctx, id: string, input: { amount: string; accountId?: string }, key?: string) {
    await this.auth.requireWrite(ctx, 'finance', 'Ödəniş yazmaq üçün Maliyyə şöbəsinə yazma hüququ lazımdır');
    return this.db.transaction(async (tx) => {
      const row = await this.lock(tx, ctx, id);
      const account = await this.accounts.require(tx, ctx, input.accountId);
      if (account.currency !== row.currency) throw new BadRequestException(`Layihənin valyutası ${row.currency}-dir, həmin valyutada hesab seç`);
      if (account.visibility === 'private' && row.visibility === 'shared') throw new BadRequestException('Ortaq layihənin ödənişi ortaq hesaba yazılır');
      const [contact] = await tx.select({ name: contacts.name }).from(contacts).where(eq(contacts.id, row.contactId));
      const hidden = row.visibility === 'private' && account.visibility === 'shared';
      return this.transactions.record(tx, ctx, 'income', {
        amount: input.amount, accountId: account.id, description: hidden ? 'Şəxsi gəlir' : `${contact!.name}: ${row.name}`, source: { module: MODULE, id },
      }, { channel: 'web', idempotencyKey: key });
    });
  }

  async today(ctx: Ctx, day: string): Promise<TodayItem[]> {
    return (await this.list(ctx)).flatMap((p): TodayItem[] => {
      const link = `/clients/${p.id}`;
      const title = `${p.client.name}: ${p.name}`;
      if (p.status === 'active' && p.dueOn && p.dueOn <= addDays(day, REMIND_DAYS)) {
        const late = p.dueOn < day;
        return [{
          type: 'project_due', severity: late ? 'high' : 'normal', priority: 35, on: p.dueOn, title, link,
          detail: late ? `Təhvil vaxtı keçib: ${showNear(p.dueOn, day)}` : `Təhvil: ${showNear(p.dueOn, day)}`,
        }];
      }
      if (p.status === 'done' && p.remaining && toCents(p.remaining) > 0n) {
        return [{ type: 'payment_waiting', severity: 'normal', priority: 55, on: p.dueOn ?? day, title, detail: `Ödəniş gözlənir: ${p.remaining} ${p.currency}`, link }];
      }
      return [];
    });
  }

  private async lock(tx: Tx, ctx: Ctx, id: string) {
    const [row] = await tx.select().from(projects).where(and(visible(ctx), eq(projects.id, id))).for('update');
    if (!row) throw new NotFoundException('Layihə tapılmadı');
    return row;
  }

  private log(tx: Tx, ctx: Ctx, row: Project, action: string, before: unknown, after?: unknown) {
    return audit(tx, ctx, { moduleKey: MODULE, entity: 'project', entityId: row.id, action, before, after, privateToUserId: row.ownerUserId });
  }
}
