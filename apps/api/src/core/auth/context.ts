import { createParamDecorator, SetMetadata, type ExecutionContext } from '@nestjs/common';
import type { Request } from 'express';

/** Servislərə lazım olan minimum. `actor: system` cron işidir: `userId` yazının sahibidir, əməliyyatı o etməyib. */
export interface Scope {
  userId: string;
  companyId: string;
  baseCurrency: string;
  timezone: string;
  actor?: 'user' | 'system';
}

/** Sorğunun kim adından getdiyi. Yalnız sessiyadan qurulur, klientdən qəbul edilmir. */
export interface Ctx extends Scope {
  sessionId: string;
  fullName: string;
  login: string;
  mustChangePassword: boolean;
  isPlatformAdmin: boolean;
  membershipId: string;
  role: 'admin' | 'user';
  companyName: string;
}
export type AuthedRequest = Request & { ctx?: Ctx };

export const CurrentCtx = createParamDecorator(
  (_: unknown, c: ExecutionContext) => c.switchToHttp().getRequest<AuthedRequest>().ctx!);

export const PUBLIC = 'auth:public';
export const PASSWORD_EXEMPT = 'auth:password-exempt';
export const ADMIN_ONLY = 'auth:admin';
export const MODULE = 'auth:module';

export const Public = () => SetMetadata(PUBLIC, true);
/** Müvəqqəti parol dəyişilməmiş də açıqdır. */
export const PasswordExempt = () => SetMetadata(PASSWORD_EXEMPT, true);
export const AdminOnly = () => SetMetadata(ADMIN_ONLY, true);
/** GET `read`, qalanları `write` hüququ istəyir. */
export const UseModule = (key: string) => SetMetadata(MODULE, key);
