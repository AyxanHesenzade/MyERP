import { App, Checkbox, Form, InputNumber, Select, Space } from 'antd';
import type { Dayjs } from 'dayjs';
import { date, fromDate, toDate, today } from '../../../core/ui/dates';
import { Dialog } from '../../../core/ui/Dialog';
import { AmountField, Choice, DateField, TextField } from '../../../core/ui/fields';
import { parseAmount } from '../../../core/ui/format';
import { financeApi } from '../api';
import { defaultAccount, useAccounts } from '../hooks';
import type { FlowKind, Frequency, Recurring, RecurringInput } from '../types';
import { AccountField } from './AccountField';

interface Values {
  kind: FlowKind; name: string; amount: string; accountId: string; interval: number; frequency: Frequency; nextRunOn: Dayjs; endOn?: Dayjs | null; auto?: boolean;
}

export function RecurringDialog({ item, onClose }: { item?: Recurring; onClose: () => void }) {
  const { data: accounts = [] } = useAccounts();
  const currencyOf = (id?: string) => accounts.find((a) => a.id === id)?.currency ?? item?.currency;
  const save = (v: Values): Promise<unknown> => {
    const body: RecurringInput = {
      kind: v.kind, name: v.name.trim(), amount: parseAmount(v.amount)!, accountId: v.accountId, interval: v.interval, frequency: v.frequency,
      nextRunOn: fromDate(v.nextRunOn)!, endOn: fromDate(v.endOn), mode: v.auto ? 'auto' : 'confirm',
    };
    if (!item) {
      const { endOn, ...rest } = body;
      return financeApi.createRecurring(endOn ? body : rest);
    }
    const changed = Object.fromEntries(Object.entries(body).filter(([k, x]) => x !== item[k as keyof RecurringInput]));
    return Object.keys(changed).length ? financeApi.updateRecurring({ id: item.id, ...changed }) : Promise.resolve();
  };
  return (
    <Dialog<Values> title={item ? 'Daimi ödənişi düzəlt' : 'Daimi ödəniş'} ok={item ? 'Yadda saxla' : 'Əlavə et'} onClose={onClose} save={save}
      initial={item ? { ...item, nextRunOn: toDate(item.nextRunOn), endOn: toDate(item.endOn), auto: item.mode === 'auto' }
        : { kind: 'expense', accountId: defaultAccount(accounts)?.id, interval: 1, frequency: 'monthly', nextRunOn: toDate(today()) }}>
      <Form.Item name="kind"><Choice<FlowKind> label="Növ" options={[{ label: 'Xərc', value: 'expense' }, { label: 'Gəlir', value: 'income' }]} /></Form.Item>
      <TextField name="name" label="Ad" message="Adını yaz, məsələn internet" autoFocus={!item} />
      <Form.Item noStyle shouldUpdate>{({ getFieldValue }) => <AmountField currency={currencyOf(getFieldValue('accountId'))} />}</Form.Item>
      <AccountField />
      <Form.Item label="Nə qədər vaxtdan bir?" htmlFor="interval">
        <Space.Compact block>
          <Form.Item name="interval" noStyle rules={[{ required: true, message: 'Rəqəm yaz' }]}><InputNumber min={1} max={99} precision={0} className="interval" /></Form.Item>
          <Form.Item name="frequency" noStyle>
            <Select aria-label="Vaxt" options={[{ label: 'həftədən bir', value: 'weekly' }, { label: 'aydan bir', value: 'monthly' }, { label: 'ildən bir', value: 'yearly' }]} />
          </Form.Item>
        </Space.Compact>
      </Form.Item>
      <DateField name="nextRunOn" label="Növbəti tarix" required />
      <DateField name="endOn" label="Son tarix (yoxdursa, boş saxla)" />
      <Form.Item name="auto" valuePropName="checked"><Checkbox>Vaxtı çatanda məndən soruşma, özün yaz</Checkbox></Form.Item>
    </Dialog>
  );
}

export function ConfirmRecurringDialog({ item, onClose }: { item: Recurring; onClose: () => void }) {
  const { message } = App.useApp();
  const income = item.kind === 'income';
  return (
    <Dialog<{ amount: string; accountId: string }, { nextRunOn: string }> title={item.name} ok={income ? 'Gəliri yaz' : 'Xərci yaz'} onClose={onClose}
      initial={{ amount: item.amount, accountId: item.accountId }}
      onDone={(r) => message.success(`Yazıldı. Növbəti: ${date(r.nextRunOn)}`)}
      save={(v, key) => financeApi.confirmRecurring({ id: item.id, amount: parseAmount(v.amount)!, accountId: v.accountId }, key)}>
      <AmountField label="Bu dəfə nə qədər oldu?" currency={item.currency} autoFocus />
      <AccountField label={income ? 'Hara gəldi?' : 'Haradan ödədin?'} currency={item.currency} />
    </Dialog>
  );
}
