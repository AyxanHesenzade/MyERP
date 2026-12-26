import { AutoComplete, Form, Input, Select } from 'antd';
import type { Dayjs } from 'dayjs';
import { useSession } from '../../core/auth/session';
import { useAccess } from '../../core/registry/access';
import { fromDate, toDate } from '../../core/ui/dates';
import { Dialog } from '../../core/ui/Dialog';
import { AmountField, compact, CurrencyField, DateField, NoteField, orNull, PrivateField, TextField, visibility } from '../../core/ui/fields';
import { format, parseAmount, toCents } from '../../core/ui/format';
import { AccountField, defaultAccount, useAccounts } from '../finance/public';
import { clientsApi, STATUSES, useProjects, type Project, type Status } from './api';

interface Values {
  clientName: string; phone?: string; email?: string; name: string; price?: string; currency: string; dueOn?: Dayjs | null; status: Status;
  link?: string; note?: string; private?: boolean;
}
export function ProjectDialog({ item, onClose }: { item?: Project; onClose: () => void }) {
  const { baseCurrency } = useSession();
  const { data: projects = [] } = useProjects();
  const clients = [...new Map(projects.map((p) => [p.client.id, p.client])).values()];
  return (
    <Dialog<Values> title={item ? 'Layihəni düzəlt' : 'Yeni layihə'} ok={item ? 'Yadda saxla' : 'Əlavə et'} onClose={onClose} width={480}
      initial={item ? {
        clientName: item.client.name, phone: item.client.phone ?? undefined, email: item.client.email ?? undefined, name: item.name,
        price: item.price ?? undefined, currency: item.currency, dueOn: toDate(item.dueOn), status: item.status, link: item.link ?? undefined, note: item.note ?? undefined,
      } : { currency: baseCurrency, status: 'active' }}
      save={(v): Promise<unknown> => {
        const name = v.clientName.trim();
        const old = clients.find((c) => c.name.toLocaleLowerCase('az') === name.toLocaleLowerCase('az'));
        const contact = { phone: orNull(v.phone), email: orNull(v.email) };
        const body = {
          name: v.name.trim(), price: parseAmount(v.price), currency: v.currency, dueOn: fromDate(v.dueOn), status: v.status, link: orNull(v.link), note: orNull(v.note),
        };
        if (item) return clientsApi.update({ id: item.id, client: { name, ...contact }, ...body });
        // Köhnə müştərinin nömrəsi boş sahə ilə silinməsin.
        return clientsApi.create({ client: { name, ...(old ? compact(contact) : contact) }, visibility: visibility(v.private), ...compact(body) } as Parameters<typeof clientsApi.create>[0]);
      }}>
      <Form.Item name="clientName" label="Müştəri" rules={[{ required: true, whitespace: true, message: 'Müştərinin adını yaz' }]}>
        <AutoComplete maxLength={200} autoFocus={!item} options={clients.map((c) => ({ value: c.name, key: c.id }))} showSearch={{ filterOption: (q, o) => !!o?.value.toLocaleLowerCase('az').includes(q.toLocaleLowerCase('az')) }} />
      </Form.Item>
      <div className="pair">
        <TextField name="phone" label="Telefon (istəyə görə)" max={40} optional />
        <Form.Item name="email" label="Email (istəyə görə)" rules={[{ type: 'email', message: 'Email səhvdir' }]}><Input autoComplete="off" maxLength={200} /></Form.Item>
      </div>
      <TextField name="name" label="Nə iş görürsən?" message="Layihənin adını yaz" max={200} />
      <div className="pair">
        <AmountField name="price" label="Qiymət (danışılıbsa)" optional />
        <CurrencyField base={baseCurrency} />
      </div>
      <Form.Item name="status" label="Vəziyyət"><Select options={STATUSES} /></Form.Item>
      <DateField name="dueOn" label="Nə vaxt təhvil verməlisən? (istəyə görə)" />
      <TextField name="link" label="Link (istəyə görə): sayt, GitHub" max={1000} optional />
      <NoteField />
      {!item && <PrivateField />}
    </Dialog>
  );
}

export function PaymentDialog({ project: p, onClose }: { project: Project; onClose: () => void }) {
  const { canWrite } = useAccess('finance');
  const { data = [] } = useAccounts();
  const accounts = canWrite ? data.filter((a) => a.currency === p.currency) : [];
  const left = p.remaining && toCents(p.remaining) > 0n ? p.remaining : null;
  return (
    <Dialog<{ amount: string; accountId: string }> title={`${p.client.name}: ödəniş gəldi`} ok="Yaz" onClose={onClose} disabled={!accounts.length}
      initial={{ amount: left ?? undefined, accountId: defaultAccount(accounts)?.id }}
      save={(v, key) => clientsApi.pay({ id: p.id, amount: parseAmount(v.amount)!, accountId: v.accountId }, key)}>
      {accounts.length ? (
        <>
          <AmountField currency={p.currency} label={left ? `Məbləğ (qalan ${format(left)} ${p.currency})` : 'Məbləğ'} autoFocus />
          <AccountField label="Pul hara gəldi?" currency={p.currency} />
        </>
      ) : <p>{canWrite ? `Əvvəlcə Maliyyədə ${p.currency} hesabı yarat.` : 'Ödəniş gəlir yazır, bunun üçün Maliyyəyə yazma hüququ lazımdır.'}</p>}
    </Dialog>
  );
}
