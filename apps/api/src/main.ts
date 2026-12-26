import 'reflect-metadata';
import { Logger } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { AppModule } from './app.module.js';
import { loadEnv, ON_VERCEL } from './core/config/env.js';
import { RegistryService } from './core/registry/registry.service.js';
import { SchedulerService } from './core/scheduler/scheduler.service.js';
import { serveWeb } from './core/web/web.js';

/** Faylın kökündə `await` olmamalıdır: Vercel əvvəl faylın yüklənib bitməsini gözləyir, sorğunu sonra verir. */
async function bootstrap() {
  const env = loadEnv();
  const app = await NestFactory.create<NestExpressApplication>(AppModule);
  app.setGlobalPrefix('api');
  app.enableShutdownHooks();

  if (ON_VERCEL) {
    // FE ayrı layihədir, işləri cron çağırır, modulları isə `pnpm db:migrate` yazır.
    app.set('trust proxy', true);
    await app.listen(env.PORT);
  } else {
    serveWeb(app);
    // Baza hələ cavab vermirsə, BE yenə açılır, modulları scheduler sonra yazır.
    await app.get(RegistryService).sync().catch((e: Error) => new Logger('Registry').error(`Modullar yazılmadı: ${e.message}`));
    // Yalnız bu kompüterdən açılır.
    await app.listen(env.PORT, '127.0.0.1');
    void app.get(SchedulerService).start();
  }
}

bootstrap().catch((e: unknown) => {
  console.error('BE açılmadı', e);
  process.exit(1);
});
