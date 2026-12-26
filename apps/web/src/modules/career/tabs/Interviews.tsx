import { Link } from 'react-router';
import { day, time } from '../../../core/ui/dates';
import { Loaded } from '../../../core/ui/State';
import { useUpcoming } from '../api';
import { INTERVIEW } from '../labels';

export function Interviews() {
  return (
    <Loaded query={useUpcoming()}>{(list) => (list.length ? [...Map.groupBy(list, (i) => day(i.scheduledAt))].map(([name, items]) => (
      <section key={name} className="group">
        <h3>{name}</h3>
        <ul>
          {items.map((i) => (
            <li key={i.id}>
              <Link to={`/career/${i.applicationId}`} className="item link">
                <time dateTime={i.scheduledAt} className="item-time">{time(i.scheduledAt)}</time>
                <span className="item-main"><b>{i.title}</b><small className="muted">{i.employerName}</small></span>
                <span className="item-side"><small className="muted">{[INTERVIEW[i.type], i.place].filter(Boolean).join(', ')}</small></span>
              </Link>
            </li>
          ))}
        </ul>
      </section>
    )) : <p className="empty">Qarşıda müsahibə yoxdur. Yenisi müraciətin öz səhifəsində əlavə olunur.</p>)}</Loaded>
  );
}
