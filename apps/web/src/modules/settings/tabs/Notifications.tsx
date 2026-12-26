import { useQuery } from '@tanstack/react-query';
import { App, Button } from 'antd';
import { http } from '../../../core/api/client';
import { useAction } from '../../../core/api/hooks';
import { disablePush, enablePush, pushState, testPush } from '../../../core/push/push';
import { Loaded } from '../../../core/ui/State';

const TEXT = {
  unsupported: 'Bu brauzer bildirişi dəstəkləmir.',
  install: 'iPhone-da əvvəl saytı ana ekrana əlavə et (Paylaş, sonra "Ana ekrana əlavə et"), sonra oradan aç.',
  denied: 'Bildirişə icazə verilməyib. Telefonun və ya brauzerin ayarlarından icazə ver.',
  off: 'Hər səhər 8 ilə 9 arası günün işləri, təkrarlar və dərslər gəlsin.',
  on: 'Bu cihazda açıqdır. Hər səhər 8 ilə 9 arası gəlir.',
};

export function Notifications() {
  const { message } = App.useApp();
  const query = useQuery({
    queryKey: ['push'],
    queryFn: async () => ({ state: await pushState(), key: (await http.get<{ publicKey: string | null }>('/push/key')).publicKey }),
  });
  const enable = useAction(enablePush);
  const disable = useAction(disablePush);
  const test = useAction(testPush);
  return (
    <section className="block">
      <h2>Səhər bildirişi</h2>
      <Loaded query={query} rows={1}>{({ state, key }) => (key ? (
        <>
          <p className="muted small lead">{TEXT[state]}</p>
          {state === 'off' && <Button type="primary" loading={enable.busy} onClick={() => void enable.run(key)}>Bildirişləri aç</Button>}
          {state === 'on' && (
            <span className="buttons">
              <Button loading={test.busy} onClick={() => void test.run(undefined, { done: () => message.success('Göndərildi') })}>Sınaq göndər</Button>
              <Button loading={disable.busy} onClick={() => void disable.run(undefined)}>Söndür</Button>
            </span>
          )}
        </>
      ) : <p className="muted small">Serverdə bildiriş açarı (VAPID_PRIVATE_KEY) qoyulmayıb.</p>)}</Loaded>
    </section>
  );
}
