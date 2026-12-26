import { App, Button } from 'antd';
import { useState } from 'react';
import { useAction } from '../../../core/api/hooks';
import { useAccess } from '../../../core/registry/access';
import { Loaded } from '../../../core/ui/State';
import { careerApi, useTemplates } from '../api';
import { TemplateDialog } from '../forms/dialogs';
import { LANGUAGE } from '../labels';
import type { Template } from '../types';

export function Templates() {
  const { canWrite } = useAccess('career');
  const { modal } = App.useApp();
  const query = useTemplates();
  const remove = useAction(careerApi.deleteTemplate);
  const [editing, setEditing] = useState<Template | 'new'>();
  return (
    <>
      <Loaded query={query}>{(list) => (list.length ? (
        <ul>
          {list.map((t) => (
            <li key={t.id} className="item">
              <span className="item-main"><b>{t.name}</b><small className="muted clip">{LANGUAGE[t.language]}: {t.content}</small></span>
              {canWrite && (
                <span className="acts">
                  <Button size="small" onClick={() => setEditing(t)}>Düzəlt</Button>
                  <Button size="small" danger onClick={() => void modal.confirm({
                    title: 'Şablon silinsin?', content: t.name, okText: 'Sil', cancelText: 'Saxla', okButtonProps: { danger: true }, onOk: () => remove.run(t.id),
                  })}>Sil</Button>
                </span>
              )}
            </li>
          ))}
        </ul>
      ) : <p className="empty">Müraciət məktubunu bir dəfə yaz, hər şirkət üçün adlar özü dolsun.</p>)}</Loaded>
      {canWrite && <Button className="below" onClick={() => setEditing('new')}>Yeni şablon</Button>}
      {editing && <TemplateDialog item={editing === 'new' ? undefined : editing} onClose={() => setEditing(undefined)} />}
    </>
  );
}
