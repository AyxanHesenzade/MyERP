import { Controller, Get, Inject, Logger } from '@nestjs/common';
import { CurrentCtx, type Ctx } from '../auth/context.js';
import { dayIn } from '../dates.js';
import { RegistryService } from '../registry/registry.service.js';

const MAX_ITEMS = 8;

@Controller('overview')
export class OverviewController {
  private readonly logger = new Logger(OverviewController.name);
  constructor(@Inject(RegistryService) private readonly registry: RegistryService) {}

  @Get('today')
  async today(@CurrentCtx() ctx: Ctx) {
    const day = dayIn(ctx.timezone);
    const open = new Set((await this.registry.list(ctx)).filter((m) => m.access !== 'none').map((m) => m.key));
    const lists = await Promise.all(this.registry.manifests.filter((m) => open.has(m.key)).map(async (m) => {
      try {
        return (await m.today?.(this.registry.get, ctx, day)) ?? [];
      } catch (e) {
        // Bir şöbənin xətası baş səhifəni bağlamasın.
        this.logger.error(`${m.key}: "Bu gün" siyahısı alınmadı`, e instanceof Error ? e.stack : String(e));
        return [];
      }
    }));
    return lists.flat().sort((a, b) => a.priority - b.priority || a.on.localeCompare(b.on)).slice(0, MAX_ITEMS)
      .map(({ type, severity, title, detail, link }) => ({ type, severity, title, detail, link }));
  }
}
