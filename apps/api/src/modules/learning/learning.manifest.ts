import type { ModuleManifest } from '../../core/registry/manifest.js';
import { LearningModule } from './learning.module.js';
import { LearningService } from './service/learning.service.js';

export const learning: ModuleManifest = {
  key: 'learning', name: 'Öyrənmə', version: '1.0.0', nest: LearningModule,
  today: (get, ctx, day) => get(LearningService).today(ctx, day),
  morning: (get, ctx) => get(LearningService).morning(ctx),
};
