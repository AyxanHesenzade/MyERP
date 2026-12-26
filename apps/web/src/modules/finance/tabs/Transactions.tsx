import { Button, DatePicker, Input } from 'antd';
import dayjs from 'dayjs';
import { useState } from 'react';
import { useSession } from '../../../core/auth/session';
import { monthRange, today } from '../../../core/ui/dates';
import { Choice } from '../../../core/ui/fields';
import { MoneyList } from '../../../core/ui/Money';
import { Loaded } from '../../../core/ui/State';
import { useDebounced } from '../../../core/ui/useDebounced';
import { accountOptions, useAccounts, useSummary, useTransactions } from '../hooks';
import { TransactionList } from '../widgets/TransactionList';

export function Transactions() {
  const { baseCurrency } = useSession();
  const [month, setMonth] = useState(() => today().slice(0, 7));
  const [account, setAccount] = useState('all');
  const [search, setSearch] = useState('');
  const q = useDebounced(search.trim());
  const { data: accounts = [] } = useAccounts();
  const summary = useSummary(month);
  const list = useTransactions({ ...monthRange(month), accountId: account === 'all' ? undefined : account, q: q || undefined });
  return (
    <>
      <div className="tools">
        <DatePicker picker="month" value={dayjs(`${month}-01`)} allowClear={false} format="MMMM YYYY" onChange={(v) => v && setMonth(v.format('YYYY-MM'))}
          disabledDate={(d) => d.format('YYYY-MM') > today().slice(0, 7)} aria-label="Ay" />
        <Choice block={false} label="Hesab" value={account} onChange={setAccount} options={[{ label: 'Hamısı', value: 'all' }, ...accountOptions(accounts)]} />
        <Input allowClear placeholder="Axtar" value={search} onChange={(e) => setSearch(e.target.value)} className="search" aria-label="Axtar" />
      </div>
      <Loaded query={summary} rows={1}>{({ totals }) => {
        const rows = totals.length ? totals : [{ currency: baseCurrency, income: '0.00', expense: '0.00', net: '0.00' }];
        const of = (key: 'income' | 'expense' | 'net') => rows.map((t) => ({ currency: t.currency, value: t[key] }));
        return (
          <dl className="sums">
            <div><dt>Ayın gəliri</dt><dd><MoneyList items={of('income')} /></dd></div>
            <div><dt>Ayın xərci</dt><dd><MoneyList items={of('expense')} /></dd></div>
            <div><dt>Fərq</dt><dd><MoneyList items={of('net')} sign /></dd></div>
          </dl>
        );
      }}</Loaded>
      <Loaded query={list} rows={6}>{(d) => (
        <>
          <TransactionList items={d.pages.flatMap((p) => p.items)} empty={q || account !== 'all' ? 'Bu filtrə uyğun əməliyyat yoxdur.' : 'Bu ayda əməliyyat yoxdur.'} />
          {list.hasNextPage && <Button className="more" loading={list.isFetchingNextPage} onClick={() => void list.fetchNextPage()}>Daha çox göstər</Button>}
        </>
      )}</Loaded>
    </>
  );
}
