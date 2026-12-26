import { WalletOutlined } from '@ant-design/icons';
import { lazy } from 'react';
import type { WebModule } from '../../core/registry/types';

const home = () => import('./widgets/home');

export const financeModule: WebModule = {
  key: 'finance', name: 'Maliyyə', path: '/finance', icon: <WalletOutlined />, primary: true,
  routes: [{ path: '/finance', page: lazy(() => import('./pages/FinancePage')) }],
  topBar: lazy(() => home().then((m) => ({ default: m.AccountsBar }))),
  quickAdd: { title: 'Yeni əməliyyat', component: lazy(() => import('./forms/QuickAdd')) },
  widgets: [
    { slot: 'side', order: 1, component: lazy(() => home().then((m) => ({ default: m.QuickAddWidget }))) },
    { slot: 'main', order: 2, component: lazy(() => home().then((m) => ({ default: m.BalanceWidget }))) },
    { slot: 'side', order: 5, component: lazy(() => home().then((m) => ({ default: m.DebtsWidget }))) },
    { slot: 'main', order: 7, component: lazy(() => home().then((m) => ({ default: m.RecentWidget }))) },
  ],
  entities: { account: 'hesab', transaction: 'əməliyyat', debt: 'borc', recurring: 'daimi ödəniş', budget: 'limit', category: 'kateqoriya' },
};
