import { randomBytes } from 'node:crypto';
import { BadRequestException, ConflictException, ForbiddenException, Inject, Injectable, NotFoundException } from '@nestjs/common';
import { hash } from '@node-rs/argon2';
import { and, asc, eq, inArray, isNull } from 'drizzle-orm';
import { audit } from '../audit/audit.js';
import type { Ctx } from '../auth/context.js';
import type { Database, Tx } from '../db/client.js';
import { DB } from '../db/db.module.js';
import { companies, companyModules, memberModules, memberships, sessions, users } from '../db/schema.js';

type Access = 'none' | 'read' | 'write';
const temporaryPassword = () => randomBytes(12).toString('base64url');

@Injectable()
export class MembersService {
  constructor(@Inject(DB) private readonly db: Database) {}

  async list(ctx: Ctx) {
    const rows = await this.db.select({
      id: memberships.id, userId: users.id, fullName: users.fullName, login: users.login, role: memberships.role,
      disabledAt: memberships.disabledAt, lastLoginAt: users.lastLoginAt,
    }).from(memberships).innerJoin(users, eq(users.id, memberships.userId))
      .where(eq(memberships.companyId, ctx.companyId)).orderBy(asc(memberships.createdAt));
    const access = rows.length ? await this.db.select().from(memberModules)
      .where(inArray(memberModules.membershipId, rows.map((r) => r.id))) : [];
    return rows.map((r) => ({
      ...r,
      modules: Object.fromEntries(access.filter((a) => a.membershipId === r.id).map((a) => [a.moduleKey, a.access])),
    }));
  }

  /** Müvəqqəti parol yalnız bu cavabda görünür. */
  async create(ctx: Ctx, input: { fullName: string; login: string; role: 'admin' | 'user' }) {
    const password = temporaryPassword();
    const passwordHash = await hash(password);
    return this.db.transaction(async (tx) => {
      const [user] = await tx.insert(users).values({ fullName: input.fullName, login: input.login, passwordHash })
        .onConflictDoNothing({ target: users.login }).returning({ id: users.id });
      if (!user) throw new ConflictException('Bu login artıq var');
      const [member] = await tx.insert(memberships)
        .values({ companyId: ctx.companyId, userId: user.id, role: input.role }).returning({ id: memberships.id });
      await audit(tx, ctx, { moduleKey: 'core', entity: 'member', entityId: member!.id, action: 'create', after: input });
      return { id: member!.id, userId: user.id, temporaryPassword: password };
    });
  }

  async update(ctx: Ctx, id: string, input: { role?: 'admin' | 'user'; disabled?: boolean; modules?: Record<string, Access> }) {
    await this.db.transaction(async (tx) => {
      // Şirkət sətri kilidlənir: iki admin eyni anda bir-birini söndürə bilməsin.
      await tx.select({ id: companies.id }).from(companies).where(eq(companies.id, ctx.companyId)).for('update');
      const member = await this.find(tx, ctx, id);
      if (member.isPlatformAdmin && (input.role === 'user' || input.disabled || input.modules)) {
        throw new ForbiddenException('Sistem sahibinin hüquqları dəyişdirilmir');
      }
      const losesAdmin = member.role === 'admin' && !member.disabledAt && (input.role === 'user' || input.disabled === true);
      if (losesAdmin) {
        const admins = await tx.select({ id: memberships.id }).from(memberships)
          .innerJoin(users, and(eq(users.id, memberships.userId), isNull(users.disabledAt)))
          .where(and(eq(memberships.companyId, ctx.companyId), eq(memberships.role, 'admin'), isNull(memberships.disabledAt)));
        if (admins.length <= 1) throw new BadRequestException('Şirkətdə ən azı bir admin qalmalıdır');
      }
      if (input.role !== undefined || input.disabled !== undefined) {
        await tx.update(memberships).set({
          role: input.role,
          disabledAt: input.disabled === undefined ? undefined : input.disabled ? new Date() : null,
        }).where(eq(memberships.id, id));
      }
      for (const [moduleKey, access] of Object.entries(input.modules ?? {})) {
        const [known] = await tx.select().from(companyModules)
          .where(and(eq(companyModules.companyId, ctx.companyId), eq(companyModules.moduleKey, moduleKey)));
        if (!known) throw new BadRequestException(`Belə şöbə yoxdur: ${moduleKey}`);
        await tx.insert(memberModules).values({ membershipId: id, moduleKey, access })
          .onConflictDoUpdate({ target: [memberModules.membershipId, memberModules.moduleKey], set: { access } });
      }
      await audit(tx, ctx, {
        moduleKey: 'core', entity: 'member', entityId: id, action: 'update',
        before: { role: member.role, disabled: !!member.disabledAt }, after: input,
      });
    });
  }

  async resetPassword(ctx: Ctx, id: string) {
    const password = temporaryPassword();
    const passwordHash = await hash(password);
    await this.db.transaction(async (tx) => {
      const member = await this.find(tx, ctx, id);
      if (member.userId === ctx.userId) throw new BadRequestException('Öz parolunu "Parolu dəyiş" ilə dəyiş');
      const all = await tx.select({ id: memberships.id }).from(memberships).where(eq(memberships.userId, member.userId));
      if (member.isPlatformAdmin || all.length > 1) throw new ForbiddenException('Bu userin parolunu sıfırlaya bilməzsən');
      await tx.update(users).set({ passwordHash, mustChangePassword: true, failedLogins: 0, lockedUntil: null })
        .where(eq(users.id, member.userId));
      await tx.update(sessions).set({ revokedAt: new Date() })
        .where(and(eq(sessions.userId, member.userId), isNull(sessions.revokedAt)));
      await audit(tx, ctx, { moduleKey: 'core', entity: 'member', entityId: id, action: 'reset_password' });
    });
    return { temporaryPassword: password };
  }

  private async find(tx: Tx, ctx: Ctx, id: string) {
    const [row] = await tx.select({
      userId: users.id, role: memberships.role, disabledAt: memberships.disabledAt, isPlatformAdmin: users.isPlatformAdmin,
    }).from(memberships).innerJoin(users, eq(users.id, memberships.userId))
      .where(and(eq(memberships.id, id), eq(memberships.companyId, ctx.companyId)));
    if (!row) throw new NotFoundException('User tapılmadı');
    return row;
  }
}
