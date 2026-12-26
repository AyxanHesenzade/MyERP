import type { ModuleManifest } from '../../core/registry/manifest.js';
import { EducationModule } from './education.module.js';
import { EducationService } from './service/education.service.js';

export const education: ModuleManifest = {
  key: 'education', name: 'Təhsil', version: '1.0.0', nest: EducationModule,
  today: (get, ctx, day) => get(EducationService).today(ctx, day),
  morning: (get, ctx, day) => get(EducationService).morning(ctx, day),
};
