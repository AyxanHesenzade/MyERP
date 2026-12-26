import { format, type Total } from './format';

export function Money({ value, currency, sign, size }: { value: string; currency?: string | null; sign?: boolean; size?: 'big' }) {
  return <span className={`money${size === 'big' ? ' money-big' : ''}`}>{format(value, sign)}{currency && <span className="unit">{currency}</span>}</span>;
}

/** Bir neçə valyuta: hər biri ayrıca, toplanmadan. */
export function MoneyList({ items, sign }: { items: Total[]; sign?: boolean }) {
  return <span className="money-list">{items.map((t) => <Money key={t.currency} value={t.value} currency={t.currency} sign={sign} />)}</span>;
}
