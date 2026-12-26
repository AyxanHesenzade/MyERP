import { App, Button } from 'antd';
import { useAction } from '../../../core/api/hooks';
import { PasswordForm } from '../../../core/auth/PasswordForm';
import { useAuth, useSession } from '../../../core/auth/session';
import { Notifications } from './Notifications';

export function Account() {
  const me = useSession();
  const { message } = App.useApp();
  const { logout } = useAuth();
  const out = useAction(logout);
  return (
    <div className="narrow">
      <div className="item">
        <span className="item-main"><b>{me.fullName}</b><small className="muted">{me.login}, {me.role === 'admin' ? 'admin' : 'user'}</small></span>
        <Button size="small" loading={out.busy} onClick={() => void out.run(undefined)}>Çıxış</Button>
      </div>
      <Notifications />
      <section className="block">
        <h2>Parolu dəyiş</h2>
        <p className="muted small lead">Başqa cihazlardakı girişlər bağlanacaq.</p>
        <PasswordForm onDone={() => message.success('Parol dəyişdi')} />
      </section>
    </div>
  );
}
