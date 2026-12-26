import { CheckSquareOutlined } from '@ant-design/icons';
import { lazy } from 'react';
import type { WebModule } from '../../core/registry/types';

export const goalsModule: WebModule = {
  key: 'goals', name: 'Hədəflər', path: '/goals', icon: <CheckSquareOutlined />, primary: true,
  routes: [{ path: '/goals', page: lazy(() => import('./pages/GoalsPage')) }],
  widgets: [{ slot: 'side', order: 6, component: lazy(() => import('./GoalsWidget')) }],
  entities: { goal: 'hədəf', task: 'tapşırıq' },
};
