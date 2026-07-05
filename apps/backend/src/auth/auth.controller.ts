import { Body, Controller, Headers, Post, Res, UnauthorizedException } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { Public } from '../common/public.decorator.js';
import {
  ForgotPasswordDto,
  LoginDto,
  ResetPasswordDto,
  SignupDto,
  VerifyEmailDto,
} from './dto.js';
import { AuthService } from './auth.service.js';

interface CookieResponse {
  setHeader(name: string, value: string | string[]): void;
}

function buildRefreshCookie(refreshToken: string): string {
  const secure = process.env['NODE_ENV'] === 'production';
  return [
    `refreshToken=${refreshToken}`,
    'HttpOnly',
    'Path=/auth',
    'SameSite=Strict',
    secure ? 'Secure' : '',
    'Max-Age=604800',
  ]
    .filter((value) => value.length > 0)
    .join('; ');
}

function clearRefreshCookie(): string {
  return 'refreshToken=; HttpOnly; Path=/auth; SameSite=Strict; Max-Age=0';
}

function readCookie(cookieHeader: string | undefined, name: string): string | null {
  if (cookieHeader === undefined || cookieHeader.length === 0) {
    return null;
  }

  for (const part of cookieHeader.split(';')) {
    const [key, ...rest] = part.trim().split('=');
    if (key === name) {
      return rest.join('=');
    }
  }

  return null;
}

@Controller('/auth')
@Throttle({ default: { limit: 10, ttl: 60000 } })
export class AuthController {
  constructor(private readonly authService: AuthService) {}

  @Public()
  @Post('/signup')
  signup(@Body() dto: SignupDto): Promise<{ ok: true }> {
    return this.authService.signup(dto);
  }

  @Public()
  @Post('/verify-email')
  verifyEmail(@Body() dto: VerifyEmailDto): Promise<{ ok: true }> {
    return this.authService.verifyEmail(dto);
  }

  @Public()
  @Post('/login')
  async login(@Res({ passthrough: true }) response: CookieResponse, @Body() dto: LoginDto): Promise<{ accessToken: string }> {
    const tokens = await this.authService.login(dto);
    response.setHeader('Set-Cookie', buildRefreshCookie(tokens.refreshToken));
    return { accessToken: tokens.accessToken };
  }

  @Public()
  @Post('/refresh')
  async refresh(
    @Headers('cookie') cookieHeader: string | undefined,
    @Res({ passthrough: true }) response: CookieResponse,
  ): Promise<{ accessToken: string }> {
    const refreshToken = readCookie(cookieHeader, 'refreshToken');
    if (refreshToken === null) {
      throw new UnauthorizedException('Missing refresh token');
    }

    const tokens = await this.authService.refresh({ refreshToken });
    response.setHeader('Set-Cookie', buildRefreshCookie(tokens.refreshToken));
    return { accessToken: tokens.accessToken };
  }

  @Public()
  @Post('/forgot-password')
  forgotPassword(@Body() dto: ForgotPasswordDto): Promise<{ ok: true }> {
    return this.authService.forgotPassword(dto);
  }

  @Public()
  @Post('/reset-password')
  resetPassword(@Body() dto: ResetPasswordDto): Promise<{ ok: true }> {
    return this.authService.resetPassword(dto);
  }

  @Public()
  @Post('/logout')
  async logout(
    @Headers('cookie') cookieHeader: string | undefined,
    @Res({ passthrough: true }) response: CookieResponse,
  ): Promise<{ ok: true }> {
    const refreshToken = readCookie(cookieHeader, 'refreshToken');
    if (refreshToken === null) {
      throw new UnauthorizedException('Missing refresh token');
    }

    const result = await this.authService.logout({ refreshToken });
    response.setHeader('Set-Cookie', clearRefreshCookie());
    return result;
  }
}