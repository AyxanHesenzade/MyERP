import { SettingOutlined } from '@ant-design/icons';
import { lazy } from 'react';
import type { WebModule } from '../../core/registry/types';

export const settingsModule: WebModule = {
  key: 'settings', name: 'Ayarlar', path: '/settings', icon: <SettingOutlined />, system: true,
  routes: [{ path: '/settings', page: lazy(() => import('./pages/SettingsPage')) }],
};
