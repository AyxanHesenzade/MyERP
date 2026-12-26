import type { ModuleManifest } from '../../core/registry/manifest.js';
import { ClientsModule } from './clients.module.js';
import { ProjectsService } from './service/projects.service.js';

export const clients: ModuleManifest = {
  key: 'clients', name: 'Müştərilər', version: '1.0.0', nest: ClientsModule,
  today: (get, ctx, day) => get(ProjectsService).today(ctx, day),
};
