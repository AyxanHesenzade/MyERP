import { Button, Input, Modal } from 'antd';
import { useState, type FormEvent } from 'react';
import { toApiError } from '../../../core/api/client';
import { useSession } from '../../../core/auth/session';
import { date } from '../../../core/ui/dates';
import { format, parseAmount, toCents, unsigned } from '../../../core/ui/format';
import { Money } from '../../../core/ui/Money';
import { financeApi } from '../api';
import type { Affordance } from '../types';

export function AffordDialog({ onClose }: { onClose: () => void }) {
  const { baseCurrency } = useSession();
  const [raw, setRaw] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [answer, setAnswer] = useState<Affordance>();

  const ask = async (e: FormEvent) => {
    e.preventDefault();
    const amount = parseAmount(raw);
    setError(amount ? '' : 'Rəqəm yaz, məsələn 200');
    if (!amount || busy) return;
    setBusy(true);
    try { setAnswer(await financeApi.canAfford(amount)); } catch (x) { setAnswer(undefined); setError(toApiError(x).message); }
    setBusy(false);
  };

  return (
    <Modal open title="Ala bilərəm?" footer={null} onCancel={onClose} width={420}>
      <form onSubmit={ask} className="quick" noValidate>
        <label className="field">
          <span>Nə qədərdir?</span>
          <Input autoFocus size="large" inputMode="decimal" autoComplete="off" suffix={baseCurrency} value={raw} className="amount-input"
            status={error ? 'error' : undefined} onChange={(e) => { setRaw(e.target.value); setAnswer(undefined); }} />
          {error && <em role="alert">{error}</em>}
        </label>
        <Button type="primary" size="large" htmlType="submit" block loading={busy}>Yoxla</Button>
      </form>
      {answer && <Answer a={answer} currency={baseCurrency} />}
    </Modal>
  );
}

function Answer({ a, currency }: { a: Affordance; currency: string }) {
  const line = (label: string, value: string) => <div><dt>{label}</dt><dd><Money value={value} currency={currency} /></dd></div>;
  const less = (v: string) => (toCents(v) === 0n ? v : `-${unsigned(v)}`);
  return (
    <div className="answer" aria-live="polite">
      <p className={a.canAfford ? 'answer-yes' : 'answer-no'}>
        {a.canAfford ? `Hə. Alandan sonra ${format(a.after)} ${currency} sərbəst pulun qalır.` : `Yox, ${format(unsigned(a.after))} ${currency} çatmır.`}
      </p>
      <dl className="lines">
        {line('İndi olan pul', a.balance)}
        {line('Ayın sonuna qədər daimi ödənişlər', less(a.reservedRecurring))}
        {line('Ayın sonuna qədər borclar', less(a.reservedDebts))}
        {line('Sərbəst pul', a.available)}
      </dl>
      {a.items.length > 0 && (
        <ul className="due">
          {a.items.map((i, n) => (
            <li key={n}><span><b>{i.name}</b><small className="muted">{i.type === 'debt' ? 'borc' : 'daimi ödəniş'}, {date(i.dueOn)}</small></span><Money value={i.amount} currency={currency} /></li>
          ))}
        </ul>
      )}
      {toCents(a.expectedIncome) > 0n && <p className="muted small">Gözlənilən {format(a.expectedIncome)} {currency} gəlir hesaba qatılmayıb.</p>}
    </div>
  );
}
