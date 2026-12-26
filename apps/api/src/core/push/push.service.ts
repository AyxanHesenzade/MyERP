import { createECDH } from 'node:crypto';
import { BadRequestException, ConflictException, Inject, Injectable, Logger, NotFoundException, ServiceUnavailableException } from '@nestjs/common';
import { and, eq } from 'drizzle-orm';
import { sendNotification } from 'web-push';
import { AuthService } from '../auth/auth.service.js';
import type { Ctx } from '../auth/context.js';
import type { Database } from '../db/client.js';
import { DB } from '../db/db.module.js';
import { pushSubscriptions } from '../db/schema.js';
import { OverviewService } from '../overview/overview.service.js';

export interface Device { endpoint: string; p256dh: string; auth: string }
interface Message { title: string; body: string }

const MAX_LINES = 4;
/** Ünvanı brauzer verir. Yalnız məlum bildiriş serverlərinə sorğu göndərilir. */
const HOSTS = [/\.push\.apple\.com$/, /^fcm\.googleapis\.com$/, /\.push\.services\.mozilla\.com$/, /\.notify\.windows\.com$/];

/** Açıq açar gizlidən hesablanır, ona görə ayarda bir dəyər var. */
function vapid() {
  const privateKey = process.env.VAPID_PRIVATE_KEY;
  if (!privateKey) return null;
  const curve = createECDH('prime256v1');
  curve.setPrivateKey(Buffer.from(privateKey, 'base64url'));
  return { subject: 'https://ayxan-erp.vercel.app', privateKey, publicKey: curve.getPublicKey().toString('base64url') };
}

@Injectable()
export class PushService {
  private readonly logger = new Logger(PushService.name);
  constructor(
    @Inject(DB) private readonly db: Database,
    @Inject(AuthService) private readonly auth: AuthService,
    @Inject(OverviewService) private readonly overview: OverviewService,
  ) {}

  publicKey() { return vapid()?.publicKey ?? null; }

  async subscribe(ctx: Ctx, device: Device) {
    const url = new URL(device.endpoint);
    if (url.protocol !== 'https:' || url.port || !HOSTS.some((h) => h.test(url.hostname))) throw new BadRequestException('Bu brauzerin bildirişi dəstəklənmir');
    const owner = { userId: ctx.userId, sessionId: ctx.sessionId, p256dh: device.p256dh, auth: device.auth };
    await this.db.insert(pushSubscriptions).values({ ...owner, endpoint: device.endpoint })
      .onConflictDoUpdate({ target: pushSubscriptions.endpoint, set: { ...owner, updatedAt: new Date() } });
  }

  async unsubscribe(ctx: Ctx, endpoint: string) {
    await this.db.delete(pushSubscriptions).where(and(eq(pushSubscriptions.endpoint, endpoint), eq(pushSubscriptions.userId, ctx.userId)));
  }

  async test(ctx: Ctx, endpoint: string) {
    const [device] = await this.db.select().from(pushSubscriptions)
      .where(and(eq(pushSubscriptions.endpoint, endpoint), eq(pushSubscriptions.userId, ctx.userId)));
    if (!device) throw new NotFoundException('Bu cihazda bildiriş açıq deyil');
    const sent = await this.send(device, (await this.message(ctx)) ?? { title: 'Ayxan ERP', body: 'Bildirişlər işləyir. Bu gün üçün iş yoxdur.' });
    if (!sent) throw new ConflictException('Bildiriş göndərilmədi, söndürüb yenidən aç');
  }

  /** Bir cihazın xətası qalanlarını dayandırmır. */
  async morning() {
    const devices = await this.db.select().from(pushSubscriptions);
    const messages = new Map<string, Promise<Message | null>>();
    const results = await Promise.all(devices.map(async (device) => {
      const ctx = await this.auth.resolveSession(device.sessionId);
      if (!ctx || ctx.mustChangePassword) return true;
      if (!messages.has(ctx.userId)) messages.set(ctx.userId, this.message(ctx));
      const message = await messages.get(ctx.userId)!;
      return !message || this.send(device, message);
    }));
    const failed = results.filter((ok) => !ok).length;
    // Xəta atılsa, iş təkrar olunar və bildiriş alanlara ikinci dəfə gedər.
    if (failed) this.logger.warn(`${failed} cihaza bildiriş getmədi`);
  }

  private async message(ctx: Ctx): Promise<Message | null> {
    const [items, extra] = await Promise.all([this.overview.today(ctx), this.overview.morning(ctx)]);
    const lines = items.slice(0, MAX_LINES).map((i) => i.title);
    if (items.length > MAX_LINES) lines.push(`və daha ${items.length - MAX_LINES} iş`);
    lines.push(...extra);
    return lines.length ? { title: 'Bu gün', body: lines.join('\n').slice(0, 1000) } : null;
  }

  private async send(device: Device, message: Message): Promise<boolean> {
    const vapidDetails = vapid();
    if (!vapidDetails) throw new ServiceUnavailableException('Bildiriş açarı qoyulmayıb');
    try {
      await sendNotification({ endpoint: device.endpoint, keys: { p256dh: device.p256dh, auth: device.auth } },
        JSON.stringify(message), { vapidDetails, TTL: 12 * 3600, timeout: 10_000 });
      return true;
    } catch (e) {
      const status = (e as { statusCode?: number }).statusCode;
      // Cihaz icazəni geri götürüb.
      if (status === 404 || status === 410) await this.db.delete(pushSubscriptions).where(eq(pushSubscriptions.endpoint, device.endpoint));
      // Ünvan gizli sayılır, loga yazılmır.
      this.logger.warn(`Bildiriş getmədi: ${status ?? (e as NodeJS.ErrnoException).code ?? 'cavab yoxdur'}`);
      return false;
    }
  }
}
