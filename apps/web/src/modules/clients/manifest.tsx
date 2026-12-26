import { TeamOutlined } from '@ant-design/icons';
import { lazy } from 'react';
import type { WebModule } from '../../core/registry/types';

export const clientsModule: WebModule = {
  key: 'clients', name: 'Müştərilər', path: '/clients', icon: <TeamOutlined />,
  routes: [
    { path: '/clients', page: lazy(() => import('./pages/ClientsPage')) },
    { path: '/clients/:id', page: lazy(() => import('./pages/ProjectPage')) },
  ],
  entities: { project: 'layihə' },
};
