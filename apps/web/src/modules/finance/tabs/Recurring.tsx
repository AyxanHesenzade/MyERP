import { MoreOutlined } from '@ant-design/icons';
import { App, Button, Dropdown } from 'antd';
import { useState } from 'react';
import { useAction } from '../../../core/api/hooks';
import { useAccess } from '../../../core/registry/access';
import { date, due } from '../../../core/ui/dates';
import { Money } from '../../../core/ui/Money';
import { Loaded } from '../../../core/ui/State';
import { financeApi } from '../api';
import { ConfirmRecurringDialog, RecurringDialog } from '../forms/recurring';
import { useRecurring } from '../hooks';
import type { Recurring } from '../types';

const EVERY = { weekly: ['hər həftə', 'həftədə bir'], monthly: ['hər ay', 'ayda bir'], yearly: ['hər il', 'ildə bir'] } as const;
const every = (r: Recurring) => (r.interval === 1 ? EVERY[r.frequency][0] : `${r.interval} ${EVERY[r.frequency][1]}`);

export function RecurringTab() {
  const { canWrite } = useAccess('finance');
  const { modal } = App.useApp();
  const query = useRecurring();
  const [editing, setEditing] = useState<Recurring | 'new'>();
  const [paying, setPaying] = useState<Recurring>();
  const skip = useAction(financeApi.skipRecurring);
  const update = useAction(financeApi.updateRecurring);

  const row = (r: Recurring) => {
    const waiting = r.isActive && r.isDue;
    return (
      <li key={r.id} className={`item${r.isActive ? '' : ' off'}`}>
        <span className="item-main">
          <b>{r.name}</b>
          <small className="muted">{[every(r), r.account, r.mode === 'auto' && 'özü yazılır', r.endOn && `son: ${date(r.endOn)}`].filter(Boolean).join(', ')}</small>
        </span>
        <span className="item-side">
          <span className={r.kind === 'income' ? 'plus' : ''}><Money value={r.kind === 'income' ? r.amount : `-${r.amount}`} currency={r.currency} sign /></span>
          <small className={waiting ? 'late' : 'muted'}>{r.isActive ? `${date(r.nextRunOn)}, ${due(r.nextRunOn)}` : 'dayandırılıb'}</small>
        </span>
        {canWrite && (
          <span className="acts">
            {waiting && r.mode === 'confirm' && <Button size="small" type="primary" onClick={() => setPaying(r)}>{r.kind === 'income' ? 'Gəldi' : 'Ödədim'}</Button>}
            {waiting && r.mode === 'confirm' && <Button size="small" onClick={() => void modal.confirm({
              title: 'Bu dəfə ötürülsün?', content: `${r.name}: heç nə yazılmayacaq, növbəti vaxta keçəcək.`, okText: 'Ötür', cancelText: 'İmtina', onOk: () => skip.run(r.id),
            })}>Ötür</Button>}
            <Dropdown trigger={['click']} placement="bottomRight" menu={{ items: [
              { key: 'edit', label: 'Düzəliş et', onClick: () => setEditing(r) },
              { key: 'pause', label: r.isActive ? 'Dayandır' : 'Davam etdir', onClick: () => void update.run({ id: r.id, isActive: !r.isActive }) },
            ] }}>
              <Button type="text" size="small" icon={<MoreOutlined />} aria-label={`Əməllər: ${r.name}`} />
            </Dropdown>
          </span>
        )}
      </li>
    );
  };

  return (
    <>
      <Loaded query={query}>{(data) => {
        const waiting = data.filter((r) => r.isActive && r.isDue);
        const next = data.filter((r) => r.isActive && !r.isDue).sort((a, b) => a.nextRunOn.localeCompare(b.nextRunOn));
        const paused = data.filter((r) => !r.isActive);
        return (
          <>
            {waiting.length > 0 && <section className="group"><h3>Vaxtı çatıb</h3><ul>{waiting.map(row)}</ul></section>}
            {next.length > 0 && <section className="group"><h3>Növbəti</h3><ul>{next.map(row)}</ul></section>}
            {paused.length > 0 && <section className="group"><h3>Dayandırılıb</h3><ul>{paused.map(row)}</ul></section>}
            {!data.length && <p className="empty">Kirayə, internet, maaş kimi təkrarlananları bir dəfə yaz, vaxtı çatanda yadına salınsın.</p>}
          </>
        );
      }}</Loaded>
      {canWrite && <Button className="below" onClick={() => setEditing('new')}>Daimi ödəniş əlavə et</Button>}
      {editing && <RecurringDialog item={editing === 'new' ? undefined : editing} onClose={() => setEditing(undefined)} />}
      {paying && <ConfirmRecurringDialog item={paying} onClose={() => setPaying(undefined)} />}
    </>
  );
}
