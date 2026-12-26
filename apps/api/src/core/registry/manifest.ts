import type { Type } from '@nestjs/common';
import type { Ctx } from '../auth/context.js';
import type { Tx } from '../db/client.js';

export interface Company { companyId: string; baseCurrency: string; timezone: string }

/** "Bu gün" siyahısının bir sətri. `priority` kiçik olan yuxarıda durur, bərabərdirsə, tarixi əvvəl olan. */
export interface TodayItem {
  type: string; severity: 'high' | 'normal'; title: string; detail: string | null; link: string;
  priority: number; on: string;
}

/** Nest-dən servis götürür: manifest adi obyektdir, özündə servis saxlamır. */
export type Resolve = <T>(type: Type<T>) => T;

export interface ModuleManifest {
  key: string;
  name: string;
  version: string;
  nest: Type;
  /** Modul aktiv olan hər şirkət üçün ayrıca çağırılır. */
  jobs?: { key: string; everyMinutes: number; run(get: Resolve, company: Company): Promise<void> }[];
  today?(get: Resolve, ctx: Ctx, day: string): Promise<TodayItem[]>;
  /** Səhər bildirişinin əlavə sətirləri. */
  morning?(get: Resolve, ctx: Ctx, day: string): Promise<string[]>;
  /** Modulun ilkin məlumatı. Hər açılışda çağırılır, ona görə təkrar yazmamalıdır. */
  setupCompany?(get: Resolve, tx: Tx, companyId: string): Promise<void>;
}

export const MANIFESTS = Symbol('MANIFESTS');
