import { App, DatePicker, Form, Select } from 'antd';
import type { Dayjs } from 'dayjs';
import { Dialog } from '../../../core/ui/Dialog';
import { AmountField, Choice, compact, CurrencyField, DateField, NoteField, PrivateField, TextField, visibility } from '../../../core/ui/fields';
import { format, parseAmount } from '../../../core/ui/format';
import { fromDate, fromPicker, today, toPicker } from '../../../core/ui/dates';
import { useSession } from '../../../core/auth/session';
import { financeApi } from '../api';
import { accountOptions, defaultAccount, useAccounts, useCategories } from '../hooks';
import type { Account, AccountType, Debt, Transaction } from '../types';
import { AccountField } from './AccountField';

export function TransferDialog({ accounts, onClose }: { accounts: Account[]; onClose: () => void }) {
  const main = defaultAccount(accounts);
  const other = accounts.find((a) => a.id !== main?.id);
  const currency = (id?: string) => accounts.find((a) => a.id === id)?.currency;
  const options = accountOptions(accounts);
  return (
    <Dialog<{ fromAccountId: string; toAccountId: string; amount: string; toAmount?: string }> title="Köçürmə" ok="Köçür" onClose={onClose}
      initial={{ fromAccountId: other?.id, toAccountId: main?.id }}
      save={(v, key) => financeApi.transfer({
        fromAccountId: v.fromAccountId, toAccountId: v.toAccountId, amount: parseAmount(v.amount)!,
        ...(currency(v.fromAccountId) !== currency(v.toAccountId) && { toAmount: parseAmount(v.toAmount)! }),
      }, key)}>
      <Form.Item name="fromAccountId" label="Haradan"><Choice options={options} /></Form.Item>
      <Form.Item name="toAccountId" label="Haraya" dependencies={['fromAccountId']} rules={[({ getFieldValue }) => ({
        validator: (_, v) => (v === getFieldValue('fromAccountId') ? Promise.reject(new Error('Başqa hesab seç')) : Promise.resolve()),
      })]}><Choice options={options} /></Form.Item>
      <Form.Item noStyle shouldUpdate>{({ getFieldValue }) => {
        const from = currency(getFieldValue('fromAccountId'));
        const to = currency(getFieldValue('toAccountId'));
        return (
          <>
            <AmountField label={from === to ? 'Məbləğ' : 'Çıxan məbləğ'} currency={from} autoFocus />
            {from !== to && <AmountField name="toAmount" label="Gələn məbləğ" currency={to} />}
          </>
        );
      }}</Form.Item>
    </Dialog>
  );
}

export function BalanceDialog({ account, onClose }: { account: Account; onClose: () => void }) {
  return (
    <Dialog<{ actual: string }> title={`${account.name}: qalığı düzəlt`} ok="Düzəlt" onClose={onClose}
      save={(v) => financeApi.setBalance({ id: account.id, actual: parseAmount(v.actual, { signed: true, zero: true })! })}>
      <p className="muted lead">Sistemdə {format(account.balance)} {account.currency} görünür. Əslində nə qədər var? Fərqi sistem özü yazacaq.</p>
      <AmountField name="actual" label="Faktiki qalıq" currency={account.currency} signed zero autoFocus />
    </Dialog>
  );
}

const TYPES: { label: string; value: AccountType }[] = [
  { label: 'Nağd', value: 'cash' }, { label: 'Kart', value: 'card' }, { label: 'Bank', value: 'bank' }, { label: 'Yığım', value: 'savings' },
];
export const accountType = (type: AccountType) => TYPES.find((t) => t.value === type)?.label;

export function AccountDialog({ onClose }: { onClose: () => void }) {
  const { baseCurrency } = useSession();
  return (
    <Dialog<{ name: string; type: AccountType; currency: string; private?: boolean }> title="Yeni hesab" ok="Yarat" onClose={onClose}
      initial={{ type: 'card', currency: baseCurrency }}
      save={(v) => financeApi.createAccount({ name: v.name.trim(), type: v.type, currency: v.currency, visibility: visibility(v.private) })}>
      <TextField name="name" label="Ad" message="Hesabın adını yaz" max={60} autoFocus />
      <Form.Item name="type" label="Növ"><Choice options={TYPES} /></Form.Item>
      <CurrencyField base={baseCurrency} />
      <PrivateField />
    </Dialog>
  );
}
export function RenameAccountDialog({ account, onClose }: { account: Account; onClose: () => void }) {
  return (
    <Dialog<{ name: string }> title="Hesabın adı" ok="Yadda saxla" onClose={onClose} initial={{ name: account.name }}
      save={(v) => financeApi.updateAccount({ id: account.id, name: v.name.trim() })}>
      <TextField name="name" label="Ad" message="Hesabın adını yaz" max={60} autoFocus />
    </Dialog>
  );
}

const EXISTING = 'existing';
const CREDIT = 'credit';
export function DebtDialog({ direction, onClose }: { direction: Debt['direction']; onClose: () => void }) {
  const { baseCurrency } = useSession();
  const { data: accounts = [] } = useAccounts();
  const mine = direction === 'payable';
  return (
    <Dialog<{ contact: string; amount: string; accountId: string; currency: string; dueOn?: Dayjs; note?: string; private?: boolean }>
      title={mine ? 'Borc aldım' : 'Borc verdim'} ok="Yaz" onClose={onClose}
      initial={{ accountId: defaultAccount(accounts)?.id ?? EXISTING, currency: baseCurrency }}
      save={(v) => {
        const cash = v.accountId !== EXISTING && v.accountId !== CREDIT;
        return financeApi.createDebt({
          direction, contact: v.contact.trim(), amount: parseAmount(v.amount)!, visibility: visibility(v.private),
          origin: cash ? 'cash' : (v.accountId as 'existing' | 'credit'),
          ...(cash ? { accountId: v.accountId } : { currency: v.currency }),
          ...compact({ dueOn: fromDate(v.dueOn), note: v.note?.trim() || null }),
        });
      }}>
      <TextField name="contact" label={mine ? 'Kimdən?' : 'Kimə?'} message="Adını yaz" autoFocus />
      <Form.Item noStyle shouldUpdate>{({ getFieldValue }) => (
        <AmountField currency={accounts.find((a) => a.id === getFieldValue('accountId'))?.currency ?? getFieldValue('currency')} />
      )}</Form.Item>
      <AccountField label={mine ? 'Pul hara gəldi?' : 'Pul haradan çıxdı?'}
        extra={[...(mine ? [{ label: 'Nisyə aldım', value: CREDIT }] : []), { label: 'Köhnə borcdur', value: EXISTING }]} />
      <Form.Item noStyle shouldUpdate>{({ getFieldValue }) => {
        const from = getFieldValue('accountId');
        return (
          <>
            {(from === EXISTING || from === CREDIT) && <CurrencyField base={baseCurrency} />}
            <DateField name="dueOn" label="Nə vaxta qədər? (bilinmirsə, boş saxla)" />
            <NoteField label={from === CREDIT ? 'Nə aldın?' : undefined} />
          </>
        );
      }}</Form.Item>
      <PrivateField />
    </Dialog>
  );
}

export function PayDialog({ debt, onClose }: { debt: Debt; onClose: () => void }) {
  const { data = [] } = useAccounts();
  const accounts = data.filter((a) => a.currency === debt.currency);
  const mine = debt.direction === 'payable';
  return (
    <Dialog<{ amount: string; accountId: string }> title={mine ? `${debt.contact}: borcu ödə` : `${debt.contact} pul qaytardı`} ok={mine ? 'Ödə' : 'Yaz'}
      onClose={onClose} disabled={!accounts.length} initial={{ amount: debt.remaining, accountId: defaultAccount(accounts)?.id }}
      save={(v, key) => financeApi.payDebt({ id: debt.id, amount: parseAmount(v.amount)!, accountId: v.accountId }, key)}>
      {accounts.length ? (
        <>
          <AmountField max={debt.remaining} currency={debt.currency} label={`Məbləğ (qalan ${format(debt.remaining)} ${debt.currency})`} autoFocus />
          <AccountField label={mine ? 'Haradan?' : 'Hara?'} currency={debt.currency} />
        </>
      ) : <p>Əvvəlcə {debt.currency} hesabı yarat.</p>}
    </Dialog>
  );
}

export function EditTransactionDialog({ item, onClose }: { item: Transaction; onClose: () => void }) {
  const before = toPicker(item.occurredAt);
  const simple = item.kind === 'expense' || item.kind === 'income';
  return (
    <Dialog<{ description?: string; occurredAt: Dayjs }> title="Əməliyyatı düzəlt" ok="Yadda saxla" onClose={onClose}
      initial={{ description: item.description ?? undefined, occurredAt: before }}
      save={(v) => financeApi.updateTransaction({
        id: item.id,
        ...(v.description?.trim() && v.description.trim() !== item.description && { description: v.description.trim() }),
        ...(!v.occurredAt.isSame(before, 'minute') && { occurredAt: fromPicker(v.occurredAt) }),
      })}>
      <TextField name="description" label="İzah" message="İzahı yaz" max={500} autoFocus optional={!simple} />
      <Form.Item name="occurredAt" label="Tarix və saat" rules={[{ required: true, message: 'Tarixi seç' }]}>
        <DatePicker className="wide" showTime={{ format: 'HH:mm' }} format="DD.MM.YYYY HH:mm" disabledDate={(d) => d.format('YYYY-MM-DD') > today()} />
      </Form.Item>
      <p className="muted small">Məbləğ səhvdirsə, əməliyyatı ləğv edib yenisini yaz.</p>
    </Dialog>
  );
}

export function CategoryDialog({ item, onClose }: { item: Transaction; onClose: () => void }) {
  const { data = [], isPending } = useCategories();
  const { message } = App.useApp();
  return (
    <Dialog<{ categoryId?: string | null }> title="Kateqoriya" ok="Yadda saxla" onClose={onClose} initial={{ categoryId: item.entries[0]?.categoryId }}
      onDone={() => message.success('Yadda saxlandı')}
      save={(v) => financeApi.updateTransaction({ id: item.id, categoryId: v.categoryId ?? null })}>
      <Form.Item name="categoryId" label={item.description ?? 'Kateqoriya'}>
        <Select autoFocus allowClear loading={isPending} placeholder="Kateqoriyasız" showSearch={{ optionFilterProp: 'label' }}
          options={data.filter((c) => c.kind === item.kind).map((c) => ({ label: c.name, value: c.id }))} />
      </Form.Item>
    </Dialog>
  );
}
