import { Module } from '@nestjs/common';
import { CoreModule } from './core/core.module.js';
import { MODULES } from './modules/index.js';

@Module({ imports: [CoreModule.with(MODULES), ...MODULES.map((m) => m.nest)] })
export class AppModule {}
