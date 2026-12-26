import type { ReactNode } from 'react';
import { Link } from 'react-router';
import { time } from '../../core/ui/dates';
import type { Lesson } from './api';

export function LessonRow({ lesson: l, actions }: { lesson: Lesson; actions?: ReactNode }) {
  return (
    <li className={`item${l.cancelled ? ' off' : ''}`}>
      <span className="lesson-time">{time(l.startsAt)}–{time(l.endsAt)}</span>
      <span className="item-main">
        <Link to={`/education/courses/${l.courseId}`}><b>{l.course}</b></Link>
        <small className="muted">{[l.cancelled && 'dərs olmayacaq', l.extra && 'əlavə dərs', l.teacher].filter(Boolean).join(', ')}</small>
      </span>
      {l.link && !l.cancelled && <a href={l.link} target="_blank" rel="noreferrer">Dərsə gir</a>}
      {actions}
    </li>
  );
}
