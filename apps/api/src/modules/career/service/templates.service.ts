import { Inject, Injectable, NotFoundException } from '@nestjs/common';
import { and, asc, eq } from 'drizzle-orm';
import { audit } from '../../../core/audit/audit.js';
import type { Ctx } from '../../../core/auth/context.js';
import { dayIn, showDay } from '../../../core/dates.js';
import type { Database, Tx } from '../../../core/db/client.js';
import { DB } from '../../../core/db/db.module.js';
import { templates } from '../db/schema.js';
import { ApplicationsService } from './applications.service.js';

export type TemplateInput = Pick<typeof templates.$inferSelect, 'name' | 'language' | 'content'>;
const mine = (ctx: Ctx) => and(eq(templates.companyId, ctx.companyId), eq(templates.userId, ctx.userId));
const view = { id: templates.id, name: templates.name, language: templates.language, content: templates.content };

@Injectable()
export class TemplatesService {
  constructor(
    @Inject(DB) private readonly db: Database,
    @Inject(ApplicationsService) private readonly applications: ApplicationsService,
  ) {}

  list(ctx: Ctx) { return this.db.select(view).from(templates).where(mine(ctx)).orderBy(asc(templates.name)); }

  async get(ctx: Ctx, id: string) {
    const [row] = await this.db.select(view).from(templates).where(and(mine(ctx), eq(templates.id, id)));
    if (!row) throw new NotFoundException('Şablon tapılmadı');
    return row;
  }

  async create(ctx: Ctx, input: TemplateInput) {
    return this.db.transaction(async (tx) => {
      const [row] = await tx.insert(templates).values({ ...input, companyId: ctx.companyId, userId: ctx.userId }).returning({ id: templates.id });
      await this.log(tx, ctx, row!.id, 'create', undefined, input);
      return { id: row!.id };
    });
  }

  async update(ctx: Ctx, id: string, input: Partial<TemplateInput>) {
    await this.db.transaction(async (tx) => {
      const { name, language, content } = await this.lock(tx, ctx, id);
      await tx.update(templates).set({ ...input, updatedAt: new Date() }).where(eq(templates.id, id));
      await this.log(tx, ctx, id, 'update', { name, language, content }, input);
    });
  }

  async remove(ctx: Ctx, id: string) {
    await this.db.transaction(async (tx) => {
      const { name, language, content } = await this.lock(tx, ctx, id);
      await tx.delete(templates).where(eq(templates.id, id));
      await this.log(tx, ctx, id, 'delete', { name, language, content });
    });
  }

  /** Tanınmayan `{...}` olduğu kimi qalır ki, unudulan yer mətndə görünsün. */
  async render(ctx: Ctx, id: string, applicationId: string) {
    const [template, application] = [await this.get(ctx, id), await this.applications.get(ctx, applicationId)];
    const values: Record<string, string> = {
      sirket: application.employerName, vezife: application.title, ad: ctx.fullName, tarix: showDay(dayIn(ctx.timezone)),
    };
    return { text: template.content.replace(/\{(\w+)\}/g, (whole, key: string) => values[key] ?? whole) };
  }

  private async lock(tx: Tx, ctx: Ctx, id: string) {
    const [row] = await tx.select().from(templates).where(and(mine(ctx), eq(templates.id, id))).for('update');
    if (!row) throw new NotFoundException('Şablon tapılmadı');
    return row;
  }

  private log(tx: Tx, ctx: Ctx, entityId: string, action: string, before: unknown, after?: unknown) {
    return audit(tx, ctx, { moduleKey: 'career', entity: 'template', entityId, action, before, after, privateToUserId: ctx.userId });
  }
}
