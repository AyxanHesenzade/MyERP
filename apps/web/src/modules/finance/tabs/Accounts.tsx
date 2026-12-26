import { MoreOutlined, SwapOutlined } from '@ant-design/icons';
import { App, Button, Dropdown } from 'antd';
import { useState } from 'react';
import { useAction } from '../../../core/api/hooks';
import { useAccess } from '../../../core/registry/access';
import { Money } from '../../../core/ui/Money';
import { Loaded } from '../../../core/ui/State';
import { financeApi } from '../api';
import { AccountDialog, accountType, BalanceDialog, RenameAccountDialog, TransferDialog } from '../forms/dialogs';
import { useAccounts, useArchivedAccounts } from '../hooks';
import type { Account } from '../types';

type Open = { type: 'balance' | 'rename'; account: Account } | { type: 'transfer' | 'new' };

export function Accounts() {
  const query = useAccounts();
  const { canWrite } = useAccess('finance');
  const { modal } = App.useApp();
  const update = useAction(financeApi.updateAccount);
  const [open, setOpen] = useState<Open>();
  const [archive, setArchive] = useState(false);
  const archived = useArchivedAccounts(archive);
  const close = () => setOpen(undefined);

  const menu = (a: Account) => [
    { key: 'rename', label: 'Adını dəyiş', onClick: () => setOpen({ type: 'rename', account: a }) },
    ...(a.isDefault ? [] : [
      { key: 'default', label: 'Standart et', onClick: () => void update.run({ id: a.id, isDefault: true }) },
      { key: 'archive', danger: true, label: 'Arxivlə', onClick: () => void modal.confirm({
        title: `${a.name} arxivlənsin?`, content: 'Hesab siyahıdan çıxacaq, əməliyyatları qalacaq.', okText: 'Arxivlə', cancelText: 'İmtina',
        onOk: () => update.run({ id: a.id, archived: true }),
      }) },
    ]),
  ];
  return (
    <Loaded query={query}>{(data) => (
      <>
        <ul className="accounts">
          {data.map((a) => (
            <li key={a.id}>
              <span><b>{a.name}</b><small className="muted">{[accountType(a.type) !== a.name && accountType(a.type), a.isDefault && 'standart hesab', a.visibility === 'private' && 'şəxsi'].filter(Boolean).join(', ')}</small></span>
              <Money value={a.balance} currency={a.currency} />
              {canWrite && (
                <span className="acts">
                  <Button size="small" onClick={() => setOpen({ type: 'balance', account: a })}>Qalığı düzəlt</Button>
                  <Dropdown trigger={['click']} placement="bottomRight" menu={{ items: menu(a) }}>
                    <Button type="text" size="small" icon={<MoreOutlined />} aria-label={`Əməllər: ${a.name}`} />
                  </Dropdown>
                </span>
              )}
            </li>
          ))}
        </ul>
        {!data.length && <p className="empty">Hesab yoxdur.</p>}
        {canWrite && (
          <div className="buttons">
            <Button icon={<SwapOutlined />} disabled={data.length < 2} onClick={() => setOpen({ type: 'transfer' })}>Köçürmə</Button>
            <Button onClick={() => setOpen({ type: 'new' })}>Yeni hesab</Button>
            <Button type="text" aria-expanded={archive} onClick={() => setArchive(!archive)}>{archive ? 'Arxivi gizlət' : 'Arxiv'}</Button>
          </div>
        )}
        {archive && (
          <section className="group">
            <h3>Arxivdə</h3>
            <Loaded query={archived} rows={2}>{(old) => (old.length ? (
              <ul className="accounts">
                {old.map((a) => (
                  <li key={a.id}>
                    <span><b>{a.name}</b></span>
                    <Money value={a.balance} currency={a.currency} />
                    <span className="acts"><Button size="small" disabled={update.busy} onClick={() => void update.run({ id: a.id, archived: false })}>Qaytar</Button></span>
                  </li>
                ))}
              </ul>
            ) : <p className="empty">Arxivdə hesab yoxdur.</p>)}</Loaded>
          </section>
        )}
        {open?.type === 'balance' && <BalanceDialog account={open.account} onClose={close} />}
        {open?.type === 'rename' && <RenameAccountDialog account={open.account} onClose={close} />}
        {open?.type === 'transfer' && <TransferDialog accounts={data} onClose={close} />}
        {open?.type === 'new' && <AccountDialog onClose={close} />}
      </>
    )}</Loaded>
  );
}
