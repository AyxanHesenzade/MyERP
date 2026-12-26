import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { App as AntApp, ConfigProvider } from 'antd';
import azAZ from 'antd/locale/az_AZ';
import { StrictMode, type ReactNode } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter, Link, Route, Routes } from 'react-router';
import { ApiError } from './core/api/client';
import { ForcedPasswordPage } from './core/auth/ForcedPasswordPage';
import { LoginPage } from './core/auth/LoginPage';
import { useSessionQuery, watchSession } from './core/auth/session';
import { Shell } from './core/layout/Shell';
import { useModules } from './core/registry/access';
import { modules, useOpenModules } from './core/registry/registry';
import { Loaded } from './core/ui/State';
import './styles.css';

const client = new QueryClient({ defaultOptions: { queries: {
  staleTime: 30_000, retry: (count, e) => count < 1 && e instanceof ApiError && e.uncertain,
} } });
watchSession(client);

const Closed = ({ text }: { text: string }) => <div className="failed"><p>{text}</p><Link to="/">Baş səhifəyə qayıt</Link></div>;

function Guard({ moduleKey, children }: { moduleKey: string; children: ReactNode }) {
  return useOpenModules().some((m) => m.key === moduleKey) ? children : <Closed text="Bu şöbə sənin üçün açıq deyil." />;
}

function Inside() {
  const access = useModules();
  return (
    <div className={access.data ? undefined : 'screen'}>
      <Loaded query={access}>{() => (
        <Routes>
          <Route element={<Shell />}>
            {modules.flatMap((m) => m.routes.map((r) => (
              <Route key={r.path} path={r.path} element={<Guard moduleKey={m.key}><r.page /></Guard>} />
            )))}
            <Route path="*" element={<Closed text="Belə səhifə yoxdur." />} />
          </Route>
        </Routes>
      )}</Loaded>
    </div>
  );
}

function Root() {
  const session = useSessionQuery();
  if (session.data === undefined) return <div className="screen"><Loaded query={session}>{() => null}</Loaded></div>;
  if (!session.data) return <LoginPage />;
  if (session.data.mustChangePassword) return <ForcedPasswordPage />;
  return <Inside key={session.data.userId} />;
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <ConfigProvider locale={azAZ} theme={{ token: {
      colorPrimary: '#0b5d5e', colorInfo: '#0b5d5e', colorSuccess: '#13703f', colorError: '#b3361b', colorText: '#16211f', colorBorder: '#c3cdca', borderRadius: 8,
      fontFamily: "'Segoe UI Variable Text', 'Segoe UI', system-ui, sans-serif", fontSize: 15,
    } }}>
      <AntApp notification={{ placement: 'bottomLeft' }}>
        <QueryClientProvider client={client}><BrowserRouter><Root /></BrowserRouter></QueryClientProvider>
      </AntApp>
    </ConfigProvider>
  </StrictMode>,
);
