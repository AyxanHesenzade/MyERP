import { ForbiddenException, Inject, Injectable, UnauthorizedException, type CanActivate, type ExecutionContext } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { AuthService } from './auth.service.js';
import { ADMIN_ONLY, MODULE, PASSWORD_EXEMPT, PUBLIC, type AuthedRequest } from './context.js';

export const COOKIE = 'erp_sid';

export function readCookie(header: string | undefined, name: string): string | undefined {
  for (const part of header?.split(';') ?? []) {
    const i = part.indexOf('=');
    if (i > 0 && part.slice(0, i).trim() === name) return part.slice(i + 1).trim();
  }
  return undefined;
}

@Injectable()
export class AuthGuard implements CanActivate {
  constructor(
    @Inject(Reflector) private readonly reflector: Reflector,
    @Inject(AuthService) private readonly auth: AuthService,
  ) {}

  async canActivate(c: ExecutionContext): Promise<boolean> {
    const meta = <T>(key: string) => this.reflector.getAllAndOverride<T | undefined>(key, [c.getHandler(), c.getClass()]);
    if (meta(PUBLIC)) return true;

    const req = c.switchToHttp().getRequest<AuthedRequest>();
    const token = readCookie(req.headers.cookie, COOKIE);
    const ctx = token ? await this.auth.resolve(token) : null;
    if (!ctx) throw new UnauthorizedException('Giriş lazımdır');
    req.ctx = ctx;

    if (ctx.mustChangePassword && !meta(PASSWORD_EXEMPT)) {
      throw new ForbiddenException({ message: 'Əvvəlcə müvəqqəti parolu dəyiş', code: 'PASSWORD_CHANGE_REQUIRED' });
    }
    if (meta(ADMIN_ONLY) && ctx.role !== 'admin') throw new ForbiddenException('Yalnız admin üçündür');

    const moduleKey = meta<string>(MODULE);
    if (moduleKey) {
      const access = await this.auth.moduleAccess(ctx, moduleKey);
      const reading = req.method === 'GET' || req.method === 'HEAD';
      if (access === 'none' || (access === 'read' && !reading)) throw new ForbiddenException('Bu şöbəyə hüququn yoxdur');
    }
    return true;
  }
}
