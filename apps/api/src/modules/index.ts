import type { ModuleManifest } from '../core/registry/manifest.js';
import { assets } from './assets/assets.manifest.js';
import { career } from './career/career.manifest.js';
import { clients } from './clients/clients.manifest.js';
import { education } from './education/education.manifest.js';
import { finance } from './finance/finance.manifest.js';
import { goals } from './goals/goals.manifest.js';
import { learning } from './learning/learning.manifest.js';

/** Yeni şöbə: qovluq və buradakı bir sətir. Sıra menyunun sırasıdır. */
export const MODULES: ModuleManifest[] = [finance, clients, career, education, learning, assets, goals];
