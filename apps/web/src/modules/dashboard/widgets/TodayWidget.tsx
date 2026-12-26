import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router';
import { http } from '../../../core/api/client';
import { Loaded } from '../../../core/ui/State';

interface TodayItem { type: string; severity: 'high' | 'normal'; title: string; detail: string | null; link: string }

export default function TodayWidget() {
  const query = useQuery({ queryKey: ['overview', 'today'], queryFn: () => http.get<TodayItem[]>('/overview/today') });
  return (
    <section>
      <div className="head"><h2>Bu gün</h2></div>
      <Loaded query={query}>{(items) => (items.length ? (
        <ul className="today">
          {items.map((i, n) => (
            <li key={`${i.link}-${n}`}><Link to={i.link}><b>{i.title}</b>{i.detail && <small className={i.severity === 'high' ? 'late' : 'muted'}>{i.detail}</small>}</Link></li>
          ))}
        </ul>
      ) : <p className="empty">Bu gün üçün təcili heç nə yoxdur.</p>)}</Loaded>
    </section>
  );
}
