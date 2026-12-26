import { MoreOutlined } from '@ant-design/icons';
import { App, Button, Dropdown } from 'antd';
import { useState } from 'react';
import { useAction } from '../../../core/api/hooks';
import { useAccess } from '../../../core/registry/access';
import { date, dayjs } from '../../../core/ui/dates';
import { Loaded } from '../../../core/ui/State';
import { learningApi, useLearning, useReviews, type Overview, type Track } from '../api';
import { TrackDialog } from '../dialogs';
import { TrackLine } from '../TrackLine';

const startBoth = async () => {
  await learningApi.createTrack({ name: 'Java' });
  await learningApi.createTrack({ name: 'İngilis dili' });
};

export default function LearningPage() {
  const { canWrite } = useAccess('learning');
  const { modal } = App.useApp();
  const query = useLearning();
  const start = useAction(startBoth);
  const update = useAction(learningApi.updateTrack);
  const remove = useAction(learningApi.deleteTrack);
  const [editing, setEditing] = useState<Track | 'new'>();
  const menu = (t: Track) => (
    <Dropdown trigger={['click']} placement="bottomRight" menu={{ items: [
      { key: 'edit', label: 'Adını dəyiş', onClick: () => setEditing(t) },
      t.status === 'active'
        ? { key: 'pause', label: 'Dayandır', onClick: () => void update.run({ id: t.id, status: 'paused' }) }
        : { key: 'resume', label: 'Davam etdir', onClick: () => void update.run({ id: t.id, status: 'active' }) },
      ...(t.total ? [] : [{ key: 'delete', danger: true, label: 'Sil', onClick: () => void modal.confirm({
        title: 'İstiqamət silinsin?', content: t.name, okText: 'Sil', cancelText: 'Saxla', okButtonProps: { danger: true }, onOk: () => remove.run(t.id),
      }) }]),
    ] }}>
      <Button type="text" icon={<MoreOutlined />} aria-label={`Əməllər: ${t.name}`} />
    </Dropdown>
  );
  return (
    <div className="page">
      <div className="page-head"><h1>Öyrənmə</h1>{canWrite && <Button onClick={() => setEditing('new')}>Yeni istiqamət</Button>}</div>
      <Loaded query={query}>{(data) => (data.tracks.length ? (
        <>
          <ul>{data.tracks.map((t) => <TrackLine key={t.id} track={t} more={canWrite && menu(t)} />)}</ul>
          <Reviews canWrite={canWrite} />
          <Calendar data={data} />
        </>
      ) : (
        <div className="empty">
          <p className="lead">Nə öyrəndiyini əlavə et, hər gün keçdiyin mövzunu yaz. Mövzu 1, 3, 7 və 21 gün sonra təkrar üçün qayıdacaq.</p>
          {canWrite && <Button type="primary" loading={start.busy} onClick={() => void start.run(undefined)}>Java və İngilis dili ilə başla</Button>}
        </div>
      ))}</Loaded>
      {editing && <TrackDialog item={editing === 'new' ? undefined : editing} onClose={() => setEditing(undefined)} />}
    </div>
  );
}

function Reviews({ canWrite }: { canWrite: boolean }) {
  const review = useAction(learningApi.review);
  return (
    <section className="block">
      <h2>Bu gün təkrar et</h2>
      <Loaded query={useReviews()}>{(list) => (list.length ? (
        <ul>
          {list.map((r) => (
            <li key={r.id} className="item">
              <span className="item-main"><b>{r.topic}</b><small className="muted">{r.track}, keçilib: {date(r.onDay)}</small>{r.note && <small className="pre">{r.note}</small>}</span>
              {canWrite && (
                <span className="acts">
                  <Button disabled={review.busy} onClick={() => void review.run({ id: r.id, remembered: true })}>Xatırladım</Button>
                  <Button disabled={review.busy} onClick={() => void review.run({ id: r.id, remembered: false })}>Unutmuşam</Button>
                </span>
              )}
            </li>
          ))}
        </ul>
      ) : <p className="empty">Bu gün təkrar yoxdur.</p>)}</Loaded>
    </section>
  );
}

function Calendar({ data }: { data: Overview }) {
  const days = data.calendar.filter((d) => d.count).length;
  return (
    <section className="block">
      <h2>Son 5 həftə</h2>
      <p className="muted">{days} gün oxumusan{data.streak > 1 && `, ${data.streak} gün dalbadal`}</p>
      <ol className="calendar">
        {data.calendar.map((d) => {
          const label = `${date(d.day)}: ${d.count ? `${d.count} mövzu` : 'keçilməyib'}`;
          return <li key={d.day} className={[d.count && 'done', d.day === data.today && 'now'].filter(Boolean).join(' ')} title={label} aria-label={label}>{dayjs(d.day).date()}</li>;
        })}
      </ol>
    </section>
  );
}
