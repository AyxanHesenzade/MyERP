import { existsSync } from 'node:fs';
import { extname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { NestExpressApplication } from '@nestjs/platform-express';
import type { NextFunction, Request, Response } from 'express';

export const WEB_DIST = fileURLToPath(new URL('../../../../web/dist', import.meta.url));

/** FE-nin build-ini verir. Naməlum ünvan `index.html`-dir (FE route-u), `/api` və tapılmayan fayl isə Nest-in 404-üdür. */
export function serveWeb(app: NestExpressApplication, dir = WEB_DIST): boolean {
  if (!existsSync(join(dir, 'index.html'))) return false;
  app.useStaticAssets(dir, {
    index: false,
    setHeaders: (res: Response, path: string) => {
      res.setHeader('Cache-Control', /[\\/]assets[\\/]/.test(path) ? 'public, max-age=31536000, immutable' : 'no-cache');
    },
  });
  app.use((req: Request, res: Response, next: NextFunction) => {
    const page = (req.method === 'GET' || req.method === 'HEAD') && !/^\/api(\/|$)/i.test(req.path) && !extname(req.path);
    if (page) res.sendFile('index.html', { root: dir, headers: { 'Cache-Control': 'no-cache' } });
    else next();
  });
  return true;
}
