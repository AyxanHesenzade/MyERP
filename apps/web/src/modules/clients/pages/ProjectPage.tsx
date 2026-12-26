import { App, Button, Progress, Select } from 'antd';
import { useState, type ReactNode } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import { useAction } from '../../../core/api/hooks';
import { useAccess } from '../../../core/registry/access';
import { date, due, moment } from '../../../core/ui/dates';
import { percent } from '../../../core/ui/format';
import { Money } from '../../../core/ui/Money';
import { Loaded } from '../../../core/ui/State';
import { clientsApi, STATUSES, statusName, useProjects, type Project } from '../api';
import { PaymentDialog, ProjectDialog } from '../dialogs';

export default function ProjectPage() {
  const { id } = useParams();
  return (
    <div className="page">
      <p className="back"><Link to="/clients">Müştərilər</Link></p>
      <Loaded query={useProjects()} rows={8}>{(list) => {
        const p = list.find((x) => x.id === id);
        return p ? <Detail p={p} /> : <p className="empty">Layihə tapılmadı.</p>;
      }}</Loaded>
    </div>
  );
}

function Detail({ p }: { p: Project }) {
  const { canWrite } = useAccess('clients');
  const { modal } = App.useApp();
  const navigate = useNavigate();
  const update = useAction(clientsApi.update);
  const remove = useAction(clientsApi.remove);
  const [open, setOpen] = useState<'edit' | 'pay'>();
  const field = (label: string, value: ReactNode) => value && <div><dt>{label}</dt><dd>{value}</dd></div>;
  return (
    <>
      <div className="page-head">
        <div><h1>{p.name}</h1><p className="muted">{p.client.name}</p></div>
        {canWrite && (
          <div className="acts">
            {p.status !== 'cancelled' && <Button type="primary" onClick={() => setOpen('pay')}>Ödəniş gəldi</Button>}
            <Button onClick={() => setOpen('edit')}>Düzəlt</Button>
          </div>
        )}
      </div>
      <dl className="facts">
        <div><dt>Vəziyyət</dt><dd>{canWrite
          ? <Select className="pick" aria-label="Vəziyyət" value={p.status} options={STATUSES} disabled={update.busy} onChange={(status) => void update.run({ id: p.id, status })} />
          : statusName(p.status)}</dd></div>
        {field('Qiymət', p.price && <Money value={p.price} currency={p.currency} />)}
        {field('Ödənilib', p.paid && <Money value={p.paid} currency={p.currency} />)}
        {field('Qalıb', p.remaining && <Money value={p.remaining} currency={p.currency} />)}
        {field('Təhvil', p.dueOn && (p.status === 'active' ? `${date(p.dueOn)}, ${due(p.dueOn)}` : date(p.dueOn)))}
        {field('Telefon', p.client.phone && <a href={`tel:${p.client.phone.replace(/[^\d+]/g, '')}`}>{p.client.phone}</a>)}
        {field('Email', p.client.email && <a href={`mailto:${p.client.email}`}>{p.client.email}</a>)}
        {field('Link', p.link && <a href={p.link} target="_blank" rel="noreferrer">{p.link.replace(/^https?:\/\/(www\.)?/i, '')}</a>)}
      </dl>
      {p.price && p.paid && <div className="month"><Progress percent={percent(p.paid, p.price)} showInfo={false} aria-label="Ödənilən hissə" /></div>}
      {p.note && <p className="note">{p.note}</p>}
      {p.paid !== null && (
        <section className="block">
          <h2>Ödənişlər</h2>
          {p.payments.length ? (
            <>
              <ul>{p.payments.map((x) => (
                <li key={x.id} className="item"><span className="item-main">{moment(x.occurredAt)}<small className="muted">{x.account}</small></span><span className="plus"><Money value={x.amount} currency={x.currency} sign /></span></li>
              ))}</ul>
              <p className="muted small lead">Səhv ödənişi Maliyyə → Əməliyyatlar bölməsində ləğv et, buradan da düşəcək.</p>
            </>
          ) : <p className="empty">Hələ ödəniş yoxdur.</p>}
        </section>
      )}
      {canWrite && !p.payments.length && (
        <Button danger type="text" disabled={remove.busy} onClick={() => void modal.confirm({
          title: 'Layihə silinsin?', content: `${p.client.name}: ${p.name}`, okText: 'Sil', cancelText: 'Saxla', okButtonProps: { danger: true },
          onOk: () => remove.run(p.id, { done: () => void navigate('/clients') }),
        })}>Layihəni sil</Button>
      )}
      {open === 'edit' && <ProjectDialog item={p} onClose={() => setOpen(undefined)} />}
      {open === 'pay' && <PaymentDialog project={p} onClose={() => setOpen(undefined)} />}
    </>
  );
}
