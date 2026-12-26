import { Button, Tabs } from 'antd';
import { useState } from 'react';
import { useSearchParams } from 'react-router';
import { AffordDialog } from '../forms/AffordDialog';
import { Accounts } from '../tabs/Accounts';
import { Budgets } from '../tabs/Budgets';
import { Debts } from '../tabs/Debts';
import { RecurringTab } from '../tabs/Recurring';
import { Transactions } from '../tabs/Transactions';

const TABS = [
  { key: 'list', label: 'Əməliyyatlar', children: <Transactions /> },
  { key: 'debts', label: 'Borclar', children: <Debts /> },
  { key: 'recurring', label: 'Daimi', children: <RecurringTab /> },
  { key: 'budgets', label: 'Limitlər', children: <Budgets /> },
  { key: 'accounts', label: 'Hesablar', children: <Accounts /> },
];

export default function FinancePage() {
  const [params, setParams] = useSearchParams();
  const [asking, setAsking] = useState(false);
  const tab = TABS.some((t) => t.key === params.get('tab')) ? params.get('tab')! : 'list';
  return (
    <div className="page">
      <div className="page-head"><h1>Maliyyə</h1><Button onClick={() => setAsking(true)}>Ala bilərəm?</Button></div>
      <Tabs activeKey={tab} onChange={(key) => setParams({ tab: key }, { replace: true })} items={TABS} destroyOnHidden />
      {asking && <AffordDialog onClose={() => setAsking(false)} />}
    </div>
  );
}
