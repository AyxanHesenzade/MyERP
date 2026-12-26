import { Global, Inject, Injectable, Module, type OnApplicationShutdown } from '@nestjs/common';
import { loadEnv } from '../config/env.js';
import { createDb } from './client.js';

export const DB = Symbol('DB');
const CONNECTION = Symbol('CONNECTION');

@Injectable()
class DbLifecycle implements OnApplicationShutdown {
  constructor(@Inject(CONNECTION) private readonly connection: ReturnType<typeof createDb>) {}
  async onApplicationShutdown() {
    await this.connection.sql.end({ timeout: 5 });
  }
}

@Global()
@Module({
  providers: [
    { provide: CONNECTION, useFactory: () => createDb(loadEnv()) },
    { provide: DB, inject: [CONNECTION], useFactory: (c: ReturnType<typeof createDb>) => c.db },
    DbLifecycle,
  ],
  exports: [DB],
})
export class DbModule {}
