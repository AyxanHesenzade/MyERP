import { Inject, Injectable } from '@nestjs/common';
import type { Ctx } from '../../../core/auth/context.js';
import { addDays, dayIn, showNear } from '../../../core/dates.js';
import type { TodayItem } from '../../../core/registry/manifest.js';
import { ApplicationsService } from './applications.service.js';

@Injectable()
export class CareerTodayService {
  constructor(@Inject(ApplicationsService) private readonly applications: ApplicationsService) {}

  async today(ctx: Ctx, day: string): Promise<TodayItem[]> {
    const [meetings, active] = await Promise.all([this.applications.upcoming(ctx), this.applications.list(ctx, 'active')]);
    const items: TodayItem[] = [];
    for (const m of meetings) {
      const on = dayIn(ctx.timezone, m.scheduledAt);
      if (on > addDays(day, 1)) continue;
      const time = new Intl.DateTimeFormat('en-GB', { timeZone: ctx.timezone, hour: '2-digit', minute: '2-digit' }).format(m.scheduledAt);
      items.push({
        type: 'interview', severity: 'high', priority: 20, on: m.scheduledAt.toISOString(), title: `Müsahibə: ${m.employerName}`,
        detail: [`${showNear(on, day)} ${time}`, m.title, m.place].filter(Boolean).join(', '), link: `/career/${m.applicationId}`,
      });
    }
    for (const a of active) {
      if (!a.nextActionOn || a.nextActionOn > day) continue;
      items.push({
        type: 'application_action', severity: 'normal', priority: 60, on: a.nextActionOn, title: `${a.employerName}: ${a.title}`,
        detail: `${a.stage.name}. Növbəti addımın vaxtıdır`, link: `/career/${a.id}`,
      });
    }
    return items;
  }
}
