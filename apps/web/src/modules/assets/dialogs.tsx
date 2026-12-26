import { Form } from 'antd';
import type { Dayjs } from 'dayjs';
import { useSession } from '../../core/auth/session';
import { useAccess } from '../../core/registry/access';
import { fromDate, toDate } from '../../core/ui/dates';
import { Dialog } from '../../core/ui/Dialog';
import { AmountField, compact, DateField, NoteField, orNull, PrivateField, TextField, visibility } from '../../core/ui/fields';
import { parseAmount } from '../../core/ui/format';
import { AccountField, defaultAccount, useAccounts } from '../finance/public';
import { assetsApi, type Item } from './api';

const NONE = 'none';
/** Pul hərəkəti yalnız Maliyyəyə yazmaq hüququ olanda təklif olunur. */
function usePayAccounts() {
  const { canWrite } = useAccess('finance');
  const { data = [] } = useAccounts();
  return canWrite ? data : [];
}

export function AddItemDialog({ onClose }: { onClose: () => void }) {
  const { baseCurrency } = useSession();
  const accounts = usePayAccounts();
  const buying = (id?: string) => !!id && id !== NONE;
  return (
    <Dialog<{ name: string; payFrom: string; purchasePrice?: string; currentValue?: string; purchasedOn?: Dayjs | null; category?: string; note?: string; private?: boolean }>
      title="Əşya əlavə et" ok="Əlavə et" onClose={onClose} initial={{ payFrom: NONE }}
      save={(v, key) => assetsApi.create({
        name: v.name.trim(), visibility: visibility(v.private),
        ...compact({
          category: orNull(v.category), purchasedOn: fromDate(v.purchasedOn), purchasePrice: parseAmount(v.purchasePrice),
          currentValue: parseAmount(v.currentValue, { zero: true }), note: orNull(v.note), payFrom: buying(v.payFrom) ? v.payFrom : null,
        }),
      }, key)}>
      <TextField name="name" label="Nədir?" message="Əşyanın adını yaz" max={200} autoFocus />
      {accounts.length > 0
        ? <AccountField name="payFrom" label="İndi alırsan, pul haradan çıxır?" extra={[{ label: 'Məndə var idi', value: NONE }]} />
        : <Form.Item name="payFrom" hidden><input /></Form.Item>}
      <Form.Item noStyle shouldUpdate>{({ getFieldValue }) => {
        const from = getFieldValue('payFrom');
        const currency = accounts.find((a) => a.id === from)?.currency ?? baseCurrency;
        return (
          <>
            <AmountField name="purchasePrice" label={buying(from) ? 'Qiyməti' : 'Neçəyə alınıb? (istəyə görə)'} currency={currency} optional={!buying(from)} />
            {!buying(from) && <AmountField name="currentValue" label="İndi neçəyə gedər? (istəyə görə)" currency={currency} optional zero />}
          </>
        );
      }}</Form.Item>
      <DateField name="purchasedOn" label="Alınan tarix (istəyə görə)" past />
      <TextField name="category" label="Növü (istəyə görə)" optional max={60} />
      <NoteField />
      <PrivateField />
    </Dialog>
  );
}

export function EditItemDialog({ item, onClose }: { item: Item; onClose: () => void }) {
  return (
    <Dialog<{ name: string; currentValue?: string; purchasedOn?: Dayjs | null; category?: string; note?: string }> title="Əşyanı düzəlt" ok="Yadda saxla" onClose={onClose}
      initial={{ name: item.name, currentValue: item.currentValue ?? undefined, purchasedOn: toDate(item.purchasedOn), category: item.category ?? undefined, note: item.note ?? undefined }}
      save={(v) => {
        const body = {
          name: v.name.trim(), currentValue: parseAmount(v.currentValue, { zero: true }), purchasedOn: fromDate(v.purchasedOn), category: orNull(v.category), note: orNull(v.note),
        };
        const changed = Object.fromEntries(Object.entries(body).filter(([k, x]) => x !== item[k as keyof typeof body]));
        return Object.keys(changed).length ? assetsApi.update({ id: item.id, ...changed }) : Promise.resolve();
      }}>
      <TextField name="name" label="Ad" message="Əşyanın adını yaz" max={200} />
      <AmountField name="currentValue" label="İndi neçəyə gedər?" currency={item.currency} optional zero autoFocus />
      <DateField name="purchasedOn" label="Alınan tarix" past />
      <TextField name="category" label="Növü" optional max={60} />
      <NoteField label="Qeyd" />
    </Dialog>
  );
}

export function SellDialog({ item, onClose }: { item: Item; onClose: () => void }) {
  const { canWrite } = useAccess('finance');
  const accounts = usePayAccounts().filter((a) => a.currency === item.currency);
  return (
    <Dialog<{ price: string; accountId: string; note?: string }> title={`${item.name}: sat`} ok="Satıldı" onClose={onClose} disabled={!accounts.length}
      initial={{ accountId: defaultAccount(accounts)?.id }}
      save={(v) => assetsApi.sell({ id: item.id, price: parseAmount(v.price)!, accountId: v.accountId, ...compact({ note: orNull(v.note) }) })}>
      {accounts.length ? (
        <>
          <AmountField name="price" label="Neçəyə satdın?" currency={item.currency} autoFocus />
          <AccountField label="Pul hara gəldi?" currency={item.currency} />
          <NoteField />
        </>
      ) : <p>{canWrite ? `Əvvəlcə Maliyyədə ${item.currency} hesabı yarat.` : 'Satış gəlir yazır, bunun üçün Maliyyəyə yazma hüququ lazımdır.'}</p>}
    </Dialog>
  );
}

export function DisposeDialog({ item, onClose }: { item: Item; onClose: () => void }) {
  return (
    <Dialog<{ note?: string }> title={`${item.name}: siyahıdan sil`} ok="Sil" onClose={onClose} save={(v) => assetsApi.dispose({ id: item.id, ...compact({ note: orNull(v.note) }) })}>
      <p className="muted lead">Atmısan, bağışlamısan və ya itirmisən. Hesablara toxunulmayacaq, əşya "Silinib" siyahısında qalacaq.</p>
      <NoteField label="Nə oldu? (istəyə görə)" />
    </Dialog>
  );
}
