import { CopyOutlined, MoreOutlined } from '@ant-design/icons';
import { App, Button, Dropdown, Form, Input, Modal } from 'antd';
import { useState } from 'react';
import { useAction } from '../../../core/api/hooks';
import { useSession } from '../../../core/auth/session';
import { useModules, type Access } from '../../../core/registry/access';
import { copyText } from '../../../core/ui/copy';
import { moment } from '../../../core/ui/dates';
import { Dialog } from '../../../core/ui/Dialog';
import { Choice, TextField } from '../../../core/ui/fields';
import { Loaded } from '../../../core/ui/State';
import { settingsApi, useMembers, type Member, type Role } from '../api';

const ROLES: { label: string; value: Role }[] = [{ label: 'User', value: 'user' }, { label: 'Admin', value: 'admin' }];
const ACCESS: { label: string; value: Access }[] = [{ label: 'Görmür', value: 'none' }, { label: 'Baxır', value: 'read' }, { label: 'Yazır', value: 'write' }];

export function Members() {
  const me = useSession();
  const { modal } = App.useApp();
  const query = useMembers();
  const update = useAction(settingsApi.updateMember);
  const reset = useAction(settingsApi.resetPassword);
  const [adding, setAdding] = useState(false);
  const [rights, setRights] = useState<Member>();
  const [secret, setSecret] = useState<{ login: string; password: string }>();

  const menu = (m: Member) => [
    { key: 'rights', label: 'Şöbə hüquqları', onClick: () => setRights(m) },
    { key: 'role', label: m.role === 'admin' ? 'Admin hüququnu al' : 'Admin et', onClick: () => void modal.confirm({
      title: m.role === 'admin' ? 'Admin hüququ alınsın?' : 'Admin edilsin?', content: m.role === 'admin' ? m.fullName : `${m.fullName} istifadəçiləri, şöbələri və tarixçəni idarə edəcək.`,
      okText: 'Bəli', cancelText: 'İmtina', onOk: () => update.run({ id: m.id, role: m.role === 'admin' ? 'user' : 'admin' }),
    }) },
    { key: 'reset', label: 'Parolu sıfırla', onClick: () => void modal.confirm({
      title: 'Parol sıfırlansın?', content: `${m.fullName} bütün cihazlardan çıxacaq, yeni müvəqqəti parol yaranacaq.`, okText: 'Sıfırla', cancelText: 'İmtina',
      onOk: () => reset.run(m.id, { done: (r) => setSecret({ login: m.login, password: r.temporaryPassword }) }),
    }) },
    m.disabledAt
      ? { key: 'enable', label: 'Girişi aç', onClick: () => void update.run({ id: m.id, disabled: false }) }
      : { key: 'disable', danger: true, label: 'Girişi bağla', onClick: () => void modal.confirm({
        title: 'Giriş bağlansın?', content: `${m.fullName} sistemə girə bilməyəcək. Yazdıqları qalır.`, okText: 'Bağla', cancelText: 'İmtina', okButtonProps: { danger: true },
        onOk: () => update.run({ id: m.id, disabled: true }),
      }) },
  ];

  return (
    <>
      <Loaded query={query}>{(list) => (
        <ul>
          {list.map((m) => (
            <li key={m.id} className={`item${m.disabledAt ? ' off' : ''}`}>
              <span className="item-main"><b>{m.fullName}</b><small className="muted">{[m.login, m.role, m.userId === me.userId && 'sən'].filter(Boolean).join(', ')}</small></span>
              <span className="item-side"><small className="muted">{m.disabledAt ? 'girişi bağlıdır' : m.lastLoginAt ? `son giriş: ${moment(m.lastLoginAt).toLocaleLowerCase('az')}` : 'hələ girməyib'}</small></span>
              {m.userId !== me.userId ? (
                <Dropdown trigger={['click']} placement="bottomRight" menu={{ items: menu(m) }}>
                  <Button type="text" size="small" icon={<MoreOutlined />} aria-label={`Əməllər: ${m.fullName}`} />
                </Dropdown>
              ) : <span className="item-gap" />}
            </li>
          ))}
        </ul>
      )}</Loaded>
      <Button className="below" onClick={() => setAdding(true)}>İstifadəçi əlavə et</Button>
      {adding && <MemberDialog onClose={() => setAdding(false)} onCreated={setSecret} />}
      {rights && <RightsDialog member={rights} onClose={() => setRights(undefined)} />}
      {secret && <SecretDialog {...secret} onClose={() => setSecret(undefined)} />}
    </>
  );
}

function MemberDialog({ onClose, onCreated }: { onClose: () => void; onCreated: (s: { login: string; password: string }) => void }) {
  return (
    <Dialog<{ fullName: string; login: string; role: Role }, { login: string; password: string }> title="Yeni istifadəçi" ok="Yarat" onClose={onClose} onDone={onCreated} initial={{ role: 'user' }}
      save={async (v) => {
        const login = v.login.trim().toLowerCase();
        const r = await settingsApi.createMember({ fullName: v.fullName.trim(), login, role: v.role });
        return { login, password: r.temporaryPassword };
      }}>
      <TextField name="fullName" label="Ad" message="Adını yaz" autoFocus />
      <Form.Item name="login" label="Login" rules={[{ required: true, pattern: /^\s*\S{3,}\s*$/, message: 'Ən azı 3 simvol, boşluqsuz' }]}><Input autoComplete="off" autoCapitalize="none" maxLength={200} /></Form.Item>
      <Form.Item name="role" label="Rol"><Choice options={ROLES} /></Form.Item>
    </Dialog>
  );
}

function RightsDialog({ member, onClose }: { member: Member; onClose: () => void }) {
  const { data = [] } = useModules();
  // İstisna yazılmayıbsa, hər iki rol yaza bilir (BE qaydası).
  const before = Object.fromEntries(data.map((m) => [m.key, member.modules[m.key] ?? 'write' as Access]));
  return (
    <Dialog<Record<string, Access>> title={`${member.fullName}: şöbə hüquqları`} ok="Yadda saxla" onClose={onClose} initial={before}
      save={(v) => {
        const modules = Object.fromEntries(Object.entries(v).filter(([k, x]) => x !== before[k]));
        return Object.keys(modules).length ? settingsApi.updateMember({ id: member.id, modules }) : Promise.resolve();
      }}>
      {data.map((m) => <Form.Item key={m.key} name={m.key} label={m.isEnabled ? m.name : `${m.name} (söndürülüb)`}><Choice options={ACCESS} /></Form.Item>)}
    </Dialog>
  );
}

function SecretDialog({ login, password, onClose }: { login: string; password: string; onClose: () => void }) {
  const { message } = App.useApp();
  return (
    <Modal open title="Müvəqqəti parol" onCancel={onClose} width={420} mask={{ closable: false }} keyboard={false} footer={<Button type="primary" onClick={onClose}>Yazdım, bağla</Button>}>
      <p className="lead">Bu parol bir dəfə göstərilir. <b>{login}</b> ilk girişdə onu dəyişəcək.</p>
      <div className="secret">
        <code>{password}</code>
        <Button icon={<CopyOutlined />} onClick={() => void copyText(password).then((ok) => (ok ? message.success('Kopyalandı') : message.error('Kopyalanmadı, əl ilə seç')))}>Kopyala</Button>
      </div>
    </Modal>
  );
}
