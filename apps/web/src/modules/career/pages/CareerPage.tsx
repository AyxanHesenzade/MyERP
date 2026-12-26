import { Button, Tabs } from 'antd';
import { useState } from 'react';
import { useSearchParams } from 'react-router';
import { useAccess } from '../../../core/registry/access';
import { ApplicationDialog } from '../forms/dialogs';
import { Applications } from '../tabs/Applications';
import { Interviews } from '../tabs/Interviews';
import { Templates } from '../tabs/Templates';

const TABS = [
  { key: 'list', label: 'Müraciətlər', children: <Applications /> },
  { key: 'interviews', label: 'Müsahibələr', children: <Interviews /> },
  { key: 'templates', label: 'Şablonlar', children: <Templates /> },
];

export default function CareerPage() {
  const [params, setParams] = useSearchParams();
  const { canWrite } = useAccess('career');
  const [adding, setAdding] = useState(false);
  const tab = TABS.some((t) => t.key === params.get('tab')) ? params.get('tab')! : 'list';
  return (
    <div className="page">
      <div className="page-head"><h1>Karyera</h1>{canWrite && tab === 'list' && <Button type="primary" onClick={() => setAdding(true)}>Yeni müraciət</Button>}</div>
      <Tabs activeKey={tab} onChange={(key) => setParams({ tab: key }, { replace: true })} items={TABS} destroyOnHidden />
      {adding && <ApplicationDialog onClose={() => setAdding(false)} />}
    </div>
  );
}
