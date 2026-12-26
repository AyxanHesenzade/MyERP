import { MoreOutlined } from '@ant-design/icons';
import { App, Button, Checkbox, Dropdown } from 'antd';
import { useState, type ReactNode } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import { useAction } from '../../../core/api/hooks';
import { useAccess } from '../../../core/registry/access';
import { date, daysLeft, due, moment } from '../../../core/ui/dates';
import { Loaded } from '../../../core/ui/State';
import { educationApi, usePrograms, type Course, type Program, type Work } from '../api';
import { CourseDialog, ExtraLessonDialog, GradeDialog, WorkDialog } from '../dialogs';
import { points, slotText, zoneName } from '../labels';

export default function CoursePage() {
  const { id } = useParams();
  return (
    <div className="page">
      <p className="back"><Link to="/education">Təhsil</Link></p>
      <Loaded query={usePrograms()} rows={8}>{(list) => {
        const program = list.find((p) => p.courses.some((c) => c.id === id));
        const course = program?.courses.find((c) => c.id === id);
        return program && course ? <Detail program={program} course={course} /> : <p className="empty">Fənn tapılmadı.</p>;
      }}</Loaded>
    </div>
  );
}

function Detail({ program, course: c }: { program: Program; course: Course }) {
  const { canWrite } = useAccess('education');
  const { modal } = App.useApp();
  const navigate = useNavigate();
  const update = useAction(educationApi.updateCourse);
  const remove = useAction(educationApi.deleteCourse);
  const [open, setOpen] = useState<'edit' | 'extra' | 'finish' | 'work' | Work>();
  const close = () => setOpen(undefined);
  const field = (label: string, value: ReactNode) => value && <div><dt>{label}</dt><dd>{value}</dd></div>;
  const active = c.status === 'active';
  return (
    <>
      <div className="page-head">
        <div><h1>{c.name}</h1><p className="muted">{program.school}</p></div>
        {canWrite && (
          <div className="acts">
            <Button onClick={() => setOpen('edit')}>Düzəlt</Button>
            <Dropdown trigger={['click']} placement="bottomRight" menu={{ items: [
              ...(active ? [{ key: 'extra', label: 'Əlavə dərs yaz', onClick: () => setOpen('extra') }, { key: 'finish', label: 'Fənni bitir', onClick: () => setOpen('finish') }]
                : [{ key: 'open', label: 'Davam etdir', onClick: () => void update.run({ id: c.id, status: 'active' }) }]),
              { key: 'delete', danger: true, label: 'Sil', onClick: () => void modal.confirm({
                title: 'Fənn silinsin?', content: `${c.name}: cədvəli və balları da silinəcək.`, okText: 'Sil', cancelText: 'Saxla', okButtonProps: { danger: true },
                onOk: () => remove.run(c.id, { done: () => void navigate('/education') }),
              }) },
            ] }}><Button icon={<MoreOutlined />} aria-label={`Əməllər: ${c.name}`} /></Dropdown>
          </div>
        )}
      </div>
      <dl className="facts">
        {field('Orta bal', c.average && points(c.average))}
        {field('Yekun qiymət', c.grade)}
        {field(`Dərs günləri (${zoneName(program.timezone)} vaxtı)`, c.slots.length > 0 && c.slots.map((s) => <div key={`${s.weekday}${s.startsAt}`}>{slotText(s)}</div>))}
        {field('Müəllim', c.teacher)}
        {field('Semestr', c.term)}
        {field('Dərslər', (c.startsOn || c.endsOn) && [c.startsOn && `${date(c.startsOn)}-dən`, c.endsOn && `${date(c.endsOn)}-dək`].filter(Boolean).join(' '))}
        {field('Vəziyyət', !active && 'bitib')}
        {field('Onlayn dərs', c.link && <a href={c.link} target="_blank" rel="noreferrer">Dərsə gir</a>)}
      </dl>
      {c.note && <p className="note">{c.note}</p>}
      <section className="block">
        <div className="head"><h2>İmtahanlar, tapşırıqlar, ballar</h2>{canWrite && <Button size="small" onClick={() => setOpen('work')}>Əlavə et</Button>}</div>
        {c.works.length ? <ul>{c.works.map((w) => <WorkRow key={w.id} work={w} canWrite={canWrite} onEdit={() => setOpen(w)} />)}</ul>
          : <p className="empty">Hələ heç nə yoxdur. Vize, final və tapşırıqları yaz, balı sonra əlavə edərsən.</p>}
      </section>
      {open === 'edit' && <CourseDialog program={program} item={c} onClose={close} />}
      {open === 'extra' && <ExtraLessonDialog course={c} onClose={close} />}
      {open === 'finish' && <GradeDialog course={c} onClose={close} />}
      {(open === 'work' || typeof open === 'object') && <WorkDialog course={c} item={typeof open === 'object' ? open : undefined} onClose={close} />}
    </>
  );
}

function WorkRow({ work: w, canWrite, onEdit }: { work: Work; canWrite: boolean; onEdit: () => void }) {
  const { modal } = App.useApp();
  const update = useAction(educationApi.updateWork);
  const remove = useAction(educationApi.deleteWork);
  const waiting = !w.done && w.score === null && w.dueOn;
  const late = waiting && w.kind === 'assignment' && daysLeft(w.dueOn!) < 0;
  const when = w.at ? moment(w.at) : w.dueOn && date(w.dueOn);
  const text = (
    <>
      <b>{w.title}</b>
      <small className={late ? 'late' : 'muted'}>{[when, waiting && (late || daysLeft(w.dueOn!) > 1) && due(w.dueOn!), w.weight && `yekunun ${points(w.weight)}%-i`].filter(Boolean).join(', ')}</small>
    </>
  );
  return (
    <li className="item">
      {w.kind === 'assignment'
        ? <Checkbox className="task" checked={w.done} disabled={!canWrite || update.busy} onChange={(e) => void update.run({ id: w.id, done: e.target.checked })}>{text}</Checkbox>
        : <span className="item-main">{text}</span>}
      {w.score !== null && <b>{points(w.score)}</b>}
      {canWrite && (
        <span className="acts">
          {w.score === null && <Button size="small" onClick={onEdit}>Bal yaz</Button>}
          <Dropdown trigger={['click']} placement="bottomRight" menu={{ items: [
            { key: 'edit', label: 'Düzəliş et', onClick: onEdit },
            { key: 'delete', danger: true, label: 'Sil', onClick: () => void modal.confirm({
              title: 'Silinsin?', content: w.title, okText: 'Sil', cancelText: 'Saxla', okButtonProps: { danger: true }, onOk: () => remove.run(w.id),
            }) },
          ] }}><Button type="text" size="small" icon={<MoreOutlined />} aria-label={`Əməllər: ${w.title}`} /></Dropdown>
        </span>
      )}
    </li>
  );
}
