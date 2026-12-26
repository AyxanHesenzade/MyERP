import { BadRequestException, Inject, Injectable, NotFoundException } from '@nestjs/common';
import { and, asc, desc, eq, gte, isNull, min, ne, sql } from 'drizzle-orm';
import { audit } from '../../../core/audit/audit.js';
import type { Ctx } from '../../../core/auth/context.js';
import { ContactsService, type ContactInput } from '../../../core/contacts/contacts.service.js';
import { addDays, dayIn, showDay } from '../../../core/dates.js';
import type { Database, Tx } from '../../../core/db/client.js';
import { DB } from '../../../core/db/db.module.js';
import { contacts } from '../../../core/db/schema.js';
import { applicationEvents as events, applications, applicationStages as stages, interviews } from '../db/schema.js';

type Application = typeof applications.$inferSelect;
type Stage = typeof stages.$inferSelect;
type InterviewType = 'phone' | 'online' | 'onsite';
type InterviewResult = 'passed' | 'failed' | 'cancelled';

export interface ApplicationInput {
  title: string; employerName: string; url?: string | null; stageId?: string;
  contractType?: Application['contractType']; offeredSalary?: string | null; currency?: string;
  appliedOn?: string | null; nextActionOn?: string | null; contact?: ContactInput | null; note?: string | null;
}
export interface InterviewInput { scheduledAt: Date; type: InterviewType; place?: string | null; note?: string | null }

const MODULE = 'career';
const FOLLOW_UP_DAYS = 5;
const STAGES: Pick<Stage, 'key' | 'name' | 'category'>[] = [
  { key: 'draft', name: 'Hazırlanır', category: 'active' },
  { key: 'sent', name: 'Göndərildi', category: 'active' },
  { key: 'interview', name: 'Müsahibə', category: 'active' },
  { key: 'offer', name: 'Təklif', category: 'active' },
  { key: 'won', name: 'Qəbul', category: 'won' },
  { key: 'rejected', name: 'Rədd', category: 'lost' },
  { key: 'no_reply', name: 'Cavab yoxdur', category: 'lost' },
];
const TYPE_TEXT: Record<InterviewType, string> = { phone: 'telefonla', online: 'onlayn', onsite: 'yerində' };
const RESULT_TEXT: Record<InterviewResult, string> = { passed: 'keçdi', failed: 'keçmədi', cancelled: 'ləğv olundu' };

/** Karyera həmişə şəxsidir: görünüş hüququnun yeganə yeri. */
export const mine = (ctx: Ctx) => and(eq(applications.companyId, ctx.companyId), eq(applications.userId, ctx.userId));

@Injectable()
export class ApplicationsService {
  constructor(
    @Inject(DB) private readonly db: Database,
    @Inject(ContactsService) private readonly contacts: ContactsService,
  ) {}

  /** Şirkətin mərhələsi yoxdursa, ilkin siyahını yazır. */
  async setup(tx: Tx, companyId: string) {
    if (await tx.$count(stages, eq(stages.companyId, companyId))) return;
    await tx.insert(stages).values(STAGES.map((s, i) => ({ ...s, companyId, sortOrder: i + 1 })));
  }

  stages(ctx: Ctx) {
    return this.db.select({ id: stages.id, name: stages.name, category: stages.category, sortOrder: stages.sortOrder })
      .from(stages).where(eq(stages.companyId, ctx.companyId)).orderBy(asc(stages.sortOrder));
  }

  async list(ctx: Ctx, state: 'active' | 'closed' | 'all', id?: string) {
    const upcoming = this.db.select({ applicationId: interviews.applicationId, at: min(interviews.scheduledAt).as('at') })
      .from(interviews).where(and(isNull(interviews.result), gte(interviews.scheduledAt, new Date())))
      .groupBy(interviews.applicationId).as('upcoming');
    const rows = await this.db.select({
      id: applications.id, title: applications.title, employerName: applications.employerName, url: applications.url,
      stage: { id: stages.id, name: stages.name, category: stages.category },
      contractType: applications.contractType, offeredSalary: applications.offeredSalary, currency: applications.currency,
      appliedOn: applications.appliedOn, nextActionOn: applications.nextActionOn,
      contact: { name: contacts.name, phone: contacts.phone, email: contacts.email },
      note: applications.note, nextInterviewAt: upcoming.at, updatedAt: applications.updatedAt,
    }).from(applications).innerJoin(stages, eq(stages.id, applications.stageId))
      .leftJoin(contacts, eq(contacts.id, applications.contactId)).leftJoin(upcoming, eq(upcoming.applicationId, applications.id))
      .where(and(mine(ctx), id ? eq(applications.id, id) : undefined,
        state === 'all' ? undefined : state === 'active' ? eq(stages.category, 'active') : ne(stages.category, 'active')))
      .orderBy(desc(applications.updatedAt));
    return rows;
  }

  async get(ctx: Ctx, id: string) {
    const [application] = await this.list(ctx, 'all', id);
    if (!application) throw new NotFoundException('Müraciət tapılmadı');
    const [history, meetings] = await Promise.all([
      this.db.select({ id: events.id, type: events.type, text: events.text, at: events.createdAt }).from(events)
        .where(eq(events.applicationId, id)).orderBy(desc(events.createdAt), desc(events.id)),
      this.db.select({
        id: interviews.id, scheduledAt: interviews.scheduledAt, type: interviews.type, place: interviews.place,
        note: interviews.note, result: interviews.result,
      }).from(interviews).where(eq(interviews.applicationId, id)).orderBy(asc(interviews.scheduledAt)),
    ]);
    return { ...application, events: history, interviews: meetings };
  }

  async create(ctx: Ctx, input: ApplicationInput) {
    return this.db.transaction(async (tx) => {
      const stage = await this.stage(tx, ctx, input.stageId);
      const { contact, stageId: _s, ...fields } = input;
      const [row] = await tx.insert(applications).values({
        ...fields, ...this.stageDates(ctx, stage, null, input), currency: input.currency ?? ctx.baseCurrency,
        contactId: contact ? await this.contacts.resolve(tx, ctx, contact, 'private') : null,
        stageId: stage.id, companyId: ctx.companyId, userId: ctx.userId,
      }).returning({ id: applications.id });
      await this.event(tx, ctx, row!.id, { type: 'created', text: `Müraciət yaradıldı: ${stage.name}`, toStageId: stage.id });
      await this.log(tx, ctx, 'application', row!.id, 'create', input);
      return { id: row!.id };
    });
  }

  async update(ctx: Ctx, id: string, input: Partial<ApplicationInput>) {
    await this.db.transaction(async (tx) => {
      const row = await this.lock(tx, ctx, id);
      const from = await this.stage(tx, ctx, row.stageId);
      const stage = input.stageId ? await this.stage(tx, ctx, input.stageId) : from;
      const { contact, stageId: _s, ...fields } = input;
      await tx.update(applications).set({
        ...fields, ...this.stageDates(ctx, stage, row, input), stageId: stage.id, updatedAt: new Date(),
        contactId: contact === undefined ? undefined : contact && (await this.contacts.resolve(tx, ctx, contact, 'private')),
      }).where(eq(applications.id, id));
      if (stage.id !== from.id) {
        await this.event(tx, ctx, id, { type: 'stage', text: `${from.name} → ${stage.name}`, fromStageId: from.id, toStageId: stage.id });
      }
      const { contact: _c, ...plain } = input;
      await this.log(tx, ctx, 'application', id, 'update', input,
        Object.fromEntries(Object.keys(plain).map((k) => [k, row[k as keyof Application]])));
    });
  }

  async addNote(ctx: Ctx, id: string, text: string) {
    return this.db.transaction(async (tx) => {
      await this.lock(tx, ctx, id);
      const eventId = await this.event(tx, ctx, id, { type: 'note', text });
      await this.touch(tx, id);
      await this.log(tx, ctx, 'application', id, 'note', { text });
      return { id: eventId };
    });
  }

  async addInterview(ctx: Ctx, applicationId: string, input: InterviewInput) {
    return this.db.transaction(async (tx) => {
      await this.lock(tx, ctx, applicationId);
      const [row] = await tx.insert(interviews).values({ ...input, companyId: ctx.companyId, applicationId }).returning({ id: interviews.id });
      await this.event(tx, ctx, applicationId, {
        type: 'interview', text: `Müsahibə: ${this.when(ctx, input.scheduledAt)}, ${TYPE_TEXT[input.type]}`,
      });
      await this.touch(tx, applicationId);
      await this.log(tx, ctx, 'interview', row!.id, 'create', input);
      return { id: row!.id };
    });
  }

  async updateInterview(ctx: Ctx, id: string, input: Partial<InterviewInput> & { result?: InterviewResult | null }) {
    await this.db.transaction(async (tx) => {
      const [found] = await tx.select({ applicationId: interviews.applicationId }).from(interviews)
        .innerJoin(applications, eq(applications.id, interviews.applicationId)).where(and(eq(interviews.id, id), mine(ctx)));
      if (!found) throw new NotFoundException('Müsahibə tapılmadı');
      await this.lock(tx, ctx, found.applicationId);
      const [row] = await tx.select().from(interviews).where(eq(interviews.id, id));
      await tx.update(interviews).set({ ...input, updatedAt: new Date() }).where(eq(interviews.id, id));
      if (input.scheduledAt && input.scheduledAt.getTime() !== row!.scheduledAt.getTime()) {
        await this.event(tx, ctx, found.applicationId, {
          type: 'interview', text: `Müsahibənin vaxtı dəyişdi: ${this.when(ctx, input.scheduledAt)}`,
        });
      }
      if (input.result && input.result !== row!.result) {
        await this.event(tx, ctx, found.applicationId, { type: 'interview', text: `Müsahibənin nəticəsi: ${RESULT_TEXT[input.result]}` });
      }
      await this.touch(tx, found.applicationId);
      await this.log(tx, ctx, 'interview', id, 'update', input,
        Object.fromEntries(Object.keys(input).map((k) => [k, row![k as keyof typeof row]])));
    });
  }

  /** Nəticəsi yazılmamış, hələ olmamış müsahibələr. Bağlanmış müraciətinki çıxmır. */
  upcoming(ctx: Ctx) {
    return this.db.select({
      id: interviews.id, applicationId: applications.id, title: applications.title, employerName: applications.employerName,
      scheduledAt: interviews.scheduledAt, type: interviews.type, place: interviews.place,
    }).from(interviews).innerJoin(applications, eq(applications.id, interviews.applicationId))
      .innerJoin(stages, eq(stages.id, applications.stageId))
      .where(and(mine(ctx), eq(stages.category, 'active'), isNull(interviews.result), gte(interviews.scheduledAt, new Date())))
      .orderBy(asc(interviews.scheduledAt));
  }

  /** Göndəriləndə tarix və xatırlatma qoyulur, bağlananda xatırlatma silinir. */
  private stageDates(ctx: Ctx, stage: Stage, before: Application | null, input: Partial<ApplicationInput>) {
    if (stage.category !== 'active') return { nextActionOn: null };
    if (stage.key !== 'sent' || before?.stageId === stage.id) return {};
    const today = dayIn(ctx.timezone);
    return {
      appliedOn: (input.appliedOn === undefined ? before?.appliedOn : input.appliedOn) ?? today,
      nextActionOn: input.nextActionOn === undefined ? addDays(today, FOLLOW_UP_DAYS) : input.nextActionOn,
    };
  }

  private async stage(tx: Tx, ctx: Ctx, id?: string) {
    const [row] = await tx.select().from(stages).where(and(eq(stages.companyId, ctx.companyId), id ? eq(stages.id, id) : undefined))
      .orderBy(asc(stages.sortOrder)).limit(1);
    if (!row) throw new BadRequestException('Belə mərhələ yoxdur');
    return row;
  }

  private async lock(tx: Tx, ctx: Ctx, id: string) {
    const [row] = await tx.select().from(applications).where(and(mine(ctx), eq(applications.id, id))).for('update');
    if (!row) throw new NotFoundException('Müraciət tapılmadı');
    return row;
  }

  private async event(tx: Tx, ctx: Ctx, applicationId: string, e: Pick<typeof events.$inferInsert, 'type' | 'text' | 'fromStageId' | 'toStageId'>) {
    // Bir transaction-da `now()` dəyişmir, sıra üçün real vaxt lazımdır.
    const [row] = await tx.insert(events).values({ ...e, companyId: ctx.companyId, applicationId, createdAt: sql`clock_timestamp()` })
      .returning({ id: events.id });
    return row!.id;
  }

  private touch(tx: Tx, id: string) {
    return tx.update(applications).set({ updatedAt: new Date() }).where(eq(applications.id, id));
  }

  private when(ctx: Ctx, at: Date) {
    const time = new Intl.DateTimeFormat('en-GB', { timeZone: ctx.timezone, hour: '2-digit', minute: '2-digit' }).format(at);
    return `${showDay(dayIn(ctx.timezone, at))} ${time}`;
  }

  private log(tx: Tx, ctx: Ctx, entity: string, entityId: string, action: string, after: unknown, before?: unknown) {
    return audit(tx, ctx, { moduleKey: MODULE, entity, entityId, action, before, after, privateToUserId: ctx.userId });
  }
}
