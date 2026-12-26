import { assetsModule } from '../../modules/assets/manifest';
import { careerModule } from '../../modules/career/manifest';
import { clientsModule } from '../../modules/clients/manifest';
import { dashboardModule } from '../../modules/dashboard/manifest';
import { educationModule } from '../../modules/education/manifest';
import { financeModule } from '../../modules/finance/manifest';
import { goalsModule } from '../../modules/goals/manifest';
import { learningModule } from '../../modules/learning/manifest';
import { settingsModule } from '../../modules/settings/manifest';
import { accessOf, useModules, type Access } from './access';
import type { WebModule } from './types';

/** Yeni şöbə: öz qovluğu, manifesti və bu siyahıda bir sətir. */
export const modules: WebModule[] = [
  dashboardModule,
  financeModule,
  clientsModule,
  careerModule,
  educationModule,
  learningModule,
  assetsModule,
  goalsModule,
  settingsModule,
];

/** Userin görə bildiyi şöbələr, hüququ ilə. */
export function useOpenModules(): (WebModule & { access: Access })[] {
  const { data } = useModules();
  return modules.map((m) => ({ ...m, access: m.system ? 'write' as const : accessOf(data, m.key) })).filter((m) => m.access !== 'none');
}
