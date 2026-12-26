import { LogoutOutlined, PlusOutlined } from '@ant-design/icons';
import { Button, Modal } from 'antd';
import { Suspense, useEffect, useState } from 'react';
import { NavLink, Outlet, useLocation } from 'react-router';
import { useAction } from '../api/hooks';
import { useAuth, useSession } from '../auth/session';
import { useOpenModules } from '../registry/registry';
import { rememberCompany } from '../ui/company';
import { Boundary, Loading } from '../ui/State';

export function Shell() {
  const { companyName } = useSession();
  const open = useOpenModules();
  const { pathname } = useLocation();
  const { logout } = useAuth();
  const out = useAction(logout);
  const [adding, setAdding] = useState(false);
  const quick = open.find((m) => m.quickAdd && m.access === 'write')?.quickAdd;
  const canAdd = !!quick;

  useEffect(() => rememberCompany(companyName), [companyName]);
  useEffect(() => { window.scrollTo(0, 0); }, [pathname]);
  useEffect(() => {
    if (!canAdd) return;
    const onKey = (e: KeyboardEvent) => {
      const busy = (e.target as HTMLElement).closest('input, textarea, [role="combobox"], .ant-modal');
      if (e.key === '+' && !busy) { e.preventDefault(); setAdding(true); }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [canAdd]);

  return (
    <div className="shell">
      <aside className="side">
        <div className="brand">{companyName}</div>
        <nav aria-label="Şöbələr">
          {open.map((m) => (
            <NavLink key={m.key} to={m.path} end={m.path === '/'} className="nav">{m.icon}<span>{m.name}</span></NavLink>
          ))}
        </nav>
        <button type="button" className="nav out" disabled={out.busy} onClick={() => void out.run(undefined)}><LogoutOutlined /><span>Çıxış</span></button>
      </aside>
      <div className="body">
        <header className="top">
          <Suspense>{open.map((m) => m.topBar && <m.topBar key={m.key} />)}</Suspense>
        </header>
        <main>
          <Boundary key={pathname}><Suspense fallback={<Loading rows={6} />}><Outlet /></Suspense></Boundary>
        </main>
      </div>
      {quick && pathname !== '/' && (
        <Button type="primary" shape="circle" className="fab" icon={<PlusOutlined />} aria-label="Xərc və ya gəlir yaz" onClick={() => setAdding(true)} />
      )}
      {quick && (
        <Modal open={adding} onCancel={() => setAdding(false)} footer={null} title={quick.title} width={420} destroyOnHidden>
          <Suspense fallback={<Loading />}><quick.component onDone={() => setAdding(false)} /></Suspense>
        </Modal>
      )}
    </div>
  );
}
