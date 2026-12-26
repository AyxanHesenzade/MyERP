import { ReadOutlined } from '@ant-design/icons';
import { lazy } from 'react';
import type { WebModule } from '../../core/registry/types';

export const educationModule: WebModule = {
  key: 'education', name: 'Təhsil', path: '/education', icon: <ReadOutlined />,
  routes: [
    { path: '/education', page: lazy(() => import('./pages/EducationPage')) },
    { path: '/education/courses/:id', page: lazy(() => import('./pages/CoursePage')) },
  ],
  widgets: [{ slot: 'main', order: 4, component: lazy(() => import('./LessonsWidget')) }],
  entities: { program: 'təhsil', course: 'fənn', lesson: 'dərs', work: 'imtahan və ya tapşırıq' },
};
