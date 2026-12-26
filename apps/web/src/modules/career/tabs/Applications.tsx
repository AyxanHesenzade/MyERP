import { Input } from 'antd';
import { useState } from 'react';
import { Link } from 'react-router';
import { date, daysLeft, due, moment } from '../../../core/ui/dates';
import { Choice } from '../../../core/ui/fields';
import { Money } from '../../../core/ui/Money';
import { Loaded } from '../../../core/ui/State';
import { useApplications, useStages } from '../api';
import type { Application, ApplicationState } from '../types';

/** Sətirdə yalnız növbəti addım: müsahibə varsa o, yoxdursa xatırlatma, yoxdursa göndərilən tarix. */
function next(a: Application) {
  if (a.nextInterviewAt) return { text: `müsahibə: ${moment(a.nextInterviewAt).toLocaleLowerCase('az')}`, late: false };
  if (a.nextActionOn) return { text: `yoxla: ${due(a.nextActionOn)}`, late: daysLeft(a.nextActionOn) <= 0 };
  return a.appliedOn ? { text: `göndərilib: ${date(a.appliedOn)}`, late: false } : null;
}

export function Applications() {
  const [state, setState] = useState<ApplicationState>('active');
  const [search, setSearch] = useState('');
  const query = useApplications(state);
  const { data: order = [] } = useStages();
  const place = (a: Application) => order.findIndex((s) => s.id === a.stage.id);
  const q = search.trim().toLocaleLowerCase('az');
  return (
    <>
      <div className="tools">
        <Choice<ApplicationState> block={false} label="Vəziyyət" value={state} onChange={setState}
          options={[{ label: 'Davam edən', value: 'active' }, { label: 'Bitmiş', value: 'closed' }, { label: 'Hamısı', value: 'all' }]} />
        <Input allowClear placeholder="Axtar" aria-label="Axtar" className="search" value={search} onChange={(e) => setSearch(e.target.value)} />
      </div>
      <Loaded query={query} rows={6}>{(data) => {
        const list = data.filter((a) => `${a.title} ${a.employerName}`.toLocaleLowerCase('az').includes(q));
        if (!list.length) return <p className="empty">{q ? 'Belə müraciət yoxdur.' : state === 'closed' ? 'Bitmiş müraciət yoxdur.' : 'Davam edən müraciət yoxdur.'}</p>;
        const stages = [...Map.groupBy(list, (a) => a.stage.id).values()].sort((a, b) => place(a[0]!) - place(b[0]!));
        return stages.map((group) => (
          <section key={group[0]!.stage.id} className="group">
            <h3>{group[0]!.stage.name} <span className="count">{group.length}</span></h3>
            <ul>
              {group.map((a) => {
                const step = next(a);
                return (
                  <li key={a.id}>
                    <Link to={`/career/${a.id}`} className="item link">
                      <span className="item-main"><b>{a.title}</b><small className="muted">{a.employerName}</small></span>
                      <span className="item-side">
                        {a.offeredSalary && <Money value={a.offeredSalary} currency={a.currency} />}
                        {step && <small className={step.late ? 'late' : 'muted'}>{step.text}</small>}
                      </span>
                    </Link>
                  </li>
                );
              })}
            </ul>
          </section>
        ));
      }}</Loaded>
    </>
  );
}
