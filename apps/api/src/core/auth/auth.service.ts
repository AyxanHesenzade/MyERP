import { createHash, randomBytes } from 'node:crypto';
import { BadRequestException, ForbiddenException, Inject, Injectable, UnauthorizedException } from '@nestjs/common';
import { hash, verify } from '@node-rs/argon2';
import { and, asc, eq, gt, isNull, ne, sql, type SQL } from 'drizzle-orm';
import type { Database } from '../db/client.js';
import { DB } from '../db/db.module.js';
import { companies, companyModules, memberModules, memberships, sessions, users } from '../db/schema.js';
import type { Ctx } from './context.js';

export const SESSION_DAYS = 30;
const MAX_FAILED = 5;
const LOCK_MINUTES = 15;
const sha256 = (v: string) => createHash('sha256').update(v).digest('hex');

@Injectable()
export class AuthService {
  // Olmayan login üçün də eyni vaxt sərf olunsun deyə.
  private readonly dummyHash = hash(randomBytes(16).toString('hex'));

  constructor(@Inject(DB) private readonly db: Database) {}

  async login(login: string, password: string, meta: { ip?: string; userAgent?: string }) {
    const [user] = await this.db.select().from(users).where(eq(users.login, login)).limit(1);
    const matches = await verify(user?.passwordHash ?? (await this.dummyHash), password);
    const locked = !!user?.lockedUntil && user.lockedUntil > new Date();

    if (user && !matches && !locked) {
      await this.db.update(users).set({
        failedLogins: sql`CASE WHEN ${users.failedLogins} + 1 >= ${MAX_FAILED} THEN 0 ELSE ${users.failedLogins} + 1 END`,
        lockedUntil: sql`CASE WHEN ${users.failedLogins} + 1 >= ${MAX_FAILED} THEN now() + make_interval(mins => ${LOCK_MINUTES}) ELSE NULL END`,
      }).where(eq(users.id, user.id));
    }
    if (!user || !matches || locked || user.disabledAt) {
      throw new UnauthorizedException('Login və ya parol səhvdir, ya da hesab müvəqqəti bağlıdır');
    }

    const token = randomBytes(32).toString('base64url');
    await this.db.transaction(async (tx) => {
      await tx.update(users).set({ failedLogins: 0, lockedUntil: null, lastLoginAt: new Date() }).where(eq(users.id, user.id));
      await tx.insert(sessions).values({
        userId: user.id, tokenHash: sha256(token), ip: meta.ip, userAgent: meta.userAgent?.slice(0, 300),
        expiresAt: new Date(Date.now() + SESSION_DAYS * 86_400_000),
      });
    });
    const ctx = await this.resolve(token);
    if (!ctx) throw new UnauthorizedException('Hesab heç bir aktiv şirkətə bağlı deyil');
    return { token, ctx };
  }

  resolve(token: string) { return this.context(eq(sessions.tokenHash, sha256(token))); }

  /** Səhər bildirişi üçün: sessiya bağlanıbsa, `null`. */
  resolveSession(id: string) { return this.context(eq(sessions.id, id)); }

  private async context(session: SQL): Promise<Ctx | null> {
    const [row] = await this.db.select({
      sessionId: sessions.id, userId: users.id, fullName: users.fullName, login: users.login,
      mustChangePassword: users.mustChangePassword, isPlatformAdmin: users.isPlatformAdmin,
      membershipId: memberships.id, role: memberships.role,
      companyId: companies.id, companyName: companies.name,
      baseCurrency: companies.baseCurrency, timezone: companies.timezone,
    }).from(sessions)
      .innerJoin(users, eq(users.id, sessions.userId))
      .innerJoin(memberships, and(eq(memberships.userId, users.id), isNull(memberships.disabledAt)))
      .innerJoin(companies, and(eq(companies.id, memberships.companyId), isNull(companies.archivedAt)))
      .where(and(
        session, isNull(sessions.revokedAt),
        gt(sessions.expiresAt, new Date()), isNull(users.disabledAt)))
      .orderBy(asc(memberships.createdAt)).limit(1);
    return row ?? null;
  }

  async logout(ctx: Ctx) {
    await this.db.update(sessions).set({ revokedAt: new Date() }).where(eq(sessions.id, ctx.sessionId));
  }

  /** Parol dəyişəndə bu userin qalan bütün sessiyaları bağlanır. */
  async changePassword(ctx: Ctx, current: string, next: string) {
    const [user] = await this.db.select().from(users).where(eq(users.id, ctx.userId));
    if (!(await verify(user!.passwordHash, current))) throw new BadRequestException('Hazırkı parol səhvdir');
    if (current === next) throw new BadRequestException('Yeni parol köhnəsi ilə eynidir');
    const passwordHash = await hash(next);
    await this.db.transaction(async (tx) => {
      await tx.update(users).set({ passwordHash, mustChangePassword: false }).where(eq(users.id, ctx.userId));
      await tx.update(sessions).set({ revokedAt: new Date() })
        .where(and(eq(sessions.userId, ctx.userId), ne(sessions.id, ctx.sessionId), isNull(sessions.revokedAt)));
    });
  }

  /** İstisna yoxdursa, aktiv modula hər iki rol yaza bilir. Modul deaktivdirsə, `none`. */
  async moduleAccess(ctx: Ctx, key: string): Promise<'none' | 'read' | 'write'> {
    const [row] = await this.db.select({ enabled: companyModules.isEnabled, access: memberModules.access })
      .from(companyModules)
      .leftJoin(memberModules, and(
        eq(memberModules.moduleKey, companyModules.moduleKey), eq(memberModules.membershipId, ctx.membershipId)))
      .where(and(eq(companyModules.companyId, ctx.companyId), eq(companyModules.moduleKey, key)));
    return row?.enabled ? (row.access ?? 'write') : 'none';
  }

  /** Bir şöbə o birinin adından yazanda, məsələn, əşya alışı xərc yazır. Transaction-dan əvvəl çağırılır. */
  async requireWrite(ctx: Ctx, key: string, message: string) {
    if ((await this.moduleAccess(ctx, key)) !== 'write') throw new ForbiddenException(message);
  }
}
