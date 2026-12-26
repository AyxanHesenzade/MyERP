import { Link } from 'react-router';
import { useSession } from '../../../core/auth/session';
import { useAccess } from '../../../core/registry/access';
import { due, monthName, today } from '../../../core/ui/dates';
import { percent, toCents, totals } from '../../../core/ui/format';
import { Money, MoneyList } from '../../../core/ui/Money';
import { Loaded } from '../../../core/ui/State';
import QuickAdd from '../forms/QuickAdd';
import { useAccounts, useDebts, useSummary, useTransactions } from '../hooks';
import type { Summary } from '../types';
import { TransactionList } from './TransactionList';

export function BalanceWidget() {
  const { baseCurrency } = useSession();
  const month = today().slice(0, 7);
  const accounts = useAccounts();
  const summary = useSummary(month);
  return (
    <section>
      <h2 className="label">Cəmi pulun</h2>
      <Loaded query={accounts} rows={2}>{(list) => {
        const [main, ...others] = totals(list.map((a) => ({ currency: a.currency, value: a.balance })), baseCurrency);
        const rest = others.filter((t) => toCents(t.value) !== 0n);
        return (
          <>
            <Money value={main!.value} currency={main!.currency} size="big" />
            {rest.length > 0 && <p className="other-money"><MoneyList items={rest} /></p>}
          </>
        );
      }}</Loaded>
      <Loaded query={summary} rows={1}>{(s) => <MonthLines month={month} summary={s} base={baseCurrency} />}</Loaded>
    </section>
  );
}
function MonthLines({ month, summary, base }: { month: string; summary: Summary; base: string }) {
  const list = summary.totals.length ? summary.totals : [{ currency: base, income: '0.00', expense: '0.00', net: '0.00' }];
  return list.map((t, i) => {
    const spent = percent(t.expense, t.income);
    return (
      <div key={t.currency} className="month">
        <div className="bar" role="img" aria-label={`Bu ay: gəlir ${t.income}, xərc ${t.expense} ${t.currency}`}><i style={{ width: `${spent}%` }} /></div>
        <p>
          {i === 0 && <span className="muted">{monthName(month)}: </span>}
          gəlir <Money value={t.income} currency={t.currency} />, xərc <Money value={t.expense} currency={t.currency} />
        </p>
      </div>
    );
  });
}

export function RecentWidget() {
  const query = useTransactions({ limit: 6 });
  return (
    <section>
      <div className="head"><h2>Son əməliyyatlar</h2><Link to="/finance">Hamısı</Link></div>
      <Loaded query={query}>{(d) => <TransactionList items={d.pages[0]!.items} empty="Hələ heç nə yazmamısan." />}</Loaded>
    </section>
  );
}

export function QuickAddWidget() {
  const { canWrite } = useAccess('finance');
  return canWrite ? <section className="panel"><QuickAdd autoFocus={window.innerWidth > 900} /></section> : null;
}

export function DebtsWidget() {
  const query = useDebts();
  return (
    <section>
      <div className="head"><h2>Yaxın borclar</h2><Link to="/finance?tab=debts">Hamısı</Link></div>
      <Loaded query={query}>{(debts) => {
        const near = debts.filter((d) => d.dueOn).slice(0, 3);
        return near.length ? (
          <ul className="due">
            {near.map((d) => (
              <li key={d.id}>
                <span><b>{d.contact}</b><small className={d.status === 'overdue' ? 'late' : 'muted'}>{d.direction === 'payable' ? 'verəcəksən' : 'alacaqsan'}, {due(d.dueOn!)}</small></span>
                <Money value={d.remaining} currency={d.currency} />
              </li>
            ))}
          </ul>
        ) : <p className="empty">Vaxtı yaxınlaşan borc yoxdur.</p>;
      }}</Loaded>
    </section>
  );
}

export function AccountsBar() {
  const { data = [] } = useAccounts();
  return (
    <div className="top-accounts">
      {data.map((a) => <span key={a.id} className="top-account"><span className="muted">{a.name}</span> <Money value={a.balance} currency={a.currency} /></span>)}
    </div>
  );
}
