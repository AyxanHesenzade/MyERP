import { Controller, Get, Inject, Logger, ServiceUnavailableException } from '@nestjs/common';
import { sql } from 'drizzle-orm';
import { Public } from './auth/context.js';
import type { Database } from './db/client.js';
import { DB } from './db/db.module.js';

@Public()
@Controller('health')
export class HealthController {
  private readonly logger = new Logger(HealthController.name);
  constructor(@Inject(DB) private readonly db: Database) {}

  @Get()
  async check() {
    try {
      await this.db.execute(sql`select 1`);
      return { status: 'ok' };
    } catch (e) {
      this.logger.error('Bazaya qoşulmaq olmadı', e instanceof Error ? e.stack : String(e));
      throw new ServiceUnavailableException('Baza cavab vermir');
    }
  }
}
