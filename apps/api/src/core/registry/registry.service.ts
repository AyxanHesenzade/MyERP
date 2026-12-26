import { Inject, Injectable, NotFoundException } from '@nestjs/common';
import { ModuleRef } from '@nestjs/core';
import { and, asc, eq, isNull, notInArray } from 'drizzle-orm';
import { audit } from '../audit/audit.js';
import type { Ctx } from '../auth/context.js';
import type { Database } from '../db/client.js';
import { DB } from '../db/db.module.js';
import { companies, companyModules, memberModules, modules } from '../db/schema.js';
import { MANIFESTS, type Company, type ModuleManifest, type Resolve } from './manifest.js';

@Injectable()
export class RegistryService {
  synced = false;
  readonly get: Resolve = (type) => this.ref.get(type, { strict: false });

  constructor(
    @Inject(DB) private readonly db: Database,
    @Inject(ModuleRef) private readonly ref: ModuleRef,
    @Inject(MANIFESTS) readonly manifests: ModuleManifest[],
  ) {}

  /** Manifestləri bazaya yazır. Adminin söndürdüyü modul söndürülü qalır. */
  async sync() {
    await this.db.transaction(async (tx) => {
      for (const { key, name, version } of this.manifests) {
        await tx.insert(modules).values({ key, name, version })
          .onConflictDoUpdate({ target: modules.key, set: { name, version, isAvailable: true } });
      }
      await tx.update(modules).set({ isAvailable: false }).where(notInArray(modules.key, this.manifests.map((m) => m.key)));
      const rows = await tx.select({ id: companies.id }).from(companies).orderBy(asc(companies.id)).for('update');
      for (const { id: companyId } of rows) {
        for (const [i, m] of this.manifests.entries()) {
          await tx.insert(companyModules).values({ companyId, moduleKey: m.key, sortOrder: i }).onConflictDoNothing();
          await m.setupCompany?.(this.get, tx, companyId);
        }
      }
    });
    this.synced = true;
  }

  async list(ctx: Ctx) {
    const rows = await this.db.select({
      key: modules.key, name: modules.name, isEnabled: companyModules.isEnabled, access: memberModules.access,
    }).from(companyModules)
      .innerJoin(modules, and(eq(modules.key, companyModules.moduleKey), eq(modules.isAvailable, true)))
      .leftJoin(memberModules, and(eq(memberModules.moduleKey, modules.key), eq(memberModules.membershipId, ctx.membershipId)))
      .where(eq(companyModules.companyId, ctx.companyId)).orderBy(asc(companyModules.sortOrder), asc(modules.key));
    return rows.map((r) => ({ ...r, access: r.isEnabled ? (r.access ?? 'write') : ('none' as const) }));
  }

  async setEnabled(ctx: Ctx, key: string, isEnabled: boolean) {
    await this.db.transaction(async (tx) => {
      const where = and(eq(companyModules.companyId, ctx.companyId), eq(companyModules.moduleKey, key));
      const [row] = await tx.select().from(companyModules).where(where).for('update');
      if (!row) throw new NotFoundException('Belə şöbə yoxdur');
      if (row.isEnabled === isEnabled) return;
      await tx.update(companyModules).set({ isEnabled }).where(where);
      await audit(tx, ctx, {
        moduleKey: 'core', entity: 'module', entityId: key, action: 'update', before: { isEnabled: row.isEnabled }, after: { isEnabled },
      });
    });
  }

  companiesWith(key: string): Promise<Company[]> {
    return this.db.select({ companyId: companies.id, baseCurrency: companies.baseCurrency, timezone: companies.timezone })
      .from(companies)
      .innerJoin(companyModules, and(eq(companyModules.companyId, companies.id), eq(companyModules.moduleKey, key)))
      .where(and(isNull(companies.archivedAt), eq(companyModules.isEnabled, true)));
  }
}
