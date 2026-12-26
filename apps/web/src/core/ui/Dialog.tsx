import { Alert, Form, Modal, type FormInstance } from 'antd';
import { useState, type ReactNode } from 'react';
import type { ApiError } from '../api/client';
import { useAction } from '../api/hooks';

/** Server xətasını sahələrin altına yazır, formada yeri olmayanı mətn kimi qaytarır. */
export function applyServerError(form: FormInstance, error: ApiError): string {
  const known = Object.keys(form.getFieldsValue());
  const path = (field: string) => field.split('.').map((p) => (/^\d+$/.test(p) ? Number(p) : p));
  const mine = error.fields.filter((f) => known.includes(f.field.split('.')[0]!));
  const rest = error.fields.filter((f) => !mine.includes(f));
  if (mine.length) {
    form.setFields(mine.map((f) => ({ name: path(f.field), errors: [f.message] })));
    form.scrollToField(path(mine[0]!.field));
  }
  if (rest.length) return rest.map((f) => f.message).join('. ');
  return mine.length ? '' : error.message;
}

export function Dialog<T extends object, R = unknown>({ title, ok, save, onDone, onClose, initial, disabled, width = 420, children }: {
  title: string; ok: string; save: (values: T, key: string) => Promise<R>; onDone?: (result: R) => void; onClose: () => void;
  initial?: Partial<T>; disabled?: boolean; width?: number; children: ReactNode;
}) {
  const [form] = Form.useForm<T>();
  const [error, setError] = useState('');
  const { run, busy } = useAction(save);
  return (
    <Modal open title={title} okText={ok} cancelText="İmtina" confirmLoading={busy} onCancel={onClose} onOk={form.submit} width={width}
      mask={{ closable: false }} okButtonProps={{ disabled }} cancelButtonProps={{ disabled: busy }}>
      <Form form={form} layout="vertical" requiredMark={false} initialValues={initial} scrollToFirstError
        // Tarixi təsdiqləyən Enter formanı göndərməsin.
        onKeyDown={(e) => { if (e.key === 'Enter' && (e.target as HTMLElement).closest('.ant-picker')) e.preventDefault(); }}
        onFinish={(v: T) => {
        setError('');
        void run(v, { done: (r) => { onClose(); onDone?.(r); }, fail: (e) => setError(applyServerError(form, e)) });
      }}>
        {error && <Alert type="error" title={error} className="form-error" />}
        {children}
        <button type="submit" hidden disabled={disabled} />
      </Form>
    </Modal>
  );
}
