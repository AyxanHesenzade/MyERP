import { MoreOutlined } from '@ant-design/icons';
import { App, Button, Dropdown } from 'antd';
import { useState } from 'react';
import { Link } from 'react-router';
import { useAction } from '../../../core/api/hooks';
import { useAccess } from '../../../core/registry/access';
import { day, dayOf } from '../../../core/ui/dates';
import { Loaded } from '../../../core/ui/State';
import { educationApi, usePrograms, useSchedule, type Lesson, type Program } from '../api';
import { CourseDialog, ProgramDialog } from '../dialogs';
import { levelName, points, result, slotText } from '../labels';
import { LessonRow } from '../LessonRow';

export default function EducationPage() {
  const { canWrite } = useAccess('education');
  const query = usePrograms();
  const [adding, setAdding] = useState(false);
  return (
    <div className="page">
      <div className="page-head"><h1>Təhsil</h1>{canWrite && <Button onClick={() => setAdding(true)}>Təhsil əlavə et</Button>}</div>
      <Loaded query={query} rows={6}>{(list) => {
        const active = list.filter((p) => p.status === 'active');
        const old = list.filter((p) => p.status !== 'active');
        return (
          <>
            {active.some((p) => p.courses.some((c) => c.status === 'active')) && <Week canWrite={canWrite} />}
            {active.map((p) => <Active key={p.id} program={p} canWrite={canWrite} />)}
            {old.length > 0 && <section className="block"><h2>Əvvəlki təhsil</h2>{old.map((p) => <Old key={p.id} program={p} canWrite={canWrite} />)}</section>}
            {!list.length && <p className="empty">Oxuduğun universiteti və ya kursu əlavə et, sonra fənlərini yaz.</p>}
          </>
        );
      }}</Loaded>
      {adding && <ProgramDialog onClose={() => setAdding(false)} />}
    </div>
  );
}

function Week({ canWrite }: { canWrite: boolean }) {
  const { modal } = App.useApp();
  const cancel = useAction(educationApi.addChange);
  const restore = useAction(educationApi.deleteChange);
  const actions = (l: Lesson) => canWrite && (l.changeId
    ? <Button size="small" disabled={restore.busy} onClick={() => void restore.run(l.changeId!)}>{l.extra ? 'Sil' : 'Qaytar'}</Button>
    : <Button size="small" onClick={() => void modal.confirm({
      title: 'Bu dərs olmayacaq?', content: `${l.course}, ${day(l.startsAt).toLocaleLowerCase('az')}. Yalnız həmin gün ləğv olunur.`, okText: 'Olmayacaq', cancelText: 'İmtina',
      onOk: () => cancel.run({ courseId: l.courseId, kind: 'cancelled', onDay: l.day }),
    })}>Olmayacaq</Button>);
  return (
    <section className="block">
      <h2>Qarşıdakı 7 gün</h2>
      <Loaded query={useSchedule(7)}>{(list) => {
        const days = [...new Set(list.map((l) => dayOf(l.startsAt)))];
        return days.length ? days.map((d) => {
          const mine = list.filter((l) => dayOf(l.startsAt) === d);
          return <div key={d} className="group"><h3>{day(mine[0]!.startsAt)}</h3><ul>{mine.map((l) => <LessonRow key={`${l.courseId}${l.startsAt}`} lesson={l} actions={actions(l)} />)}</ul></div>;
        }) : <p className="empty">Yaxın 7 gündə dərs yoxdur.</p>;
      }}</Loaded>
    </section>
  );
}

function ProgramMenu({ program, onEdit }: { program: Program; onEdit: () => void }) {
  const { modal } = App.useApp();
  const remove = useAction(educationApi.deleteProgram);
  return (
    <Dropdown trigger={['click']} placement="bottomRight" menu={{ items: [
      { key: 'edit', label: 'Düzəliş et', onClick: onEdit },
      { key: 'delete', danger: true, label: 'Sil', onClick: () => void modal.confirm({
        title: 'Təhsil silinsin?', content: `${program.school}, ${program.name}`, okText: 'Sil', cancelText: 'Saxla', okButtonProps: { danger: true }, onOk: () => remove.run(program.id),
      }) },
    ] }}>
      <Button type="text" size="small" icon={<MoreOutlined />} aria-label={`Əməllər: ${program.school}`} />
    </Dropdown>
  );
}

function Active({ program: p, canWrite }: { program: Program; canWrite: boolean }) {
  const [open, setOpen] = useState<'edit' | 'course'>();
  const close = () => setOpen(undefined);
  return (
    <section className="block">
      <div className="head">
        <div><h2>{p.school}</h2><p className="muted small">{[levelName(p.level), p.name, p.period].filter(Boolean).join(', ')}</p></div>
        {canWrite && <span className="acts"><Button size="small" onClick={() => setOpen('course')}>Fənn əlavə et</Button><ProgramMenu program={p} onEdit={() => setOpen('edit')} /></span>}
      </div>
      <Courses program={p} />
      {!p.courses.length && <p className="empty">Fənlərini, dərs günlərini və saatlarını yaz. Cədvəl və ballar buradan hesablanacaq.</p>}
      {open === 'course' && <CourseDialog program={p} onClose={close} />}
      {open === 'edit' && <ProgramDialog item={p} onClose={close} />}
    </section>
  );
}

const Courses = ({ program }: { program: Program }) => (
  <ul>
    {program.courses.map((c) => (
      <li key={c.id}>
        <Link to={`/education/courses/${c.id}`} className="item link">
          <span className="item-main"><b>{c.name}</b><small className="muted">{[c.status === 'finished' && 'bitib', c.teacher, ...(c.status === 'active' ? c.slots.map(slotText) : []), c.status === 'finished' && c.term].filter(Boolean).join(', ')}</small></span>
          <span className="item-side">{result(c) ? <><b>{result(c)}</b><small className="muted">{c.grade ? 'yekun' : 'orta bal'}</small></> : <small className="muted">bal yoxdur</small>}</span>
        </Link>
      </li>
    ))}
  </ul>
);

function Old({ program: p, canWrite }: { program: Program; canWrite: boolean }) {
  const [editing, setEditing] = useState(false);
  return (
    <>
      <div className="item">
        <span className="item-main"><b>{p.school}</b><small className="muted">{[levelName(p.level), p.name, p.period, p.status === 'dropped' && 'dayanıb'].filter(Boolean).join(', ')}</small></span>
        {p.gpa && <span className="item-side"><b>{points(p.gpa)}</b><small className="muted">ümumi bal</small></span>}
        {canWrite && <ProgramMenu program={p} onEdit={() => setEditing(true)} />}
      </div>
      <Courses program={p} />
      {editing && <ProgramDialog item={p} onClose={() => setEditing(false)} />}
    </>
  );
}
