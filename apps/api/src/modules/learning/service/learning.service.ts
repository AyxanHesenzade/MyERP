import { BadRequestException, ConflictException, Inject, Injectable, NotFoundException } from '@nestjs/common';
import { and, asc, desc, eq, lte } from 'drizzle-orm';
import { audit } from '../../../core/audit/audit.js';
import type { Ctx } from '../../../core/auth/context.js';
import { addDays, dayIn, showNear } from '../../../core/dates.js';
import type { Database, Tx } from '../../../core/db/client.js';
import { DB } from '../../../core/db/db.module.js';
import type { TodayItem } from '../../../core/registry/manifest.js';
import { entries, tracks } from '../db/schema.js';

type Track = typeof tracks.$inferSelect;
export interface TrackInput { name: string; status: Track['status'] }
export interface EntryInput { trackId: string; topic: string; note?: string | null; onDay?: string }

/** Mövzu keçiləndən və ya son təkrardan neçə gün sonra qayıdır. */
const REVIEW_AFTER = [1, 3, 7, 21];
const CALENDAR_DAYS = 35;

/** Dalbadal günlər. Bu gün hələ keçilməyibsə, dünəndən sayılır. */
export function streak(days: Set<string>, today: string): number {
  let day = days.has(today) ? today : addDays(today, -1);
  let n = 0;
  for (; days.has(day); day = addDays(day, -1)) n++;
  return n;
}

/** Öyrənmə şəxsidir: hər sorğu yalnız userin öz yazılarını görür. */
@Injectable()
export class LearningService {
  constructor(@Inject(DB) private readonly db: Database) {}

  async overview(ctx: Ctx) {
    const today = dayIn(ctx.timezone);
    const [list, rows] = await Promise.all([
      this.db.select().from(tracks).where(mine(ctx)).orderBy(asc(tracks.status), asc(tracks.createdAt)),
      this.db.select({ trackId: entries.trackId, onDay: entries.onDay, topic: entries.topic }).from(entries)
        .innerJoin(tracks, eq(tracks.id, entries.trackId)).where(mine(ctx)).orderBy(desc(entries.onDay), desc(entries.createdAt)),
    ]);
    const from = addDays(today, 1 - CALENDAR_DAYS);
    const counts = new Map<string, number>();
    for (const r of rows) if (r.onDay >= from) counts.set(r.onDay, (counts.get(r.onDay) ?? 0) + 1);
    return {
      today, streak: streak(new Set(rows.map((r) => r.onDay)), today),
      calendar: Array.from({ length: CALENDAR_DAYS }, (_, i) => addDays(from, i)).map((day) => ({ day, count: counts.get(day) ?? 0 })),
      tracks: list.map((t) => {
        const own = rows.filter((r) => r.trackId === t.id);
        return {
          id: t.id, name: t.name, status: t.status, total: own.length, lastTopic: own[0]?.topic ?? null, lastDay: own[0]?.onDay ?? null,
          doneToday: own[0]?.onDay === today, streak: streak(new Set(own.map((r) => r.onDay)), today),
        };
      }),
    };
  }

  async list(ctx: Ctx, trackId: string) {
    const rows = await this.db.select({ entry: entries }).from(entries).innerJoin(tracks, eq(tracks.id, entries.trackId))
      .where(and(mine(ctx), eq(entries.trackId, trackId))).orderBy(desc(entries.onDay), desc(entries.createdAt));
    return rows.map(({ entry: e }) => ({ id: e.id, trackId: e.trackId, onDay: e.onDay, topic: e.topic, note: e.note, reviewOn: e.reviewOn }));
  }

  /** Vaxtı çatmış təkrarlar. Dayandırılmış istiqamətinki çıxmır. */
  async reviews(ctx: Ctx, day = dayIn(ctx.timezone)) {
    return this.db.select({ id: entries.id, track: tracks.name, topic: entries.topic, note: entries.note, onDay: entries.onDay, reviewOn: entries.reviewOn })
      .from(entries).innerJoin(tracks, eq(tracks.id, entries.trackId))
      .where(and(mine(ctx), eq(tracks.status, 'active'), lte(entries.reviewOn, day))).orderBy(asc(entries.reviewOn), asc(entries.createdAt));
  }

  async today(ctx: Ctx, day: string): Promise<TodayItem[]> {
    return (await this.reviews(ctx, day)).map((r) => ({
      type: 'review_due', severity: 'normal', priority: 75, on: r.reviewOn!, title: `Təkrar et: ${r.topic}`,
      detail: `${r.track}, keçilib: ${showNear(r.onDay, day)}`, link: '/learning',
    }));
  }

  async morning(ctx: Ctx): Promise<string[]> {
    const left = (await this.overview(ctx)).tracks.filter((t) => t.status === 'active' && !t.doneToday).map((t) => t.name);
    return left.length ? [`Bu gün öyrən: ${left.join(', ')}`] : [];
  }

  createTrack(ctx: Ctx, input: TrackInput) {
    return this.db.transaction(async (tx) => {
      const [row] = await tx.insert(tracks).values({ ...input, companyId: ctx.companyId, userId: ctx.userId }).returning({ id: tracks.id });
      await this.log(tx, ctx, 'track', row!.id, 'create', undefined, input);
      return { id: row!.id };
    });
  }

  async updateTrack(ctx: Ctx, id: string, input: Partial<TrackInput>) {
    await this.db.transaction(async (tx) => {
      const row = await this.track(tx, ctx, id);
      await tx.update(tracks).set({ ...input, updatedAt: new Date() }).where(eq(tracks.id, id));
      await this.log(tx, ctx, 'track', id, 'update', pick(row, input), input);
    });
  }

  async removeTrack(ctx: Ctx, id: string) {
    await this.db.transaction(async (tx) => {
      const row = await this.track(tx, ctx, id);
      if (await tx.$count(entries, eq(entries.trackId, id))) throw new ConflictException('Bu istiqamətdə mövzular var, onu dayandıra bilərsən');
      await tx.delete(tracks).where(eq(tracks.id, id));
      await this.log(tx, ctx, 'track', id, 'delete', { name: row.name });
    });
  }

  createEntry(ctx: Ctx, input: EntryInput) {
    const onDay = this.pastDay(ctx, input.onDay);
    return this.db.transaction(async (tx) => {
      await this.track(tx, ctx, input.trackId);
      const [row] = await tx.insert(entries).values({ ...input, onDay, companyId: ctx.companyId, reviewOn: addDays(onDay, REVIEW_AFTER[0]!) })
        .returning({ id: entries.id });
      await this.log(tx, ctx, 'entry', row!.id, 'create', undefined, { ...input, onDay });
      return { id: row!.id };
    });
  }

  async updateEntry(ctx: Ctx, id: string, input: Partial<Omit<EntryInput, 'trackId'>>) {
    if (input.onDay) this.pastDay(ctx, input.onDay);
    await this.db.transaction(async (tx) => {
      const row = await this.entry(tx, ctx, id);
      const moved = input.onDay && input.onDay !== row.onDay && row.reviewStep === 0 && row.reviewOn;
      await tx.update(entries).set({ ...input, updatedAt: new Date(), ...(moved && { reviewOn: addDays(input.onDay!, REVIEW_AFTER[0]!) }) })
        .where(eq(entries.id, id));
      await this.log(tx, ctx, 'entry', id, 'update', pick(row, input), input);
    });
  }

  async removeEntry(ctx: Ctx, id: string) {
    await this.db.transaction(async (tx) => {
      const row = await this.entry(tx, ctx, id);
      await tx.delete(entries).where(eq(entries.id, id));
      await this.log(tx, ctx, 'entry', id, 'delete', { topic: row.topic, onDay: row.onDay, note: row.note });
    });
  }

  /** Xatırlayanda aralıq uzanır, unudanda əvvəldən başlayır. */
  async review(ctx: Ctx, id: string, remembered: boolean) {
    const today = dayIn(ctx.timezone);
    await this.db.transaction(async (tx) => {
      const row = await this.entry(tx, ctx, id);
      if (!row.reviewOn || row.reviewOn > today) throw new ConflictException('Bu mövzunun təkrarı artıq yazılıb');
      const reviewStep = remembered ? row.reviewStep + 1 : 0;
      const wait = REVIEW_AFTER[reviewStep];
      const next = { reviewStep, reviewOn: wait === undefined ? null : addDays(today, wait) };
      await tx.update(entries).set({ ...next, updatedAt: new Date() }).where(eq(entries.id, id));
      await this.log(tx, ctx, 'entry', id, 'update', pick(row, next), next);
    });
  }

  private pastDay(ctx: Ctx, day?: string): string {
    const today = dayIn(ctx.timezone);
    if (day && day > today) throw new BadRequestException('Gələcək günə yazmaq olmaz');
    return day ?? today;
  }

  private async track(tx: Tx, ctx: Ctx, id: string): Promise<Track> {
    const [row] = await tx.select().from(tracks).where(and(mine(ctx), eq(tracks.id, id))).for('update');
    if (!row) throw new NotFoundException('İstiqamət tapılmadı');
    return row;
  }

  private async entry(tx: Tx, ctx: Ctx, id: string) {
    const [row] = await tx.select({ entry: entries }).from(entries).innerJoin(tracks, eq(tracks.id, entries.trackId))
      .where(and(mine(ctx), eq(entries.id, id))).for('update');
    if (!row) throw new NotFoundException('Mövzu tapılmadı');
    return row.entry;
  }

  private log(tx: Tx, ctx: Ctx, entity: string, entityId: string, action: string, before: unknown, after?: unknown) {
    return audit(tx, ctx, { moduleKey: 'learning', entity, entityId, action, before, after, privateToUserId: ctx.userId });
  }
}

const mine = (ctx: Ctx) => and(eq(tracks.companyId, ctx.companyId), eq(tracks.userId, ctx.userId));
const pick = (row: object, input: object) => Object.fromEntries(Object.keys(input).map((k) => [k, row[k as keyof typeof row]]));
