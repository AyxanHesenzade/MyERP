import { createHash, timingSafeEqual } from 'node:crypto';
import { Controller, Get, Headers, Inject, UnauthorizedException } from '@nestjs/common';
import { Public } from '../auth/context.js';
import { SchedulerService } from './scheduler.service.js';

const digest = (value: string) => createHash('sha256').update(value).digest();

/** Vercel-də BE daim açıq qalmır: vaxtı çatan işləri gecə cron bu ünvanla işə salır. `CRON_SECRET` yoxdursa, bağlıdır. */
@Public()
@Controller('jobs')
export class JobsController {
  constructor(@Inject(SchedulerService) private readonly scheduler: SchedulerService) {}

  @Get('run')
  async run(@Headers('authorization') given = '') {
    const secret = process.env.CRON_SECRET;
    if (!secret || secret.length < 16 || !timingSafeEqual(digest(given), digest(`Bearer ${secret}`))) throw new UnauthorizedException('İcazə yoxdur');
    // Cavabdan sonra proses dayana bilər, ona görə işlərin sonu gözlənilir.
    await this.scheduler.tick();
    return { status: 'ok' };
  }
}
