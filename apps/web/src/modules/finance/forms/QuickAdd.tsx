import { App, Button, Input, Segmented, type InputRef } from 'antd';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { useAction } from '../../../core/api/hooks';
import { Choice } from '../../../core/ui/fields';
import { format, parseAmount } from '../../../core/ui/format';
import { Loaded } from '../../../core/ui/State';
import { financeApi } from '../api';
import { accountOptions, defaultAccount, useAccounts } from '../hooks';
import type { Account, FlowKind } from '../types';

export default function QuickAdd({ onDone, autoFocus = true }: { onDone?: () => void; autoFocus?: boolean }) {
  const accounts = useAccounts();
  return (
    <Loaded query={accounts} rows={5}>{(list) => (list.length
      ? <QuickForm accounts={list} onDone={onDone} autoFocus={autoFocus} />
      : <p className="empty">Əvvəlcə Maliyyə bölməsində hesab yarat.</p>)}</Loaded>
  );
}

/** Məbləğ, nəyə, bitdi. Tarix və saat özü yazılır. */
function QuickForm({ accounts, onDone, autoFocus }: { accounts: Account[]; onDone?: () => void; autoFocus: boolean }) {
  const { notification } = App.useApp();
  const [kind, setKind] = useState<FlowKind>('expense');
  const [amount, setAmount] = useState('');
  const [description, setDescription] = useState('');
  const [picked, setPicked] = useState<string>();
  const [tried, setTried] = useState(false);
  const [error, setError] = useState('');
  const first = useRef<InputRef>(null);
  const add = useAction(financeApi.add);
  const undo = useAction(financeApi.voidTransaction);

  const account = accounts.find((a) => a.id === picked) ?? defaultAccount(accounts)!;
  const value = parseAmount(amount);
  const text = description.trim();

  useEffect(() => {
    if (!autoFocus) return;
    const t = setTimeout(() => first.current?.focus(), 80);
    return () => clearTimeout(t);
  }, [autoFocus]);

  const submit = (e: FormEvent) => {
    e.preventDefault();
    setTried(true);
    setError('');
    if (!value || !text) return;
    void add.run({ kind, amount: value, description: text, accountId: account.id }, {
      fail: (x) => setError(x.fields[0]?.message ?? x.message),
      done: ({ id }) => {
        const key = `added-${id}`;
        notification.success({
          key, title: 'Yazıldı', description: `${kind === 'expense' ? '−' : '+'}${format(value)} ${account.currency}, ${text}`,
          actions: <Button size="small" onClick={() => { notification.destroy(key); void undo.run(id); }}>Ləğv et</Button>,
        });
        setAmount(''); setDescription(''); setTried(false);
        if (onDone) onDone(); else first.current?.focus();
      },
    });
  };

  return (
    <form className="quick" onSubmit={submit} noValidate>
      <Segmented<FlowKind> block value={kind} onChange={setKind} options={[{ label: 'Xərc', value: 'expense' }, { label: 'Gəlir', value: 'income' }]} />
      <label className="field">
        <span>Məbləğ</span>
        <Input ref={first} size="large" inputMode="decimal" autoComplete="off" suffix={account.currency} value={amount} className="amount-input"
          status={tried && !value ? 'error' : undefined} onChange={(e) => setAmount(e.target.value)} />
        {tried && !value && <em>Rəqəm yaz, məsələn 6 və ya 6.50</em>}
      </label>
      <label className="field">
        <span>{kind === 'expense' ? 'Nəyə verdin?' : 'Haradan gəldi?'}</span>
        <Input size="large" autoComplete="off" value={description} maxLength={500}
          status={tried && !text ? 'error' : undefined} onChange={(e) => setDescription(e.target.value)} />
        {tried && !text && <em>Bir söz bəs edir, məsələn {kind === 'expense' ? 'taksi' : 'maaş'}</em>}
      </label>
      <Choice value={account.id} onChange={setPicked} options={accountOptions(accounts)} label="Hesab" />
      {error && <p className="late" role="alert">{error}</p>}
      <Button type="primary" size="large" htmlType="submit" block loading={add.busy}>{kind === 'expense' ? 'Xərci yaz' : 'Gəliri yaz'}</Button>
    </form>
  );
}
