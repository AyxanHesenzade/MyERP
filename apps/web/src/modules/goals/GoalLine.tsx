import { Progress } from 'antd';
import type { ReactNode } from 'react';
import { due } from '../../core/ui/dates';
import { format } from '../../core/ui/format';
import { Money } from '../../core/ui/Money';
import type { Goal } from './api';

const METRIC = { balance: 'bütün pul', account: 'hesabdakı pul', monthly_income: 'bu ayın gəliri', manual: null };
const STATUS = { active: null, done: 'çatmısan', dropped: 'dayandırılıb' };

/** Əl ilə yenilənən hədəf pul olmaya da bilər (kitab, dərs), ona görə valyutasız yazılır. */
function Figure({ goal, value, unit }: { goal: Goal; value: string; unit?: boolean }) {
  if (goal.metric === 'manual') return <span className="money">{format(value).replace(/\.00$/, '')}</span>;
  return <Money value={value} currency={unit ? goal.currency : null} />;
}

export function GoalLine({ goal: g, actions }: { goal: Goal; actions?: ReactNode }) {
  const late = g.status === 'active' && g.dueOn ? due(g.dueOn) : null;
  return (
    <li className="debt">
      <div className="debt-top">
        <b>{g.name}</b>
        <span>{g.current !== null && <><Figure goal={g} value={g.current} /> <span className="muted">/</span> </>}<Figure goal={g} value={g.target} unit /></span>
      </div>
      {g.current !== null && <Progress percent={Math.min(100, Math.max(0, g.percent ?? 0))} showInfo={false} size="small" aria-label={`${g.name}: ${g.percent ?? 0}%`} />}
      <div className="debt-foot">
        <small className={late?.includes('gecikir') ? 'late' : 'muted'}>
          {[STATUS[g.status], g.current === null ? 'indiki rəqəm üçün Maliyyə hüququ lazımdır' : METRIC[g.metric], late, g.note, g.visibility === 'private' && 'şəxsi'].filter(Boolean).join(', ')}
        </small>
        {actions}
      </div>
    </li>
  );
}
