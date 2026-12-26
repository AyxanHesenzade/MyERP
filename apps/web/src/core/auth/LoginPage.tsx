import { Alert, Button, Form, Input } from 'antd';
import { useState } from 'react';
import { useAction } from '../api/hooks';
import { rememberedCompany } from '../ui/company';
import { useAuth } from './session';

export function LoginPage() {
  const { login } = useAuth();
  const { run, busy } = useAction(login);
  const [error, setError] = useState('');
  return (
    <main className="login">
      <Form<{ login: string; password: string }> layout="vertical" requiredMark={false} className="login-box" size="large"
        onFinish={(v) => { setError(''); void run(v, { fail: (e) => setError(e.message) }); }}>
        <h1>{rememberedCompany()}</h1>
        {error && <Alert type="error" title={error} className="form-error" />}
        <Form.Item name="login" label="Login" rules={[{ required: true, whitespace: true, message: 'Loginini yaz' }]}>
          <Input autoFocus autoComplete="username" autoCapitalize="none" />
        </Form.Item>
        <Form.Item name="password" label="Parol" rules={[{ required: true, message: 'Parolunu yaz' }]}>
          <Input.Password autoComplete="current-password" />
        </Form.Item>
        <Button type="primary" htmlType="submit" block loading={busy}>Daxil ol</Button>
      </Form>
    </main>
  );
}
