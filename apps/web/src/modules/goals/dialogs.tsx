import { Form, Select } from 'antd';
import type { Dayjs } from 'dayjs';
import { useSession } from '../../core/auth/session';
import { useAccess } from '../../core/registry/access';
import { fromDate, toDate } from '../../core/ui/dates';
import { Dialog } from '../../core/ui/Dialog';
import { AmountField, compact, DateField, NoteField, orNull, PrivateField, TextField, visibility } from '../../core/ui/fields';
import { parseAmount } from '../../core/ui/format';
import { AccountField, defaultAccount, useAccounts } from '../finance/public';
import { goalsApi, useGoals, type Goal, type Metric, type Task } from './api';

const METRICS: { label: string; value: Metric }[] = [
  { label: 'Bütün pulum bu qədər olsun', value: 'balance' },
  { label: 'Bir hesabda bu qədər yığılsın', value: 'account' },
  { label: 'Aylıq gəlirim bu qədər olsun', value: 'monthly_income' },
  { label: 'Rəqəmi özüm yeniləyim', value: 'manual' },
];
const same = (body: object, item: object) => Object.fromEntries(Object.entries(body).filter(([k, x]) => x !== item[k as never]));

export function GoalDialog({ item, onClose }: { item?: Goal; onClose: () => void }) {
  const { baseCurrency } = useSession();
  const { canRead } = useAccess('finance');
  const { data: accounts = [] } = useAccounts();
  const metrics = METRICS.filter((m) => m.value === 'manual' || m.value === item?.metric || canRead);
  return (
    <Dialog<{ name: string; metric: Metric; accountId?: string; target: string; current?: string; dueOn?: Dayjs | null; note?: string; private?: boolean }>
      title={item ? 'Hədəfi düzəlt' : 'Yeni hədəf'} ok={item ? 'Yadda saxla' : 'Əlavə et'} onClose={onClose}
      initial={item ? { ...item, accountId: item.accountId ?? undefined, current: item.current ?? undefined, note: item.note ?? undefined, dueOn: toDate(item.dueOn), private: item.visibility === 'private' }
        : { metric: canRead ? 'balance' : 'manual', accountId: defaultAccount(accounts)?.id }}
      save={(v) => {
        const body = {
          name: v.name.trim(), metric: v.metric, target: parseAmount(v.target)!, accountId: v.metric === 'account' ? v.accountId ?? null : null,
          dueOn: fromDate(v.dueOn), note: orNull(v.note), visibility: visibility(v.private),
          ...(v.metric === 'manual' && { current: parseAmount(v.current, { zero: true }) ?? '0' }),
        };
        if (!item) return goalsApi.create(compact(body));
        const changed = same(body, item);
        return Object.keys(changed).length ? goalsApi.update({ id: item.id, ...changed }) : Promise.resolve();
      }}>
      <TextField name="name" label="Hədəf" message="Hədəfi yaz" max={200} autoFocus={!item} />
      <Form.Item name="metric" label="Necə ölçülsün?"><Select options={metrics} /></Form.Item>
      <Form.Item noStyle shouldUpdate>{({ getFieldValue }) => {
        const metric: Metric = getFieldValue('metric');
        const currency = metric === 'manual' ? null
          : metric === 'account' ? accounts.find((a) => a.id === getFieldValue('accountId'))?.currency : baseCurrency;
        return (
          <>
            {metric === 'account' && <AccountField />}
            <AmountField name="target" label="Nə qədər?" currency={currency} />
            {metric === 'manual' && <AmountField name="current" label="İndi nə qədərdir?" currency={currency} zero optional />}
          </>
        );
      }}</Form.Item>
      <DateField name="dueOn" label="Nə vaxta qədər? (istəyə görə)" />
      <NoteField />
      <PrivateField />
    </Dialog>
  );
}

export function CurrentDialog({ goal, onClose }: { goal: Goal; onClose: () => void }) {
  return (
    <Dialog<{ current: string }> title={goal.name} ok="Yenilə" onClose={onClose} initial={{ current: goal.current ?? '' }}
      save={(v) => goalsApi.update({ id: goal.id, current: parseAmount(v.current, { zero: true })! })}>
      <AmountField name="current" label="İndi nə qədərdir?" zero autoFocus />
    </Dialog>
  );
}

export function TaskDialog({ item, onClose }: { item?: Task; onClose: () => void }) {
  const { data: goals = [] } = useGoals('active');
  const options = goals.map((g) => ({ label: g.name, value: g.id }));
  if (item?.goalId && !goals.some((g) => g.id === item.goalId)) options.push({ label: item.goal ?? 'Hədəf', value: item.goalId });
  return (
    <Dialog<{ title: string; goalId?: string | null; dueOn?: Dayjs | null }> title={item ? 'Tapşırığı düzəlt' : 'Yeni tapşırıq'} ok={item ? 'Yadda saxla' : 'Əlavə et'} onClose={onClose}
      initial={item && { title: item.title, goalId: item.goalId ?? undefined, dueOn: toDate(item.dueOn) }}
      save={(v) => {
        const body = { title: v.title.trim(), goalId: v.goalId ?? null, dueOn: fromDate(v.dueOn) };
        if (!item) return goalsApi.createTask(compact(body));
        const changed = same(body, item);
        return Object.keys(changed).length ? goalsApi.updateTask({ id: item.id, ...changed }) : Promise.resolve();
      }}>
      <TextField name="title" label="Nə etməlisən?" message="Tapşırığı yaz" max={300} autoFocus />
      <DateField name="dueOn" label="Nə vaxta qədər? (istəyə görə)" />
      <Form.Item name="goalId" label="Hansı hədəf üçün? (istəyə görə)" extra="Hədəfsiz tapşırığı yalnız sən görürsən."><Select allowClear options={options} placeholder="Hədəfsiz" /></Form.Item>
    </Dialog>
  );
}
