import { MoreOutlined } from '@ant-design/icons';
import { App, Button, Dropdown } from 'antd';
import { useState } from 'react';
import { Link, useParams } from 'react-router';
import { useAction } from '../../../core/api/hooks';
import { useAccess } from '../../../core/registry/access';
import { date } from '../../../core/ui/dates';
import { Loaded } from '../../../core/ui/State';
import { learningApi, useEntries, useLearning, type Entry } from '../api';
import { EntryDialog } from '../dialogs';

export default function TrackPage() {
  const id = useParams().id!;
  const { canWrite } = useAccess('learning');
  const { modal } = App.useApp();
  const overview = useLearning();
  const entries = useEntries(id);
  const remove = useAction(learningApi.deleteEntry);
  const [editing, setEditing] = useState<Entry | 'new'>();
  return (
    <div className="page">
      <p className="back"><Link to="/learning">Öyrənmə</Link></p>
      <Loaded query={overview}>{({ tracks }) => {
        const track = tracks.find((t) => t.id === id);
        if (!track) return <p className="empty">İstiqamət tapılmadı.</p>;
        return (
          <>
            <div className="page-head"><h1>{track.name}</h1>{canWrite && track.status === 'active' && <Button type="primary" onClick={() => setEditing('new')}>Mövzu yaz</Button>}</div>
            <Loaded query={entries}>{(list) => (list.length ? (
              <ul>
                {list.map((e) => (
                  <li key={e.id} className="item">
                    <span className="item-main">
                      <b>{e.topic}</b>
                      <small className="muted">{date(e.onDay)}, {e.reviewOn ? `təkrar: ${date(e.reviewOn)}` : 'təkrarları bitib'}</small>
                      {e.note && <small className="pre">{e.note}</small>}
                    </span>
                    {canWrite && (
                      <Dropdown trigger={['click']} placement="bottomRight" menu={{ items: [
                        { key: 'edit', label: 'Düzəliş et', onClick: () => setEditing(e) },
                        { key: 'delete', danger: true, label: 'Sil', onClick: () => void modal.confirm({
                          title: 'Mövzu silinsin?', content: e.topic, okText: 'Sil', cancelText: 'Saxla', okButtonProps: { danger: true }, onOk: () => remove.run(e.id),
                        }) },
                      ] }}>
                        <Button type="text" size="small" icon={<MoreOutlined />} aria-label={`Əməllər: ${e.topic}`} />
                      </Dropdown>
                    )}
                  </li>
                ))}
              </ul>
            ) : <p className="empty">Hələ mövzu yazılmayıb.</p>)}</Loaded>
            {editing && <EntryDialog track={track} item={editing === 'new' ? undefined : editing} onClose={() => setEditing(undefined)} />}
          </>
        );
      }}</Loaded>
    </div>
  );
}
