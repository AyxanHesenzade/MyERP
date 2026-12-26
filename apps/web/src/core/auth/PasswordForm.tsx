import { Alert, Button, Form, Input } from 'antd';
import { useState } from 'react';
import { useAction } from '../api/hooks';
import { applyServerError } from '../ui/Dialog';
import { useAuth } from './session';

interface Values { currentPassword: string; newPassword: string; repeat: string }

export function PasswordForm({ temporary, onDone }: { temporary?: boolean; onDone: () => void }) {
  const [form] = Form.useForm<Values>();
  const [error, setError] = useState('');
  const { changePassword } = useAuth();
  const { run, busy } = useAction(changePassword);
  return (
    <Form form={form} layout="vertical" requiredMark={false} onFinish={({ currentPassword, newPassword }) => {
      setError('');
      void run({ currentPassword, newPassword }, {
        done: () => { form.resetFields(); onDone(); },
        fail: (e) => setError(applyServerError(form, e)),
      });
    }}>
      {error && <Alert type="error" title={error} className="form-error" />}
      <Form.Item name="currentPassword" label={temporary ? 'Müvəqqəti parol' : 'Hazırkı parol'} rules={[{ required: true, message: 'Hazırkı parolu yaz' }]}>
        <Input.Password autoComplete="current-password" autoFocus={temporary} />
      </Form.Item>
      <Form.Item name="newPassword" label="Yeni parol" extra="Ən azı 10 simvol" rules={[{ required: true, min: 10, message: 'Ən azı 10 simvol yaz' }]}>
        <Input.Password autoComplete="new-password" />
      </Form.Item>
      <Form.Item name="repeat" label="Yeni parol, bir də" dependencies={['newPassword']} rules={[({ getFieldValue }) => ({
        validator: (_, v) => (v === getFieldValue('newPassword') ? Promise.resolve() : Promise.reject(new Error('Parollar eyni deyil'))),
      })]}>
        <Input.Password autoComplete="new-password" />
      </Form.Item>
      <Button type="primary" htmlType="submit" loading={busy} block={temporary}>Parolu dəyiş</Button>
    </Form>
  );
}
