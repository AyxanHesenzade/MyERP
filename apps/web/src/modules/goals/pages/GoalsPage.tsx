import { MoreOutlined } from '@ant-design/icons';
import { App, Button, Checkbox, Dropdown } from 'antd';
import { useState } from 'react';
import { useAction } from '../../../core/api/hooks';
import { useAccess } from '../../../core/registry/access';
import { daysLeft, due } from '../../../core/ui/dates';
import { Choice } from '../../../core/ui/fields';
import { Loaded } from '../../../core/ui/State';
import { goalsApi, useGoals, useTasks, type Goal, type GoalStatus, type Task } from '../api';
import { CurrentDialog, GoalDialog, TaskDialog } from '../dialogs';
import { GoalLine } from '../GoalLine';

export default function GoalsPage() {
  const { canWrite } = useAccess('goals');
  return (
    <div className="page">
      <div className="page-head"><h1>Hədəflər və tapşırıqlar</h1></div>
      <div className="two"><Goals canWrite={canWrite} /><Tasks canWrite={canWrite} /></div>
    </div>
  );
}

function Goals({ canWrite }: { canWrite: boolean }) {
  const [status, setStatus] = useState<GoalStatus>('active');
  const query = useGoals(status);
  const update = useAction(goalsApi.update);
  const [editing, setEditing] = useState<Goal | 'new'>();
  const [counting, setCounting] = useState<Goal>();
  const move = (g: Goal, to: GoalStatus, label: string) => ({ key: to, label, onClick: () => void update.run({ id: g.id, status: to }) });
  return (
    <section>
      <div className="head"><h2>Hədəflər</h2>
        <Choice<GoalStatus> block={false} label="Hədəflər" value={status} onChange={setStatus}
          options={[{ label: 'Davam edən', value: 'active' }, { label: 'Çatılan', value: 'done' }, { label: 'Dayanan', value: 'dropped' }]} />
      </div>
      <Loaded query={query}>{(list) => (list.length ? (
        <ul>
          {list.map((g) => (
            <GoalLine key={g.id} goal={g} actions={canWrite && (
              <span className="acts">
                {g.metric === 'manual' && g.status === 'active' && <Button size="small" onClick={() => setCounting(g)}>Yenilə</Button>}
                <Dropdown trigger={['click']} placement="bottomRight" menu={{ items: [
                  { key: 'edit', label: 'Düzəliş et', onClick: () => setEditing(g) },
                  ...(g.status === 'active' ? [move(g, 'done', 'Çatdım'), move(g, 'dropped', 'Dayandır')] : [move(g, 'active', 'Davam etdir')]),
                ] }}>
                  <Button type="text" size="small" icon={<MoreOutlined />} aria-label={`Əməllər: ${g.name}`} />
                </Dropdown>
              </span>
            )} />
          ))}
        </ul>
      ) : <p className="empty">{status === 'active' ? 'Hədəf qoymamısan.' : 'Burada heç nə yoxdur.'}</p>)}</Loaded>
      {canWrite && <Button onClick={() => setEditing('new')}>Yeni hədəf</Button>}
      {editing && <GoalDialog item={editing === 'new' ? undefined : editing} onClose={() => setEditing(undefined)} />}
      {counting && <CurrentDialog goal={counting} onClose={() => setCounting(undefined)} />}
    </section>
  );
}

function Tasks({ canWrite }: { canWrite: boolean }) {
  const [state, setState] = useState<'open' | 'done'>('open');
  const { modal } = App.useApp();
  const query = useTasks(state);
  const update = useAction(goalsApi.updateTask);
  const remove = useAction(goalsApi.deleteTask);
  const [editing, setEditing] = useState<Task | 'new'>();
  return (
    <section>
      <div className="head"><h2>Tapşırıqlar</h2>
        <Choice<'open' | 'done'> block={false} label="Tapşırıqlar" value={state} onChange={setState} options={[{ label: 'Qalan', value: 'open' }, { label: 'Bitən', value: 'done' }]} />
      </div>
      <Loaded query={query}>{(list) => (list.length ? (
        <ul>
          {list.map((t) => (
            <li key={t.id} className="item">
              <Checkbox className="task" checked={!!t.doneAt} disabled={!canWrite || update.busy} onChange={(e) => void update.run({ id: t.id, done: e.target.checked })}>
                <span className={t.doneAt ? 'muted' : ''}>{t.title}</span>
                {(t.dueOn || t.goal) && <small className={!t.doneAt && t.dueOn && daysLeft(t.dueOn) < 0 ? 'late' : 'muted'}>{[!t.doneAt && t.dueOn && due(t.dueOn), t.goal].filter(Boolean).join(', ')}</small>}
              </Checkbox>
              {canWrite && (
                <Dropdown trigger={['click']} placement="bottomRight" menu={{ items: [
                  { key: 'edit', label: 'Düzəliş et', onClick: () => setEditing(t) },
                  { key: 'delete', danger: true, label: 'Sil', onClick: () => void modal.confirm({
                    title: 'Tapşırıq silinsin?', content: t.title, okText: 'Sil', cancelText: 'Saxla', okButtonProps: { danger: true }, onOk: () => remove.run(t.id),
                  }) },
                ] }}>
                  <Button type="text" size="small" icon={<MoreOutlined />} aria-label={`Əməllər: ${t.title}`} />
                </Dropdown>
              )}
            </li>
          ))}
        </ul>
      ) : <p className="empty">{state === 'open' ? 'Görüləsi iş yoxdur.' : 'Bitən tapşırıq yoxdur.'}</p>)}</Loaded>
      {canWrite && <Button onClick={() => setEditing('new')}>Yeni tapşırıq</Button>}
      {editing && <TaskDialog item={editing === 'new' ? undefined : editing} onClose={() => setEditing(undefined)} />}
    </section>
  );
}
