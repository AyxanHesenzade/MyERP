import type { ModuleManifest } from '../../core/registry/manifest.js';
import { GoalsModule } from './goals.module.js';
import { TasksService } from './service/tasks.service.js';

export const goals: ModuleManifest = {
  key: 'goals', name: 'Hədəflər', version: '1.0.0', nest: GoalsModule,
  today: (get, ctx, day) => get(TasksService).today(ctx, day),
};
