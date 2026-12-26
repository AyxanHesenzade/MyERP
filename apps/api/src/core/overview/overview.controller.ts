import { Controller, Get, Inject } from '@nestjs/common';
import { CurrentCtx, type Ctx } from '../auth/context.js';
import { OverviewService } from './overview.service.js';

const MAX_ITEMS = 8;

@Controller('overview')
export class OverviewController {
  constructor(@Inject(OverviewService) private readonly overview: OverviewService) {}

  @Get('today')
  async today(@CurrentCtx() ctx: Ctx) {
    return (await this.overview.today(ctx)).slice(0, MAX_ITEMS)
      .map(({ type, severity, title, detail, link }) => ({ type, severity, title, detail, link }));
  }
}
