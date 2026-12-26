import type { ComponentType, ReactNode } from 'react';

/** Baş səhifədəki hissə. `order` həm sütunun daxilində, həm də telefonda ümumi ardıcıllıqdır. */
export interface Widget { slot: 'main' | 'side'; order: number; component: ComponentType }

export interface WebModule {
  key: string;
  name: string;
  path: string;
  icon: ReactNode;
  /** Sistem səhifəsi: `GET /modules`-da yoxdur, həmişə açıqdır. */
  system?: true;
  /** Telefonda alt menyuda birbaşa görünür, qalanları "Daha çox"dadır. */
  primary?: true;
  routes: { path: string; page: ComponentType }[];
  widgets?: Widget[];
  /** Yuxarı zolaqda göstərilən. */
  topBar?: ComponentType;
  /** `+` düyməsinin forması, yalnız yazma hüququ olanda. */
  quickAdd?: { title: string; component: ComponentType<{ onDone?: () => void }> };
  /** Tarixçədə yazıların adı. */
  entities?: Record<string, string>;
}
