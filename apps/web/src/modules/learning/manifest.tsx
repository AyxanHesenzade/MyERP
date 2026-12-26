import { BulbOutlined } from '@ant-design/icons';
import { lazy } from 'react';
import type { WebModule } from '../../core/registry/types';

export const learningModule: WebModule = {
  key: 'learning', name: 'Öyrənmə', path: '/learning', icon: <BulbOutlined />, primary: true,
  routes: [
    { path: '/learning', page: lazy(() => import('./pages/LearningPage')) },
    { path: '/learning/:id', page: lazy(() => import('./pages/TrackPage')) },
  ],
  widgets: [{ slot: 'main', order: 5, component: lazy(() => import('./LearningWidget')) }],
  entities: { track: 'istiqamət', entry: 'keçilən mövzu' },
};
