import { Tabs } from 'antd';
import { useSearchParams } from 'react-router';
import { useSession } from '../../../core/auth/session';
import { Account } from '../tabs/Account';
import { Company } from '../tabs/Company';
import { History } from '../tabs/History';
import { Members } from '../tabs/Members';

export default function SettingsPage() {
  const { role } = useSession();
  const [params, setParams] = useSearchParams();
  const tabs = [
    { key: 'account', label: 'Hesabım', children: <Account /> },
    ...(role === 'admin' ? [
      { key: 'company', label: 'Şirkət', children: <Company /> },
      { key: 'members', label: 'İstifadəçilər', children: <Members /> },
      { key: 'history', label: 'Tarixçə', children: <History /> },
    ] : []),
  ];
  const tab = tabs.some((t) => t.key === params.get('tab')) ? params.get('tab')! : 'account';
  return (
    <div className="page">
      <div className="page-head"><h1>Ayarlar</h1></div>
      <Tabs activeKey={tab} onChange={(key) => setParams({ tab: key }, { replace: true })} items={tabs} destroyOnHidden />
    </div>
  );
}
