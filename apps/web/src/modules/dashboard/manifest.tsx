import { HomeOutlined } from '@ant-design/icons';
import { lazy } from 'react';
import type { WebModule } from '../../core/registry/types';

export const dashboardModule: WebModule = {
  key: 'dashboard', name: 'Baş səhifə', path: '/', icon: <HomeOutlined />, system: true, primary: true,
  routes: [{ path: '/', page: lazy(() => import('./pages/HomePage')) }],
  widgets: [{ slot: 'main', order: 3, component: lazy(() => import('./widgets/TodayWidget')) }],
};
