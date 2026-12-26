import { Link } from 'react-router';
import { dayOf, plusDays, today } from '../../core/ui/dates';
import { Loaded } from '../../core/ui/State';
import { usePrograms, useSchedule, type Lesson } from './api';
import { LessonRow } from './LessonRow';

/** Baş səhifənin sualı: bu gün və sabah dərs var? */
export default function LessonsWidget() {
  const programs = usePrograms();
  const schedule = useSchedule(2);
  const active = programs.data?.filter((p) => p.status === 'active') ?? [];
  if (programs.data && !active.length) return null;
  const hasTimes = active.some((p) => p.courses.some((c) => c.status === 'active' && c.slots.length > 0));
  return (
    <section>
      <div className="head"><h2>Dərslər</h2><Link to="/education">Hamısı</Link></div>
      <Loaded query={programs} rows={2}>{() => <Loaded query={schedule} rows={2}>{(list) => (hasTimes || list.length ? (
        <><Day name="Bu gün" day={today()} list={list} /><Day name="Sabah" day={plusDays(today(), 1)} list={list} /></>
      ) : <p className="empty">Dərs cədvəlin boşdur. <Link to="/education">Fənlərini yaz</Link>, sabah dərs olub-olmadığını burada görəcəksən.</p>)}</Loaded>}</Loaded>
    </section>
  );
}

function Day({ name, day, list }: { name: string; day: string; list: Lesson[] }) {
  const mine = list.filter((l) => dayOf(l.startsAt) === day);
  const real = mine.some((l) => !l.cancelled);
  return (
    <div className="group">
      <h3>{name}: {real ? 'dərs var' : 'dərs yoxdur'}</h3>
      {mine.length > 0 && <ul>{mine.map((l) => <LessonRow key={`${l.courseId}${l.startsAt}`} lesson={l} />)}</ul>}
    </div>
  );
}
