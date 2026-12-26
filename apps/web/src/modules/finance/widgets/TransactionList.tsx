import { MoreOutlined } from '@ant-design/icons';
import { App, Button, Dropdown } from 'antd';
import { useState } from 'react';
import { useAction } from '../../../core/api/hooks';
import { useAccess } from '../../../core/registry/access';
import { day, time } from '../../../core/ui/dates';
import { format, unsigned } from '../../../core/ui/format';
import { Money } from '../../../core/ui/Money';
import { financeApi } from '../api';
import { CategoryDialog, EditTransactionDialog } from '../forms/dialogs';
import { useAccounts } from '../hooks';
import type { Transaction } from '../types';

const out = (t: Transaction) => t.entries.find((e) => e.amount.startsWith('-'));
const into = (t: Transaction) => t.entries.find((e) => !e.amount.startsWith('-'));

const title = (t: Transaction) => {
  switch (t.kind) {
    case 'transfer': return t.hasPrivateSide ? 'Şəxsi hesabla köçürmə' : `${out(t)?.account} → ${into(t)?.account}`;
    case 'debt_in': return t.debt ? `${t.debt.contact}: borc, pul gəldi` : 'Şəxsi borc, pul gəldi';
    case 'debt_out': return t.debt ? `${t.debt.contact}: borc, pul getdi` : 'Şəxsi borc, pul getdi';
    case 'opening': return 'İlk qalıq';
    case 'adjustment': return 'Qalıq düzəlişi';
    default: return t.description;
  }
};
function detail(t: Transaction): string {
  const from = out(t);
  const to = into(t);
  return [
    t.entries.map((e) => e.category).filter(Boolean).join(', '),
    t.recurringId && 'daimi ödəniş',
    t.kind === 'transfer' && from && to && from.currency !== to.currency && `${format(unsigned(from.amount))} ${from.currency} çıxdı`,
    ['transfer', 'debt_in', 'debt_out'].includes(t.kind) && t.description,
  ].filter(Boolean).join(', ');
}

export function TransactionList({ items, empty }: { items: Transaction[]; empty: string }) {
  const { message, modal } = App.useApp();
  const { canWrite } = useAccess('finance');
  const { data: accounts = [] } = useAccounts();
  const cancel = useAction(financeApi.voidTransaction);
  const update = useAction(financeApi.updateTransaction);
  const [editing, setEditing] = useState<Transaction>();
  const [sorting, setSorting] = useState<Transaction>();
  if (!items.length) return <p className="empty">{empty}</p>;
  const groups = Map.groupBy(items, (t) => day(t.occurredAt));

  const menu = (t: Transaction) => {
    const single = (t.kind === 'expense' || t.kind === 'income') && t.entries.length === 1;
    const entry = t.entries[0]!;
    return [
      { key: 'edit', label: 'Düzəliş et', onClick: () => setEditing(t) },
      ...(single ? [{ key: 'category', label: 'Kateqoriya', onClick: () => setSorting(t) }] : []),
      ...(single ? accounts.filter((a) => a.id !== entry.accountId && a.currency === entry.currency).map((a) => ({
        key: a.id, label: `Hesabı dəyiş: ${a.name}`, onClick: () => void update.run({ id: t.id, accountId: a.id }),
      })) : []),
      { key: 'void', danger: true, label: 'Ləğv et', onClick: () => void modal.confirm({
        title: 'Əməliyyat ləğv edilsin?', content: title(t), okText: 'Ləğv et', cancelText: 'Saxla', okButtonProps: { danger: true },
        onOk: () => cancel.run(t.id, { done: () => message.success('Ləğv edildi') }),
      }) },
    ];
  };

  return (
    <>
      {[...groups].map(([name, list]) => (
        <section key={name} className="day">
          <h3>{name}</h3>
          <ul>
            {list.map((t) => {
              const entry = into(t) ?? t.entries[0];
              const more = detail(t);
              return (
                <li key={t.id} className="row">
                  <time dateTime={t.occurredAt}>{time(t.occurredAt)}</time>
                  <span className="row-title">{title(t)}{more && <small className="muted">{more}</small>}</span>
                  <span className="row-account">{t.kind === 'transfer' ? 'köçürmə' : entry?.account}</span>
                  <span className={t.kind === 'income' ? 'plus' : t.kind === 'expense' ? '' : 'neutral'}>
                    {entry && <Money value={entry.amount} currency={entry.currency} sign={t.kind !== 'transfer' || t.hasPrivateSide} />}
                  </span>
                  {canWrite && !t.hasPrivateSide ? (
                    <Dropdown trigger={['click']} placement="bottomRight" menu={{ items: menu(t) }}>
                      <Button type="text" size="small" icon={<MoreOutlined />} aria-label={`Əməllər: ${title(t)}`} />
                    </Dropdown>
                  ) : <span />}
                </li>
              );
            })}
          </ul>
        </section>
      ))}
      {editing && <EditTransactionDialog item={editing} onClose={() => setEditing(undefined)} />}
      {sorting && <CategoryDialog item={sorting} onClose={() => setSorting(undefined)} />}
    </>
  );
}
