import { SolutionOutlined } from '@ant-design/icons';
import { lazy } from 'react';
import type { WebModule } from '../../core/registry/types';

export const careerModule: WebModule = {
  key: 'career', name: 'Karyera', path: '/career', icon: <SolutionOutlined />,
  routes: [
    { path: '/career', page: lazy(() => import('./pages/CareerPage')) },
    { path: '/career/:id', page: lazy(() => import('./pages/ApplicationPage')) },
  ],
  entities: { application: 'müraciət', interview: 'müsahibə', template: 'şablon', letter_template: 'şablon' },
};
