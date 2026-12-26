import type { ModuleManifest } from '../../core/registry/manifest.js';
import { AssetsModule } from './assets.module.js';

export const assets: ModuleManifest = { key: 'assets', name: 'Əmlak', version: '1.0.0', nest: AssetsModule };
