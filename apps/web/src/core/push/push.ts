import { http } from '../api/client';

export type PushState = 'unsupported' | 'install' | 'denied' | 'off' | 'on';

const supported = () => 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
const isApplePhone = () => /iPhone|iPad/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
const current = async () => (await navigator.serviceWorker.getRegistration())?.pushManager.getSubscription();

function toBytes(key: string) {
  const raw = atob(key.replace(/-/g, '+').replace(/_/g, '/'));
  return Uint8Array.from(raw, (c) => c.charCodeAt(0));
}
function save(sub: PushSubscription) {
  const { endpoint, keys } = sub.toJSON();
  return http.post('/push/subscribe', { endpoint, p256dh: keys!.p256dh, auth: keys!.auth });
}

export async function pushState(): Promise<PushState> {
  // iPhone bildirişi yalnız ana ekrandan açılan tətbiqə verir.
  if (!supported()) return isApplePhone() ? 'install' : 'unsupported';
  if (Notification.permission === 'denied') return 'denied';
  return Notification.permission === 'granted' && await current() ? 'on' : 'off';
}

/** İcazə pəncərəsi birbaşa toxunuşdan açılmalıdır, ona görə əvvəlində başqa `await` yoxdur. */
export async function enablePush(publicKey: string) {
  if (await Notification.requestPermission() !== 'granted') return;
  await navigator.serviceWorker.register('/sw.js');
  const { pushManager } = await navigator.serviceWorker.ready;
  await save(await pushManager.getSubscription() ?? await pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: toBytes(publicKey) }));
}

export async function disablePush() {
  const sub = await current();
  if (!sub) return;
  await http.post('/push/unsubscribe', { endpoint: sub.endpoint });
  await sub.unsubscribe();
}

export async function testPush() {
  const sub = await current();
  if (sub) await http.post('/push/test', { endpoint: sub.endpoint });
}

/** Yenidən daxil olanda cihaz yeni sessiyaya bağlanır. Alınmasa, növbəti açılışda təkrar olunur. */
export async function syncPush() {
  try {
    const sub = supported() ? await current() : null;
    if (sub) await save(sub);
  } catch { /* növbəti açılışda */ }
}
