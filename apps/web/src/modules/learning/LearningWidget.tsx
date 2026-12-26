import { Link } from 'react-router';
import { Loaded } from '../../core/ui/State';
import { useLearning } from './api';
import { TrackLine } from './TrackLine';

export default function LearningWidget() {
  return (
    <section>
      <div className="head"><h2>Öyrənmə</h2><Link to="/learning">Hamısı</Link></div>
      <Loaded query={useLearning()}>{({ tracks }) => {
        const active = tracks.filter((t) => t.status === 'active');
        return active.length ? <ul>{active.map((t) => <TrackLine key={t.id} track={t} />)}</ul> : <p className="empty">Öyrəndiyin istiqamət yoxdur.</p>;
      }}</Loaded>
    </section>
  );
}
