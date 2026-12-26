import { Button } from 'antd';
import { useAction } from '../api/hooks';
import { PasswordForm } from './PasswordForm';
import { useAuth } from './session';

export function ForcedPasswordPage() {
  const { logout, passwordChanged } = useAuth();
  const out = useAction(logout);
  return (
    <main className="login">
      <div className="login-box">
        <h1>Yeni parol qoy</h1>
        <p className="muted lead">Müvəqqəti parolla girmisən. Davam etmək üçün öz parolunu yaz.</p>
        <PasswordForm temporary onDone={passwordChanged} />
        <Button type="link" block loading={out.busy} onClick={() => void out.run(undefined)}>Çıxış</Button>
      </div>
    </main>
  );
}
