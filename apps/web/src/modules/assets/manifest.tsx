import { InboxOutlined } from '@ant-design/icons';
import { lazy } from 'react';
import type { WebModule } from '../../core/registry/types';

export const assetsModule: WebModule = {
  key: 'assets', name: 'Əmlak', path: '/assets', icon: <InboxOutlined />,
  routes: [{ path: '/assets', page: lazy(() => import('./pages/AssetsPage')) }],
  entities: { item: 'əşya' },
};
