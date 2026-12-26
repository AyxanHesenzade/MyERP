import { BadRequestException, ConflictException, Inject, Injectable, NotFoundException } from '@nestjs/common';
import { and, asc, desc, eq, exists, isNull, lte, sql } from 'drizzle-orm';
import { audit } from '../../../core/audit/audit.js';
import type { Ctx, Scope } from '../../../core/auth/context.js';
import { addDays, dayIn, nextDate, noonOf, type Frequency } from '../../../core/dates.js';
import type { Database, Tx } from '../../../core/db/client.js';
import { DB } from '../../../core/db/db.module.js';
import type { Company } from '../../../core/registry/manifest.js';
import { accounts, recurring, transactions } from '../db/schema.js';
import { AccountsService, visibleAccount } from './accounts.service.js';
import { TransactionsService, type Meta } from './transactions.service.js';

type Row = typeof recurring.$inferSelect;
export interface RecurringInput {
  name: string; kind: 'income' | 'expense'; amount: string; accountId?: string; categoryId?: string | null;
  frequency: Frequency; interval: number; nextRunOn: string; endOn?: string | null; mode: 'auto' | 'confirm';
}

const MODULE = 'finance', ENTITY = 'recurring';
/** Səhv yazılmış il (2006) yüzlərlə əməliyyat yaratmasın. */
const MAX_PAST_DAYS = 366;
const dayOfMonth = (day: string) => Number(day.slice(8));
const following = (r: Row, from = r.nextRunOn) => nextDate(from, r.frequency, r.interval, r.anchorDay);

/** `until`-ə qədər (daxil) gözlənilən günlər, gecikənlər də. */
export function occurrences(r: Row, until: string): string[] {
  const last = r.endOn && r.endOn < until ? r.endOn : until;
  const days: string[] = [];
  for (let day = r.nextRunOn; day <= last; day = following(r, day)) days.push(day);
  return days;
}

@Injectable()
export class RecurringService {
  constructor(
    @Inject(DB) private readonly db: Database,
    @Inject(AccountsService) private readonly accounts: AccountsService,
    @Inject(TransactionsService) private readonly transactions: TransactionsService,
  ) {}

  async list(ctx: Ctx) {
    const today = dayIn(ctx.timezone);
    const rows = await this.db.select({
      id: recurring.id, name: recurring.name, kind: recurring.kind, accountId: recurring.accountId, account: accounts.name,
      categoryId: recurring.categoryId, amount: recurring.amount, currency: accounts.currency, frequency: recurring.frequency,
      interval: recurring.interval, nextRunOn: recurring.nextRunOn, endOn: recurring.endOn, mode: recurring.mode,
      isActive: recurring.isActive,
    }).from(recurring).innerJoin(accounts, eq(accounts.id, recurring.accountId)).where(visibleAccount(ctx))
      .orderBy(desc(recurring.isActive), asc(recurring.nextRunOn), asc(recurring.createdAt));
    return rows.map((r) => ({ ...r, isDue: r.isActive && r.mode === 'confirm' && r.nextRunOn <= today }));
  }

  /** Aktiv planlar, "Ala bilərəm?" hesabı üçün. */
  async active(ctx: Ctx) {
    return this.db.select({ plan: recurring, currency: accounts.currency })
      .from(recurring).innerJoin(accounts, eq(accounts.id, recurring.accountId))
      .where(and(visibleAccount(ctx), eq(recurring.isActive, true)));
  }

  async create(ctx: Ctx, input: RecurringInput) {
    this.checkDates(ctx, input.nextRunOn, input.endOn);
    return this.db.transaction(async (tx) => {
      const account = await this.accounts.require(tx, ctx, input.accountId, { lock: true });
      if (input.categoryId) await this.transactions.checkCategory(tx, ctx, input.categoryId, input.kind);
      const [row] = await tx.insert(recurring).values({
        ...input, accountId: account.id, anchorDay: dayOfMonth(input.nextRunOn), companyId: ctx.companyId, createdBy: ctx.userId,
      }).returning({ id: recurring.id });
      await audit(tx, ctx, {
        moduleKey: MODULE, entity: ENTITY, entityId: row!.id, action: 'create', after: input, privateToUserId: account.ownerUserId,
      });
      return { id: row!.id };
    });
  }

  async update(ctx: Ctx, id: string, input: Partial<RecurringInput> & { isActive?: boolean }) {
    await this.db.transaction(async (tx) => {
      const { row, owner } = await this.lock(tx, ctx, id);
      const next = { ...row, ...Object.fromEntries(Object.entries(input).filter(([, v]) => v !== undefined)) } as Row;
      let newOwner = owner;
      if (next.accountId !== row.accountId) {
        const account = await this.accounts.require(tx, ctx, next.accountId, { lock: true });
        newOwner = account.ownerUserId;
      } else if (next.isActive && !row.isActive) {
        await this.accounts.require(tx, ctx, next.accountId, { lock: true });
      }
      if (next.kind !== row.kind && input.categoryId === undefined) next.categoryId = null;
      if (next.categoryId && (next.categoryId !== row.categoryId || next.kind !== row.kind)) {
        await this.transactions.checkCategory(tx, ctx, next.categoryId, next.kind);
      }
      // Forma tarixi dəyişmədən də göndərir: onda 31-in fevraldakı 28-i yeni gün sayılmamalıdır.
      if (next.nextRunOn !== row.nextRunOn) next.anchorDay = dayOfMonth(next.nextRunOn);
      else if (next.isActive && !row.isActive) {
        // Dayandırılmış dövrdə ödəniş olmayıb, ona görə keçmiş günlər yazılmır.
        const today = dayIn(ctx.timezone);
        while (next.nextRunOn < today) next.nextRunOn = following(next);
      }
      if (next.isActive) this.checkDates(ctx, next.nextRunOn, next.endOn, next.nextRunOn === row.nextRunOn);
      const { name, kind, amount, accountId, categoryId, frequency, interval, nextRunOn, anchorDay, endOn, mode, isActive } = next;
      await tx.update(recurring).set({
        name, kind, amount, accountId, categoryId, frequency, interval, nextRunOn, anchorDay, endOn, mode, isActive,
      }).where(eq(recurring.id, id));
      await audit(tx, ctx, {
        moduleKey: MODULE, entity: ENTITY, entityId: id, action: 'update', privateToUserId: owner ?? newOwner,
        before: Object.fromEntries(Object.keys(input).map((k) => [k, row[k as keyof Row]])), after: input,
      });
    });
  }

  async confirm(ctx: Ctx, id: string, input: { amount?: string; accountId?: string }, meta: Meta) {
    return this.db.transaction(async (tx) => {
      const { row, owner, currency } = await this.lock(tx, ctx, id);
      const old = await this.transactions.replay(tx, ctx, meta, (t) => t.recurringId === id);
      if (old) return { ...old, nextRunOn: row.nextRunOn };
      this.requireDue(ctx, row);
      if (await this.written(tx, row)) throw new ConflictException('Bu tarixin ödənişi artıq yazılıb, onu ötür');
      const account = await this.accounts.require(tx, ctx, input.accountId ?? row.accountId);
      if (account.currency !== currency && !input.amount) throw new BadRequestException('Hesabın valyutası fərqlidir, məbləği yaz');
      // Şəxsi ödəniş ortaq hesabdan edilibsə, adı və kateqoriyası o biri üzvlərə görünməsin.
      const hide = owner !== null && account.ownerUserId === null;
      const result = await this.transactions.record(tx, ctx, row.kind, {
        amount: input.amount ?? row.amount, accountId: account.id, categoryId: hide ? null : row.categoryId,
        description: hide ? (row.kind === 'expense' ? 'Şəxsi ödəniş' : 'Şəxsi gəlir') : row.name,
        recurring: { id, dueOn: row.nextRunOn },
      }, meta);
      return { ...result, nextRunOn: await this.advance(tx, ctx, row, owner, 'confirm') };
    });
  }

  async skip(ctx: Ctx, id: string, key?: string) {
    await this.db.transaction(async (tx) => {
      const { row, owner } = await this.lock(tx, ctx, id);
      if (key && row.metadata.skipKey === key) return;
      this.requireDue(ctx, row);
      await this.advance(tx, ctx, row, owner, 'skip');
      if (key) await tx.update(recurring).set({ metadata: { ...row.metadata, skipKey: key } }).where(eq(recurring.id, id));
    });
  }

  /** Scheduler çağırır. Hər dövr ayrıca transaction-dadır: yarıda kəsilsə, qaldığı yerdən davam edir. */
  async runAuto(company: Company) {
    const today = dayIn(company.timezone);
    const due = await this.db.select({ id: recurring.id }).from(recurring).where(and(
      eq(recurring.companyId, company.companyId), eq(recurring.isActive, true), eq(recurring.mode, 'auto'),
      lte(recurring.nextRunOn, today))).orderBy(asc(recurring.nextRunOn));
    const errors: unknown[] = [];
    for (const { id } of due) {
      try {
        while (await this.runOnce(company, id, today));
      } catch (e) {
        errors.push(e);
      }
    }
    if (errors.length) throw errors[0];
  }

  private runOnce(company: Company, id: string, today: string): Promise<boolean> {
    return this.db.transaction(async (tx) => {
      const [row] = await tx.select().from(recurring).where(eq(recurring.id, id)).for('update');
      if (!row?.isActive || row.mode !== 'auto' || row.nextRunOn > today) return false;
      const [account] = await tx.select({ owner: accounts.ownerUserId }).from(accounts).where(eq(accounts.id, row.accountId));
      const scope: Scope = { ...company, userId: account!.owner ?? row.createdBy, actor: 'system' };
      if (!(await this.written(tx, row))) {
        await this.transactions.record(tx, scope, row.kind, {
          amount: row.amount, description: row.name, accountId: row.accountId, categoryId: row.categoryId,
          occurredAt: noonOf(row.nextRunOn, company.timezone), recurring: { id, dueOn: row.nextRunOn },
        }, { channel: 'system' });
      }
      await this.advance(tx, scope, row, account!.owner, 'run');
      return true;
    });
  }

  private async advance(tx: Tx, ctx: Scope, row: Row, owner: string | null, action: string): Promise<string> {
    const nextRunOn = following(row);
    const isActive = !row.endOn || nextRunOn <= row.endOn;
    await tx.update(recurring).set({ nextRunOn, isActive }).where(eq(recurring.id, row.id));
    await audit(tx, ctx, {
      moduleKey: MODULE, entity: ENTITY, entityId: row.id, action, privateToUserId: owner,
      before: { nextRunOn: row.nextRunOn }, after: { nextRunOn, isActive },
    });
    return nextRunOn;
  }

  private async written(tx: Tx, row: Row) {
    return (await tx.$count(transactions, and(
      eq(transactions.recurringId, row.id), eq(transactions.recurringDueOn, row.nextRunOn), isNull(transactions.voidedAt)))) > 0;
  }

  private requireDue(ctx: Ctx, row: Row) {
    if (row.mode === 'auto') throw new BadRequestException('Bu ödənişi sistem özü yazır');
    if (!row.isActive || row.nextRunOn > dayIn(ctx.timezone)) throw new BadRequestException('Bu ödənişin vaxtı hələ çatmayıb');
  }

  private checkDates(ctx: Ctx, nextRunOn: string, endOn?: string | null, unchanged = false) {
    if (!unchanged && nextRunOn < addDays(dayIn(ctx.timezone), -MAX_PAST_DAYS)) throw new BadRequestException('Tarix çox köhnədir');
    if (endOn && endOn < nextRunOn) throw new BadRequestException('Bitmə tarixi növbəti ödənişdən əvvəl ola bilməz');
  }

  private async lock(tx: Tx, ctx: Ctx, id: string) {
    const [row] = await tx.select().from(recurring).where(and(
      eq(recurring.id, id), eq(recurring.companyId, ctx.companyId),
      exists(this.db.select({ one: sql`1` }).from(accounts).where(and(eq(accounts.id, recurring.accountId), visibleAccount(ctx))))))
      .for('update');
    if (!row) throw new NotFoundException('Daimi ödəniş tapılmadı');
    const [account] = await tx.select({ owner: accounts.ownerUserId, currency: accounts.currency })
      .from(accounts).where(eq(accounts.id, row.accountId));
    return { row, owner: account!.owner, currency: account!.currency };
  }
}
