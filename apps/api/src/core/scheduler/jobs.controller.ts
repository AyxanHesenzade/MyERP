import { createHash, timingSafeEqual } from 'node:crypto';
import { Controller, Get, Headers, Inject, UnauthorizedException } from '@nestjs/common';
import { Public } from '../auth/context.js';
import { PushService } from '../push/push.service.js';
import { SchedulerService } from './scheduler.service.js';

const digest = (value: string) => createHash('sha256').update(value).digest();

/** Vercel-də BE daim açıq qalmır: vaxtı çatan işləri gecə cron bu ünvanla işə salır. `CRON_SECRET` yoxdursa, bağlıdır. */
@Public()
@Controller('jobs')
export class JobsController {
  constructor(
    @Inject(SchedulerService) private readonly scheduler: SchedulerService,
    @Inject(PushService) private readonly push: PushService,
  ) {}

  @Get('run')
  async run(@Headers('authorization') given = '') {
    this.check(given);
    // Cavabdan sonra proses dayana bilər, ona görə işlərin sonu gözlənilir.
    await this.scheduler.tick();
    return { status: 'ok' };
  }

  /** Yalnız cron çağırır: kompüterdəki scheduler bunu bilmir, yoxsa bildiriş istənilən saatda gələrdi. */
  @Get('morning')
  async morning(@Headers('authorization') given = '') {
    this.check(given);
    await this.scheduler.runJob({ key: 'core.morning', everyMinutes: 12 * 60, run: () => this.push.morning() });
    return { status: 'ok' };
  }

  private check(given: string) {
    const secret = process.env.CRON_SECRET;
    if (!secret || secret.length < 16 || !timingSafeEqual(digest(given), digest(`Bearer ${secret}`))) throw new UnauthorizedException('İcazə yoxdur');
  }
}
