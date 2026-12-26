import type { ModuleManifest } from '../../core/registry/manifest.js';
import { CareerModule } from './career.module.js';
import { ApplicationsService } from './service/applications.service.js';
import { CareerTodayService } from './service/career-today.service.js';

export const career: ModuleManifest = {
  key: 'career', name: 'Karyera', version: '1.0.0', nest: CareerModule,
  setupCompany: (get, tx, companyId) => get(ApplicationsService).setup(tx, companyId),
  today: (get, ctx, day) => get(CareerTodayService).today(ctx, day),
};
