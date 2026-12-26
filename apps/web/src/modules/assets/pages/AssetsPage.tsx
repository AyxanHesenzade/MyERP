import { MoreOutlined } from '@ant-design/icons';
import { Button, Dropdown } from 'antd';
import { useState } from 'react';
import { useSession } from '../../../core/auth/session';
import { useAccess } from '../../../core/registry/access';
import { date } from '../../../core/ui/dates';
import { Choice } from '../../../core/ui/fields';
import { totals } from '../../../core/ui/format';
import { Money } from '../../../core/ui/Money';
import { Loaded } from '../../../core/ui/State';
import { useItems, type Item, type ItemStatus } from '../api';
import { AddItemDialog, DisposeDialog, EditItemDialog, SellDialog } from '../dialogs';

type Filter = ItemStatus | 'all';
const EMPTY: Record<Filter, string> = { owned: 'Hələ əşya yazmamısan.', sold: 'Satılan əşya yoxdur.', disposed: 'Silinən əşya yoxdur.', all: 'Hələ əşya yazmamısan.' };

export default function AssetsPage() {
  const { baseCurrency } = useSession();
  const { canWrite } = useAccess('assets');
  const [status, setStatus] = useState<Filter>('owned');
  const query = useItems(status);
  const [open, setOpen] = useState<{ type: 'edit' | 'sell' | 'dispose'; item: Item } | { type: 'add' }>();
  const close = () => setOpen(undefined);

  const state = (i: Item) => (i.status === 'sold' ? `satılıb${i.closedOn ? `, ${date(i.closedOn)}` : ''}` : i.status === 'disposed' ? `silinib${i.closedOn ? `, ${date(i.closedOn)}` : ''}` : null);
  return (
    <div className="page">
      <div className="page-head"><h1>Əmlak</h1>{canWrite && <Button type="primary" onClick={() => setOpen({ type: 'add' })}>Əşya əlavə et</Button>}</div>
      <div className="tools">
        <Choice<Filter> block={false} label="Vəziyyət" value={status} onChange={setStatus}
          options={[{ label: 'Məndə', value: 'owned' }, { label: 'Satılıb', value: 'sold' }, { label: 'Silinib', value: 'disposed' }, { label: 'Hamısı', value: 'all' }]} />
      </div>
      <Loaded query={query} rows={6}>{(data) => (
        <>
          {status === 'owned' && (
            <dl className="sums"><div><dt>Ümumi dəyər</dt><dd className="money-list">{totals(data.totals, baseCurrency).map((t) => <Money key={t.currency} value={t.value} currency={t.currency} />)}</dd></div></dl>
          )}
          {data.items.length ? (
            <ul>
              {data.items.map((i) => {
                const value = i.status === 'sold' ? i.soldPrice : i.currentValue ?? i.purchasePrice;
                return (
                  <li key={i.id} className="item">
                    <span className="item-main">
                      <b>{i.name}</b>
                      <small className="muted">{[state(i), i.category, i.purchasedOn && `alınıb: ${date(i.purchasedOn)}`, i.visibility === 'private' && 'şəxsi', i.note].filter(Boolean).join(', ')}</small>
                    </span>
                    <span className="item-side">
                      {value ? <Money value={value} currency={i.currency} /> : <small className="muted">dəyəri yazılmayıb</small>}
                      {i.purchasePrice && value !== i.purchasePrice && <small className="muted">alış: <Money value={i.purchasePrice} currency={i.currency} /></small>}
                    </span>
                    {canWrite && i.status === 'owned' && (
                      <Dropdown trigger={['click']} placement="bottomRight" menu={{ items: [
                        { key: 'edit', label: 'Düzəliş et', onClick: () => setOpen({ type: 'edit', item: i }) },
                        { key: 'sell', label: 'Sat', onClick: () => setOpen({ type: 'sell', item: i }) },
                        { key: 'dispose', danger: true, label: 'Sil', onClick: () => setOpen({ type: 'dispose', item: i }) },
                      ] }}>
                        <Button type="text" size="small" icon={<MoreOutlined />} aria-label={`Əməllər: ${i.name}`} />
                      </Dropdown>
                    )}
                  </li>
                );
              })}
            </ul>
          ) : <p className="empty">{EMPTY[status]}</p>}
        </>
      )}</Loaded>
      {open?.type === 'add' && <AddItemDialog onClose={close} />}
      {open?.type === 'edit' && <EditItemDialog item={open.item} onClose={close} />}
      {open?.type === 'sell' && <SellDialog item={open.item} onClose={close} />}
      {open?.type === 'dispose' && <DisposeDialog item={open.item} onClose={close} />}
    </div>
  );
}
