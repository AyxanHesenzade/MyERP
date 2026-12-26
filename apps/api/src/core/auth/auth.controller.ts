import { Body, Controller, Get, HttpCode, Inject, Post, Req, Res } from '@nestjs/common';
import type { CookieOptions, Request, Response } from 'express';
import { z } from 'zod';
import { ON_VERCEL } from '../config/env.js';
import { ZodPipe } from '../zod.pipe.js';
import { COOKIE } from './auth.guard.js';
import { AuthService, SESSION_DAYS } from './auth.service.js';
import { CurrentCtx, PasswordExempt, Public, type Ctx } from './context.js';

const loginBody = z.strictObject({
  login: z.string().trim().toLowerCase().min(1).max(200),
  password: z.string().min(1).max(200),
});
export const newPassword = z.string().min(10, 'Ən azı 10 simvol').max(200);
const passwordBody = z.strictObject({ currentPassword: z.string().min(1).max(200), newPassword });

const cookie = (): CookieOptions => ({
  httpOnly: true, sameSite: 'lax', secure: ON_VERCEL || process.env.NODE_ENV === 'production', path: '/',
});
const view = ({ sessionId: _s, membershipId: _m, ...rest }: Ctx) => rest;

@Controller('auth')
export class AuthController {
  constructor(@Inject(AuthService) private readonly auth: AuthService) {}

  @Public() @Post('login') @HttpCode(200)
  async login(
    @Body(new ZodPipe(loginBody)) body: z.infer<typeof loginBody>,
    @Req() req: Request, @Res({ passthrough: true }) res: Response,
  ) {
    const { token, ctx } = await this.auth.login(body.login, body.password, { ip: req.ip, userAgent: req.headers['user-agent'] });
    res.cookie(COOKIE, token, { ...cookie(), maxAge: SESSION_DAYS * 86_400_000 });
    return view(ctx);
  }

  @PasswordExempt() @Get('me')
  me(@CurrentCtx() ctx: Ctx) { return view(ctx); }

  @PasswordExempt() @Post('logout') @HttpCode(204)
  async logout(@CurrentCtx() ctx: Ctx, @Res({ passthrough: true }) res: Response) {
    await this.auth.logout(ctx);
    res.clearCookie(COOKIE, cookie());
  }

  @PasswordExempt() @Post('password') @HttpCode(204)
  async password(@CurrentCtx() ctx: Ctx, @Body(new ZodPipe(passwordBody)) body: z.infer<typeof passwordBody>) {
    await this.auth.changePassword(ctx, body.currentPassword, body.newPassword);
  }
}
