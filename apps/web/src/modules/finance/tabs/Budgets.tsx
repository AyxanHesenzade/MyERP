import { App, Button, Form, Progress, Select } from 'antd';
import { useState } from 'react';
import { useAction } from '../../../core/api/hooks';
import { useSession } from '../../../core/auth/session';
import { useAccess } from '../../../core/registry/access';
import { monthName, today } from '../../../core/ui/dates';
import { Dialog } from '../../../core/ui/Dialog';
import { AmountField } from '../../../core/ui/fields';
import { format, parseAmount, percent, subtract, toCents, unsigned } from '../../../core/ui/format';
import { Money } from '../../../core/ui/Money';
import { Loaded } from '../../../core/ui/State';
import { financeApi } from '../api';
import { useBudgets, useCategories } from '../hooks';
import type { Budget } from '../types';

const ALL = 'all';
const nameOf = (b: Budget) => b.category ?? 'Bütün xərclər';

export function Budgets() {
  const { canWrite } = useAccess('finance');
  const { modal } = App.useApp();
  const query = useBudgets();
  const [editing, setEditing] = useState<Budget | 'new'>();
  const remove = useAction(financeApi.removeBudget);
  return (
    <>
      <p className="muted small lead">Ortaq hesabların {monthName(today().slice(0, 7))} xərci. Kateqoriya limiti yalnız kateqoriyası seçilmiş xərcləri sayır.</p>
      <Loaded query={query}>{(data) => (data.length ? (
        <ul>
          {data.map((b) => {
            const left = subtract(b.amount, b.spent);
            const over = toCents(left) < 0n;
            return (
              <li key={b.id} className="debt">
                <div className="debt-top"><b>{nameOf(b)}</b><span><Money value={b.spent} /> <span className="muted">/</span> <Money value={b.amount} currency={b.currency} /></span></div>
                <Progress percent={percent(b.spent, b.amount)} showInfo={false} size="small" strokeColor={over ? '#b3361b' : undefined} aria-label={`${nameOf(b)}: xərclənən hissə`} />
                <div className="debt-foot">
                  <small className={over ? 'late' : 'muted'}>{format(unsigned(left))} {b.currency} {over ? 'artıq xərclənib' : 'qalıb'}</small>
                  {canWrite && (
                    <span className="acts">
                      <Button size="small" onClick={() => setEditing(b)}>Dəyiş</Button>
                      <Button size="small" onClick={() => void modal.confirm({
                        title: 'Limit götürülsün?', content: `${nameOf(b)}. Keçmiş ayların limiti qalır.`, okText: 'Götür', cancelText: 'Saxla', onOk: () => remove.run(b.id),
                      })}>Götür</Button>
                    </span>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      ) : <p className="empty">Limit qoymamısan.</p>)}</Loaded>
      {canWrite && <Button className="below" onClick={() => setEditing('new')}>Limit qoy</Button>}
      {editing && <BudgetDialog item={editing === 'new' ? undefined : editing} taken={query.data ?? []} onClose={() => setEditing(undefined)} />}
    </>
  );
}

function BudgetDialog({ item, taken, onClose }: { item?: Budget; taken: Budget[]; onClose: () => void }) {
  const { baseCurrency } = useSession();
  const { data: categories = [], isPending } = useCategories();
  const used = new Set(taken.map((b) => b.categoryId ?? ALL));
  const options = [{ label: 'Bütün xərclər', value: ALL }, ...categories.filter((c) => c.kind === 'expense').map((c) => ({ label: c.name, value: c.id }))]
    .filter((o) => !used.has(o.value));
  return (
    <Dialog<{ categoryId: string; amount: string }> title={item ? `${nameOf(item)}: limit` : 'Limit qoy'} ok="Yadda saxla" onClose={onClose}
      initial={item ? { amount: item.amount } : { categoryId: used.has(ALL) ? undefined : ALL }}
      save={(v) => financeApi.setBudget({ categoryId: item ? item.categoryId : v.categoryId === ALL ? null : v.categoryId, amount: parseAmount(v.amount)! })}>
      {!item && (
        <Form.Item name="categoryId" label="Nəyə limit?" rules={[{ required: true, message: 'Seç' }]}>
          <Select options={options} loading={isPending} showSearch={{ optionFilterProp: 'label' }} />
        </Form.Item>
      )}
      <AmountField label="Ayda ən çoxu" currency={item?.currency ?? baseCurrency} autoFocus />
    </Dialog>
  );
}
