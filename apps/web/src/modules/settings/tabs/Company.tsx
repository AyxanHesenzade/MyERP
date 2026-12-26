import { App, Button, Input, Switch } from 'antd';
import { useState, type FormEvent } from 'react';
import { useAction } from '../../../core/api/hooks';
import { useSession } from '../../../core/auth/session';
import { useModules } from '../../../core/registry/access';
import { Loaded } from '../../../core/ui/State';
import { settingsApi } from '../api';

export function Company() {
  return <div className="narrow"><Name /><Modules /></div>;
}

function Name() {
  const { companyName } = useSession();
  const { message } = App.useApp();
  const [name, setName] = useState(companyName);
  const [error, setError] = useState('');
  const { run, busy } = useAction(settingsApi.rename);
  const text = name.trim();
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!text) { setError('Adı yaz'); return; }
    setError('');
    void run(text, { done: () => message.success('Ad dəyişdi'), fail: (x) => setError(x.fields[0]?.message ?? x.message) });
  };
  return (
    <form className="line-form" onSubmit={submit}>
      <label htmlFor="company-name">Şirkətin adı</label>
      <Input id="company-name" value={name} maxLength={100} onChange={(e) => setName(e.target.value)} />
      <Button htmlType="submit" loading={busy} disabled={text === companyName}>Yadda saxla</Button>
      {error && <p className="late" role="alert">{error}</p>}
    </form>
  );
}

function Modules() {
  const query = useModules();
  const { modal } = App.useApp();
  const { run, busy } = useAction(settingsApi.setModule);
  const toggle = (key: string, name: string, isEnabled: boolean) => {
    if (isEnabled) return void run({ key, isEnabled });
    void modal.confirm({
      title: `${name} söndürülsün?`, content: 'Şöbə hamı üçün menyudan çıxacaq. Məlumat silinmir, yenidən yandıranda qayıdacaq.', okText: 'Söndür', cancelText: 'Saxla',
      onOk: () => run({ key, isEnabled }),
    });
  };
  return (
    <section className="block">
      <h2>Şöbələr</h2>
      <Loaded query={query}>{(list) => (
        <ul>
          {list.map((m) => (
            <li key={m.key} className="item">
              <span className="item-main" id={`module-${m.key}`}>{m.name}</span>
              <Switch checked={m.isEnabled} disabled={busy} aria-labelledby={`module-${m.key}`} onChange={(v) => toggle(m.key, m.name, v)} />
            </li>
          ))}
        </ul>
      )}</Loaded>
    </section>
  );
}
