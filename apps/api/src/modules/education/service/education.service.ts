import { BadRequestException, ConflictException, Inject, Injectable, NotFoundException } from '@nestjs/common';
import { and, asc, eq, sql } from 'drizzle-orm';
import { audit } from '../../../core/audit/audit.js';
import type { Ctx } from '../../../core/auth/context.js';
import { addDays, dayIn, instantOf, showNear } from '../../../core/dates.js';
import type { Database, Tx } from '../../../core/db/client.js';
import { DB } from '../../../core/db/db.module.js';
import { fromCents, toCents } from '../../../core/money.js';
import type { TodayItem } from '../../../core/registry/manifest.js';
import { changes, courses, programs, slots, works } from '../db/schema.js';

type Program = typeof programs.$inferSelect;
type Course = typeof courses.$inferSelect;
type Work = typeof works.$inferSelect;
export interface ProgramInput {
  level: Program['level']; name: string; school: string; period?: string | null; timezone: string; gpa?: string | null; status: Program['status'];
}
export interface SlotInput { weekday: number; startsAt: string; endsAt: string }
export interface CourseInput {
  programId: string; name: string; teacher?: string | null; term?: string | null; link?: string | null; note?: string | null;
  startsOn?: string | null; endsOn?: string | null; grade?: string | null; status: Course['status']; slots?: SlotInput[];
}
export interface WorkInput {
  kind: Work['kind']; title: string; dueOn?: string | null; startsAt?: string | null; weight?: string | null; score?: string | null; done?: boolean;
}
export interface ChangeInput { kind: 'cancelled' | 'extra'; onDay: string; startsAt?: string; endsAt?: string }
export interface Lesson {
  courseId: string; course: string; teacher: string | null; link: string | null; day: string; startsAt: Date; endsAt: Date;
  extra: boolean; cancelled: boolean; changeId: string | null;
}

/** İmtahan bir həftə, tapşırıq üç gün əvvəl xatırladılır. */
const REMIND = { exam: 7, assignment: 3 } as const;
const weekdayOf = (day: string) => new Date(`${day}T00:00:00Z`).getUTCDay() || 7;

/** Faiz yazılıbsa, ona görə; heç birində yoxdursa, sadə orta. Yalnız balı bilinənlər sayılır. */
export function average(list: Pick<Work, 'score' | 'weight'>[]): string | null {
  const scored = list.filter((w) => w.score !== null);
  const weighted = scored.filter((w) => w.weight !== null);
  const used = weighted.length ? weighted.map((w) => [toCents(w.score!), toCents(w.weight!)] as const) : scored.map((w) => [toCents(w.score!), 1n] as const);
  const total = used.reduce((n, [, w]) => n + w, 0n);
  if (!total) return null;
  return fromCents((used.reduce((n, [s, w]) => n + s * w, 0n) * 2n + total) / (total * 2n));
}

/** Təhsil şəxsidir: hər sorğu yalnız userin öz yazılarını görür, admin də başqasınınkını görmür. */
@Injectable()
export class EducationService {
  constructor(@Inject(DB) private readonly db: Database) {}

  async list(ctx: Ctx) {
    const { rows, courseRows, slotRows, workRows } = await this.load(ctx);
    return rows.map((p) => ({
      id: p.id, level: p.level, name: p.name, school: p.school, period: p.period, timezone: p.timezone, gpa: p.gpa, status: p.status,
      courses: courseRows.filter((c) => c.programId === p.id).map((c) => {
        const mine = workRows.filter((w) => w.courseId === c.id);
        return {
          id: c.id, programId: c.programId, name: c.name, teacher: c.teacher, term: c.term, link: c.link, note: c.note,
          startsOn: c.startsOn, endsOn: c.endsOn, grade: c.grade, status: c.status, average: average(mine),
          slots: slotRows.filter((s) => s.courseId === c.id).map(({ id, weekday, startsAt, endsAt }) => ({ id, weekday, startsAt, endsAt })),
          works: mine.map((w) => ({
            id: w.id, kind: w.kind, title: w.title, dueOn: w.dueOn, startsAt: w.startsAt, weight: w.weight, score: w.score, done: !!w.doneAt,
            at: w.dueOn && w.startsAt ? instantOf(w.dueOn, w.startsAt, p.timezone) : null,
          })),
        };
      }),
    }));
  }

  /** `from` və `to` şirkətin günləridir. Dərs gecəyarısına yaxındırsa, orada başqa günə düşə bilər. */
  async schedule(ctx: Ctx, from: string, to: string): Promise<Lesson[]> {
    if (to < from) throw new BadRequestException('Tarix aralığı səhvdir');
    if (addDays(from, 62) < to) throw new BadRequestException('Ən çox iki aylıq cədvəl göstərilir');
    const { rows, courseRows, slotRows, changeRows } = await this.load(ctx);
    const result: Lesson[] = [];
    for (const c of courseRows) {
      const program = rows.find((p) => p.id === c.programId)!;
      if (c.status !== 'active' || program.status !== 'active') continue;
      const own = changeRows.filter((x) => x.courseId === c.id);
      const add = (day: string, startsAt: string, endsAt: string, more: Pick<Lesson, 'extra' | 'cancelled' | 'changeId'>) => {
        const start = instantOf(day, startsAt, program.timezone);
        const here = dayIn(ctx.timezone, start);
        if (here < from || here > to) return;
        result.push({
          courseId: c.id, course: c.name, teacher: c.teacher, link: c.link, day, startsAt: start,
          endsAt: instantOf(day, endsAt, program.timezone), ...more,
        });
      };
      for (let day = addDays(from, -1); day <= addDays(to, 1); day = addDays(day, 1)) {
        if ((c.startsOn && day < c.startsOn) || (c.endsOn && day > c.endsOn)) continue;
        const cancelled = own.find((x) => x.kind === 'cancelled' && x.onDay === day);
        for (const s of slotRows.filter((x) => x.courseId === c.id && x.weekday === weekdayOf(day))) {
          add(day, s.startsAt, s.endsAt, { extra: false, cancelled: !!cancelled, changeId: cancelled?.id ?? null });
        }
      }
      for (const x of own) if (x.kind === 'extra') add(x.onDay, x.startsAt!, x.endsAt!, { extra: true, cancelled: false, changeId: x.id });
    }
    return result.sort((a, b) => a.startsAt.getTime() - b.startsAt.getTime() || a.course.localeCompare(b.course));
  }

  async today(ctx: Ctx, day: string): Promise<TodayItem[]> {
    const { rows, courseRows, workRows } = await this.load(ctx);
    const active = new Set(rows.filter((p) => p.status === 'active').map((p) => p.id));
    return workRows.flatMap((w) => {
      const c = courseRows.find((x) => x.id === w.courseId)!;
      if (!w.dueOn || w.doneAt || w.score !== null || c.status !== 'active' || !active.has(c.programId)) return [];
      if (w.dueOn > addDays(day, REMIND[w.kind]) || (w.kind === 'exam' && w.dueOn < day)) return [];
      const late = w.dueOn < day;
      return [{
        type: w.kind === 'exam' ? 'exam' : 'assignment_due', severity: late || w.dueOn === day ? 'high' as const : 'normal' as const,
        priority: w.kind === 'exam' ? 25 : 45, on: w.dueOn, title: `${c.name}: ${w.title}`,
        detail: late ? `Vaxtı keçib: ${showNear(w.dueOn, day)}` : showNear(w.dueOn, day), link: `/education/courses/${c.id}`,
      }];
    });
  }

  async morning(ctx: Ctx, day: string): Promise<string[]> {
    const time = new Intl.DateTimeFormat('en-GB', { timeZone: ctx.timezone, hour: '2-digit', minute: '2-digit' });
    return (await this.schedule(ctx, day, addDays(day, 1))).filter((l) => !l.cancelled)
      .map((l) => `${showNear(dayIn(ctx.timezone, l.startsAt), day)} ${time.format(l.startsAt)} dərs: ${l.course}`);
  }

  createProgram(ctx: Ctx, input: ProgramInput) {
    return this.db.transaction(async (tx) => {
      const [row] = await tx.insert(programs).values({ ...input, companyId: ctx.companyId, userId: ctx.userId }).returning({ id: programs.id });
      await this.log(tx, ctx, 'program', row!.id, 'create', undefined, input);
      return { id: row!.id };
    });
  }

  async updateProgram(ctx: Ctx, id: string, input: Partial<ProgramInput>) {
    await this.db.transaction(async (tx) => {
      const row = await this.program(tx, ctx, id);
      await tx.update(programs).set({ ...input, updatedAt: new Date() }).where(eq(programs.id, id));
      await this.log(tx, ctx, 'program', id, 'update', pick(row, input), input);
    });
  }

  async removeProgram(ctx: Ctx, id: string) {
    await this.db.transaction(async (tx) => {
      const row = await this.program(tx, ctx, id);
      if (await tx.$count(courses, eq(courses.programId, id))) throw new ConflictException('Əvvəlcə bu təhsilin fənlərini sil');
      await tx.delete(programs).where(eq(programs.id, id));
      await this.log(tx, ctx, 'program', id, 'delete', { name: row.name, school: row.school, period: row.period, gpa: row.gpa });
    });
  }

  createCourse(ctx: Ctx, { slots: times = [], ...input }: CourseInput) {
    checkDates(input.startsOn, input.endsOn);
    return this.db.transaction(async (tx) => {
      await this.program(tx, ctx, input.programId);
      const [row] = await tx.insert(courses).values({ ...input, companyId: ctx.companyId }).returning({ id: courses.id });
      await this.putSlots(tx, ctx, row!.id, times);
      await this.log(tx, ctx, 'course', row!.id, 'create', undefined, { ...input, slots: times });
      return { id: row!.id };
    });
  }

  /** `slots` göndərilibsə, bütün həftəlik cədvəli əvəz edir. */
  async updateCourse(ctx: Ctx, id: string, input: Partial<Omit<CourseInput, 'programId'>>) {
    await this.db.transaction(async (tx) => {
      const row = await this.course(tx, ctx, id);
      const { slots: times, ...fields } = input;
      checkDates(fields.startsOn === undefined ? row.startsOn : fields.startsOn, fields.endsOn === undefined ? row.endsOn : fields.endsOn);
      await tx.update(courses).set({ ...fields, updatedAt: new Date() }).where(eq(courses.id, id));
      const before: Record<string, unknown> = pick(row, fields);
      if (times) {
        before.slots = (await tx.delete(slots).where(eq(slots.courseId, id)).returning())
          .map(({ weekday, startsAt, endsAt }) => ({ weekday, startsAt, endsAt }));
        await this.putSlots(tx, ctx, id, times);
      }
      await this.log(tx, ctx, 'course', id, 'update', before, input);
    });
  }

  async removeCourse(ctx: Ctx, id: string) {
    await this.db.transaction(async (tx) => {
      const row = await this.course(tx, ctx, id);
      await tx.delete(slots).where(eq(slots.courseId, id));
      await tx.delete(changes).where(eq(changes.courseId, id));
      const old = await tx.delete(works).where(eq(works.courseId, id)).returning();
      await tx.delete(courses).where(eq(courses.id, id));
      await this.log(tx, ctx, 'course', id, 'delete', {
        name: row.name, term: row.term, grade: row.grade, works: old.map((w) => ({ title: w.title, dueOn: w.dueOn, weight: w.weight, score: w.score })),
      });
    });
  }

  addChange(ctx: Ctx, courseId: string, input: ChangeInput) {
    return this.db.transaction(async (tx) => {
      await this.course(tx, ctx, courseId);
      const [row] = await tx.insert(changes).values({ ...input, courseId, companyId: ctx.companyId }).onConflictDoNothing().returning({ id: changes.id });
      if (!row) throw new ConflictException('Bu dərs artıq ləğv olunub');
      await this.log(tx, ctx, 'lesson', courseId, input.kind === 'extra' ? 'create' : 'cancel', undefined, input);
      return { id: row.id };
    });
  }

  async removeChange(ctx: Ctx, id: string) {
    await this.db.transaction(async (tx) => {
      const [seen] = await tx.select().from(changes).where(and(eq(changes.companyId, ctx.companyId), eq(changes.id, id)));
      if (!seen) throw new NotFoundException('Dəyişiklik tapılmadı');
      await this.course(tx, ctx, seen.courseId);
      await tx.delete(changes).where(eq(changes.id, id));
      await this.log(tx, ctx, 'lesson', seen.courseId, 'delete', { kind: seen.kind, onDay: seen.onDay, startsAt: seen.startsAt, endsAt: seen.endsAt });
    });
  }

  createWork(ctx: Ctx, courseId: string, { done, ...input }: WorkInput) {
    checkTime(input.dueOn, input.startsAt);
    return this.db.transaction(async (tx) => {
      await this.course(tx, ctx, courseId);
      const [row] = await tx.insert(works).values({ ...input, courseId, companyId: ctx.companyId, doneAt: done ? new Date() : null })
        .returning({ id: works.id });
      await this.log(tx, ctx, 'work', row!.id, 'create', undefined, { ...input, done });
      return { id: row!.id };
    });
  }

  async updateWork(ctx: Ctx, id: string, input: Partial<WorkInput>) {
    await this.db.transaction(async (tx) => {
      const row = await this.work(tx, ctx, id);
      const { done, ...fields } = input;
      checkTime(fields.dueOn === undefined ? row.dueOn : fields.dueOn, fields.startsAt === undefined ? row.startsAt : fields.startsAt);
      await tx.update(works).set({
        ...fields, updatedAt: new Date(), doneAt: done === undefined ? undefined : done ? (row.doneAt ?? new Date()) : null,
      }).where(eq(works.id, id));
      await this.log(tx, ctx, 'work', id, 'update', pick({ ...row, done: !!row.doneAt }, input), input);
    });
  }

  async removeWork(ctx: Ctx, id: string) {
    await this.db.transaction(async (tx) => {
      const row = await this.work(tx, ctx, id);
      await tx.delete(works).where(eq(works.id, id));
      await this.log(tx, ctx, 'work', id, 'delete', { title: row.title, dueOn: row.dueOn, weight: row.weight, score: row.score });
    });
  }

  private async load(ctx: Ctx) {
    const mine = and(eq(programs.companyId, ctx.companyId), eq(programs.userId, ctx.userId));
    const byCourse = <T extends typeof slots | typeof changes | typeof works>(t: T) =>
      sql`${t.courseId} IN (SELECT c.id FROM ${courses} c JOIN ${programs} p ON p.id = c.program_id
        WHERE p.company_id = ${ctx.companyId} AND p.user_id = ${ctx.userId})`;
    const [rows, courseRows, slotRows, changeRows, workRows] = await Promise.all([
      this.db.select().from(programs).where(mine).orderBy(sql`${programs.status} <> 'active'`, sql`${programs.period} DESC NULLS LAST`, asc(programs.createdAt)),
      this.db.select({ course: courses }).from(courses).innerJoin(programs, eq(programs.id, courses.programId)).where(mine)
        .orderBy(asc(courses.status), asc(courses.name)).then((r) => r.map((x) => x.course)),
      this.db.select().from(slots).where(byCourse(slots)).orderBy(asc(slots.weekday), asc(slots.startsAt)),
      this.db.select().from(changes).where(byCourse(changes)),
      this.db.select().from(works).where(byCourse(works)).orderBy(sql`${works.dueOn} ASC NULLS LAST`, asc(works.createdAt)),
    ]);
    return { rows, courseRows, slotRows, changeRows, workRows };
  }

  private async putSlots(tx: Tx, ctx: Ctx, courseId: string, times: SlotInput[]) {
    if (times.length) await tx.insert(slots).values(times.map((s) => ({ ...s, courseId, companyId: ctx.companyId })));
  }

  private async program(tx: Tx, ctx: Ctx, id: string): Promise<Program> {
    const [row] = await tx.select().from(programs)
      .where(and(eq(programs.companyId, ctx.companyId), eq(programs.userId, ctx.userId), eq(programs.id, id))).for('update');
    if (!row) throw new NotFoundException('Təhsil tapılmadı');
    return row;
  }

  private async course(tx: Tx, ctx: Ctx, id: string): Promise<Course> {
    const [row] = await tx.select({ course: courses }).from(courses).innerJoin(programs, eq(programs.id, courses.programId))
      .where(and(eq(programs.companyId, ctx.companyId), eq(programs.userId, ctx.userId), eq(courses.id, id))).for('update');
    if (!row) throw new NotFoundException('Fənn tapılmadı');
    return row.course;
  }

  private async work(tx: Tx, ctx: Ctx, id: string): Promise<Work> {
    const [row] = await tx.select({ work: works }).from(works).innerJoin(courses, eq(courses.id, works.courseId))
      .innerJoin(programs, eq(programs.id, courses.programId))
      .where(and(eq(programs.companyId, ctx.companyId), eq(programs.userId, ctx.userId), eq(works.id, id))).for('update');
    if (!row) throw new NotFoundException('İmtahan və ya tapşırıq tapılmadı');
    return row.work;
  }

  private log(tx: Tx, ctx: Ctx, entity: string, entityId: string, action: string, before: unknown, after?: unknown) {
    return audit(tx, ctx, { moduleKey: 'education', entity, entityId, action, before, after, privateToUserId: ctx.userId });
  }
}

const pick = (row: object, input: object) => Object.fromEntries(Object.keys(input).map((k) => [k, row[k as keyof typeof row]]));
function checkDates(from?: string | null, to?: string | null) {
  if (from && to && to < from) throw new BadRequestException('Semestrin sonu əvvəlindən tez ola bilməz');
}
function checkTime(day?: string | null, time?: string | null) {
  if (time && !day) throw new BadRequestException('Saat yazılıbsa, tarixi də yaz');
}
