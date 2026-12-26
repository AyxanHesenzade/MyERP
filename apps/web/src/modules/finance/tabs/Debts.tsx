import { MoreOutlined } from '@ant-design/icons';
import { App, Button, Checkbox, Dropdown, Progress } from 'antd';
import { useState } from 'react';
import { useAction } from '../../../core/api/hooks';
import { useSession } from '../../../core/auth/session';
import { useAccess } from '../../../core/registry/access';
import { due } from '../../../core/ui/dates';
import { percent, totals } from '../../../core/ui/format';
import { Money, MoneyList } from '../../../core/ui/Money';
import { Loaded } from '../../../core/ui/State';
import { financeApi } from '../api';
import { DebtDialog, PayDialog } from '../forms/dialogs';
import { useDebts } from '../hooks';
import type { Debt } from '../types';

const isOpen = (d: Debt) => d.status === 'open' || d.status === 'overdue';
const state = (d: Debt) => (d.status === 'closed' ? 'bağlanıb' : d.status === 'written_off' ? 'bağışlanıb' : d.dueOn ? due(d.dueOn) : 'vaxtı yazılmayıb');

export function Debts() {
  const { baseCurrency } = useSession();
  const { canWrite } = useAccess('finance');
  const { modal } = App.useApp();
  const [all, setAll] = useState(false);
  const query = useDebts(all);
  const [adding, setAdding] = useState<Debt['direction']>();
  const [paying, setPaying] = useState<Debt>();
  const forgive = useAction(financeApi.writeOffDebt);
  const cancel = useAction(financeApi.cancelDebt);

  const menu = (d: Debt) => [
    { key: 'forgive', label: 'Bağışlandı', onClick: () => void modal.confirm({
      title: 'Qalan borc bağışlansın?', content: `${d.contact}. Borc bağlanacaq, hesablara toxunulmayacaq.`, okText: 'Bağışla', cancelText: 'İmtina',
      onOk: () => forgive.run(d.id),
    }) },
    { key: 'cancel', danger: true, label: 'Səhvdir, ləğv et', onClick: () => void modal.confirm({
      title: 'Borc ləğv edilsin?', content: `${d.contact}. Borc alınanda yazılan pul hərəkəti də ləğv olunacaq.`, okText: 'Ləğv et', cancelText: 'Saxla',
      okButtonProps: { danger: true }, onOk: () => cancel.run(d.id),
    }) },
  ];

  const column = (data: Debt[], direction: Debt['direction'], title: string, add: string, pay: string, empty: string) => {
    const list = data.filter((d) => d.direction === direction);
    return (
      <section>
        <div className="head"><h2>{title}</h2><MoneyList items={totals(list.filter(isOpen).map((d) => ({ currency: d.currency, value: d.remaining })), baseCurrency)} /></div>
        {list.map((d) => (
          <article key={d.id} className="debt">
            <div className="debt-top"><b>{d.contact}</b><Money value={isOpen(d) ? d.remaining : d.principal} currency={d.currency} /></div>
            <Progress percent={percent(d.paid, d.principal)} showInfo={false} size="small" aria-label="Ödənilən hissə" />
            <div className="debt-foot">
              <small className={d.status === 'overdue' ? 'late' : 'muted'}>{[state(d), d.note, d.visibility === 'private' && 'şəxsi'].filter(Boolean).join(', ')}</small>
              {canWrite && isOpen(d) && (
                <span className="acts">
                  <Button size="small" onClick={() => setPaying(d)}>{pay}</Button>
                  <Dropdown trigger={['click']} placement="bottomRight" menu={{ items: menu(d) }}>
                    <Button type="text" size="small" icon={<MoreOutlined />} aria-label={`Əməllər: ${d.contact}`} />
                  </Dropdown>
                </span>
              )}
            </div>
          </article>
        ))}
        {!list.length && <p className="empty">{empty}</p>}
        {canWrite && <Button onClick={() => setAdding(direction)}>{add}</Button>}
      </section>
    );
  };
  return (
    <>
      <Loaded query={query}>{(data) => (
        <div className="two">
          {column(data, 'payable', 'Mən borcluyam', 'Borc aldım', 'Ödə', 'Heç kimə borcun yoxdur.')}
          {column(data, 'receivable', 'Mənə borcludurlar', 'Borc verdim', 'Qaytardı', 'Sənə borclu olan yoxdur.')}
        </div>
      )}</Loaded>
      <Checkbox className="below" checked={all} onChange={(e) => setAll(e.target.checked)}>Bağlananları da göstər</Checkbox>
      {adding && <DebtDialog direction={adding} onClose={() => setAdding(undefined)} />}
      {paying && <PayDialog debt={paying} onClose={() => setPaying(undefined)} />}
    </>
  );
}
