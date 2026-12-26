import { Button } from 'antd';
import { useState } from 'react';
import { Link } from 'react-router';
import { useAccess } from '../../../core/registry/access';
import { useSession } from '../../../core/auth/session';
import { daysLeft, due } from '../../../core/ui/dates';
import { toCents, totals } from '../../../core/ui/format';
import { Money, MoneyList } from '../../../core/ui/Money';
import { Loaded } from '../../../core/ui/State';
import { STATUSES, useProjects, type Project } from '../api';
import { ProjectDialog } from '../dialogs';

export default function ClientsPage() {
  const { canWrite } = useAccess('clients');
  const { baseCurrency } = useSession();
  const [adding, setAdding] = useState(false);
  return (
    <div className="page">
      <div className="page-head"><h1>Müştərilər və layihələr</h1>{canWrite && <Button onClick={() => setAdding(true)}>Yeni layihə</Button>}</div>
      <Loaded query={useProjects()} rows={6}>{(list) => {
        const waiting = list.filter((p) => (p.status === 'active' || p.status === 'done') && p.remaining && toCents(p.remaining) > 0n);
        return (
          <>
            {waiting.length > 0 && (
              <dl className="sums"><div><dt>Müştərilərdən alacağın</dt><dd><MoneyList items={totals(waiting.map((p) => ({ currency: p.currency, value: p.remaining! })), baseCurrency).filter((t) => toCents(t.value) > 0n)} /></dd></div></dl>
            )}
            {(['active', 'talk', 'done', 'cancelled'] as const).map((s) => {
              const mine = list.filter((p) => p.status === s);
              return mine.length > 0 && (
                <section key={s} className="group">
                  <h3>{STATUSES.find((x) => x.value === s)!.label} <span className="count">{mine.length}</span></h3>
                  <ul>{mine.map((p) => <Row key={p.id} p={p} />)}</ul>
                </section>
              );
            })}
            {!list.length && <p className="empty">Müştəri tapanda layihəni bura yaz: qiyməti, müddəti və ödənişləri buradan izləyəcəksən.</p>}
          </>
        );
      }}</Loaded>
      {adding && <ProjectDialog onClose={() => setAdding(false)} />}
    </div>
  );
}

function Row({ p }: { p: Project }) {
  const late = p.status === 'active' && !!p.dueOn && daysLeft(p.dueOn) < 0;
  const left = p.remaining && toCents(p.remaining) > 0n && p.status !== 'cancelled';
  return (
    <li>
      <Link to={`/clients/${p.id}`} className="item link">
        <span className="item-main"><b>{p.name}</b><small className="muted">{p.client.name}{p.status === 'active' && p.dueOn && <>, <span className={late ? 'late' : ''}>{due(p.dueOn)}</span></>}</small></span>
        <span className="item-side">
          {p.price ? <Money value={p.price} currency={p.currency} /> : <small className="muted">qiymət yoxdur</small>}
          {p.price && p.remaining && p.status !== 'cancelled' && <small className="muted">{left ? <>qalıb: <Money value={p.remaining} currency={p.currency} /></> : 'tam ödənilib'}</small>}
        </span>
      </Link>
    </li>
  );
}
