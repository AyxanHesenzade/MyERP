import { Inject, Injectable, Logger } from '@nestjs/common';
import type { Ctx } from '../auth/context.js';
import { dayIn } from '../dates.js';
import type { ModuleManifest } from '../registry/manifest.js';
import { RegistryService } from '../registry/registry.service.js';

/** Şöbələrdən günün xülasəsini yığır. Userin görmədiyi şöbə soruşulmur. */
@Injectable()
export class OverviewService {
  private readonly logger = new Logger(OverviewService.name);
  constructor(@Inject(RegistryService) private readonly registry: RegistryService) {}

  async today(ctx: Ctx) {
    const list = await this.collect(ctx, (m, day) => m.today?.(this.registry.get, ctx, day));
    return list.sort((a, b) => a.priority - b.priority || a.on.localeCompare(b.on));
  }

  morning(ctx: Ctx) { return this.collect(ctx, (m, day) => m.morning?.(this.registry.get, ctx, day)); }

  private async collect<T>(ctx: Ctx, ask: (m: ModuleManifest, day: string) => Promise<T[]> | undefined): Promise<T[]> {
    const day = dayIn(ctx.timezone);
    const open = new Set((await this.registry.list(ctx)).filter((m) => m.access !== 'none').map((m) => m.key));
    const lists = await Promise.all(this.registry.manifests.filter((m) => open.has(m.key)).map(async (m) => {
      try {
        return (await ask(m, day)) ?? [];
      } catch (e) {
        // Bir şöbənin xətası qalanlarını bağlamasın.
        this.logger.error(`${m.key}: günün xülasəsi alınmadı`, e instanceof Error ? e.stack : String(e));
        return [];
      }
    }));
    return lists.flat();
  }
}
