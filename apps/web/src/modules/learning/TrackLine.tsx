import { CheckCircleFilled } from '@ant-design/icons';
import { Button } from 'antd';
import { useState, type ReactNode } from 'react';
import { Link } from 'react-router';
import { useAccess } from '../../core/registry/access';
import { date } from '../../core/ui/dates';
import type { Track } from './api';
import { EntryDialog } from './dialogs';

export function TrackLine({ track: t, more }: { track: Track; more?: ReactNode }) {
  const { canWrite } = useAccess('learning');
  const [adding, setAdding] = useState(false);
  const active = t.status === 'active';
  return (
    <li className={active ? 'item track' : 'item track off'}>
      <span className="item-main">
        <Link to={`/learning/${t.id}`}><b>{t.name}</b></Link>
        <small className="muted">{t.lastTopic ? `Son mövzu: ${t.lastTopic}, ${date(t.lastDay!)}` : 'Hələ mövzu yazılmayıb'}</small>
        {active && t.streak > 1 && <small className="muted">{t.streak} gün dalbadal</small>}
      </span>
      <span className="acts">
        {active && t.doneToday && <span className="plus small"><CheckCircleFilled /> Bu gün keçilib</span>}
        {active && canWrite && <Button type={t.doneToday ? 'default' : 'primary'} onClick={() => setAdding(true)}>{t.doneToday ? 'Yenə yaz' : 'Bu gün keçdim'}</Button>}
        {more}
      </span>
      {adding && <EntryDialog track={t} onClose={() => setAdding(false)} />}
    </li>
  );
}
