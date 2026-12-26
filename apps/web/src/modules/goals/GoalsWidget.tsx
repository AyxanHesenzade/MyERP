import { Link } from 'react-router';
import { Loaded } from '../../core/ui/State';
import { useGoals } from './api';
import { GoalLine } from './GoalLine';

export default function GoalsWidget() {
  return (
    <section>
      <div className="head"><h2>Hədəflər</h2><Link to="/goals">Hamısı</Link></div>
      <Loaded query={useGoals('active')}>{(list) => (list.length
        ? <ul>{list.slice(0, 3).map((g) => <GoalLine key={g.id} goal={g} />)}</ul>
        : <p className="empty">Hədəf qoymamısan.</p>)}</Loaded>
    </section>
  );
}
