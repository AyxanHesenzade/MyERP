import { Inject, Injectable, Logger, type OnModuleDestroy } from '@nestjs/common';
import { and, eq, sql } from 'drizzle-orm';
import { BackupService } from '../backup/backup.service.js';
import { ON_VERCEL } from '../config/env.js';
import type { Database } from '../db/client.js';
import { DB } from '../db/db.module.js';
import { jobState } from '../db/schema.js';
import { RegistryService } from '../registry/registry.service.js';

export interface Job { key: string; everyMinutes: number; run(): Promise<void> }

const TICK_MINUTES = 5;
const LOCK_MINUTES = 15;
/** Drizzle xətasının öz mətnində sorğunun dəyərləri olur, ona görə səbəb götürülür. */
const reason = (e: unknown) => String(e instanceof Error ? ((e.cause as Error | undefined)?.message ?? e.message) : e).slice(0, 500);

/** Özü başlamır: `main.ts` çağırır, testlərdə işləmir. */
@Injectable()
export class SchedulerService implements OnModuleDestroy {
  private readonly logger = new Logger(SchedulerService.name);
  private timer?: NodeJS.Timeout;
  private running?: Promise<void>;

  constructor(
    @Inject(DB) private readonly db: Database,
    @Inject(RegistryService) private readonly registry: RegistryService,
    @Inject(BackupService) private readonly backup: BackupService,
  ) {}

  start() {
    this.timer ??= setInterval(() => void this.tick(), TICK_MINUTES * 60_000);
    return this.tick();
  }

  async onModuleDestroy() {
    clearInterval(this.timer);
    await this.running;
  }

  tick(): Promise<void> {
    this.running ??= this.runAll().finally(() => { this.running = undefined; });
    return this.running;
  }

  private async runAll() {
    try {
      // Açılışda baza cavab verməyibsə, modullar burada yazılır.
      if (!this.registry.synced) await this.registry.sync();
    } catch (e) {
      this.logger.error(`Modullar yazılmadı: ${reason(e)}`);
      return;
    }
    for (const job of this.jobs()) await this.runJob(job);
  }

  jobs(): Job[] {
    return [
      ...this.registry.manifests.flatMap((m) => (m.jobs ?? []).map((job) => ({
        key: job.key, everyMinutes: job.everyMinutes,
        run: async () => {
          const errors: string[] = [];
          for (const company of await this.registry.companiesWith(m.key)) {
            await job.run(this.registry.get, company).catch((e: unknown) => errors.push(reason(e)));
          }
          if (errors.length) throw new Error(errors.join('; '));
        },
      }))),
      // Vercel-də daimi disk yoxdur, orada backup yazılmır.
      ...(ON_VERCEL ? [] : [{ key: 'core.backup', everyMinutes: 7 * 24 * 60, run: async () => { await this.backup.save(); } }]),
    ];
  }

  /** Vaxtı çatmayıbsa və ya başqa proses götürübsə, `false`. Xəta atmır, `last_error`-a yazır. */
  async runJob(job: Job): Promise<boolean> {
    try {
      const lock = sql`date_trunc('milliseconds', now()) + make_interval(mins => ${LOCK_MINUTES}::int)`;
      const [mine] = await this.db.insert(jobState).values({ jobKey: job.key, lockedUntil: lock })
        .onConflictDoUpdate({
          target: jobState.jobKey, set: { lockedUntil: lock },
          setWhere: sql`(${jobState.lockedUntil} IS NULL OR ${jobState.lockedUntil} < now())
            AND (${jobState.lastSuccessAt} IS NULL
              OR ${jobState.lastSuccessAt} <= now() - make_interval(mins => ${job.everyMinutes}::int))`,
        }).returning({ lockedUntil: jobState.lockedUntil });
      if (!mine) return false;

      let error: string | null = null;
      try {
        await job.run();
      } catch (e) {
        error = reason(e);
        this.logger.error(`${job.key}: ${error}`);
      }
      // Kilidin vaxtı keçib başqası götürübsə, onun kilidinə toxunulmur.
      await this.db.update(jobState).set({
        lockedUntil: null, lastError: error, ...(error ? {} : { lastSuccessAt: sql`now()` }),
      }).where(and(eq(jobState.jobKey, job.key), eq(jobState.lockedUntil, mine.lockedUntil!)));
      return true;
    } catch (e) {
      this.logger.error(`${job.key}: ${reason(e)}`);
      return false;
    }
  }
}
