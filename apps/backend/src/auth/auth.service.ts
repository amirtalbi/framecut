import { BadRequestException, Injectable, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import bcrypt from 'bcryptjs';
import { randomBytes, randomInt } from 'node:crypto';
import { createTransport } from 'nodemailer';
import { appConfig } from '../config/env.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { RedisService } from '../redis/redis.service.js';
import { sha256 } from '../common/sha256.js';
import {
  ForgotPasswordDto,
  LoginDto,
  LogoutDto,
  RefreshDto,
  ResetPasswordDto,
  SignupDto,
  VerifyEmailDto,
} from './dto.js';

interface JwtPayload {
  sub: string;
  email: string;
  tokenId: string;
}

@Injectable()
export class AuthService {
  private readonly config = appConfig();
  private readonly transporter = this.createTransporter();

  constructor(
    private readonly prisma: PrismaService,
    private readonly redis: RedisService,
    private readonly jwtService: JwtService,
  ) {}

  async signup(dto: SignupDto): Promise<{ ok: true }> {
    const existingUser = await this.prisma.user.findUnique({ where: { email: dto.email } });
    if (existingUser !== null) {
      throw new BadRequestException('Email already registered');
    }

    const passwordHash = await bcrypt.hash(dto.password, 12);
    const user = await this.prisma.user.create({
      data: {
        email: dto.email,
        password: passwordHash,
      },
    });

    const code = randomInt(100000, 999999).toString();
    await this.redis.set(`email-verify:${code}`, user.id, 15 * 60);
    await this.sendEmail(dto.email, 'Verify your FrameCut account', `Your verification code is ${code}`);

    return { ok: true };
  }

  async verifyEmail(dto: VerifyEmailDto): Promise<{ ok: true }> {
    const userId = await this.redis.get(`email-verify:${dto.code}`);
    if (userId === null) {
      throw new BadRequestException('Invalid or expired verification code');
    }

    await this.prisma.user.update({ where: { id: userId }, data: { isVerified: true } });
    await this.redis.del(`email-verify:${dto.code}`);
    return { ok: true };
  }

  async login(dto: LoginDto): Promise<{ accessToken: string; refreshToken: string }> {
    const user = await this.prisma.user.findUnique({ where: { email: dto.email } });
    if (user === null || !user.isVerified) {
      throw new UnauthorizedException('Invalid credentials');
    }

    const passwordMatches = await bcrypt.compare(dto.password, user.password);
    if (!passwordMatches) {
      throw new UnauthorizedException('Invalid credentials');
    }

    return this.issueTokenPair(user);
  }

  async refresh(dto: RefreshDto): Promise<{ accessToken: string; refreshToken: string }> {
    const payload = await this.verifyRefreshToken(dto.refreshToken);
    const user = await this.prisma.user.findUnique({ where: { id: payload.sub } });
    if (user === null) {
      throw new UnauthorizedException('Invalid refresh token');
    }

    const tokenKey = this.refreshKey(payload.sub, payload.tokenId);
    const storedHash = await this.redis.get(tokenKey);
    if (storedHash === null || storedHash !== sha256(dto.refreshToken)) {
      throw new UnauthorizedException('Refresh token revoked');
    }

    await this.redis.del(tokenKey);
    await this.redis.srem(`refresh-tokens:${payload.sub}`, payload.tokenId);
    return this.issueTokenPair(user);
  }

  async forgotPassword(dto: ForgotPasswordDto): Promise<{ ok: true }> {
    const user = await this.prisma.user.findUnique({ where: { email: dto.email } });
    if (user === null) {
      return { ok: true };
    }

    const token = randomBytes(16).toString('hex');
    await this.redis.set(`password-reset:${token}`, user.id, 30 * 60);
    await this.sendEmail(dto.email, 'Reset your FrameCut password', `Reset token: ${token}`);
    return { ok: true };
  }

  async resetPassword(dto: ResetPasswordDto): Promise<{ ok: true }> {
    const userId = await this.redis.get(`password-reset:${dto.token}`);
    if (userId === null) {
      throw new BadRequestException('Invalid or expired reset token');
    }

    const passwordHash = await bcrypt.hash(dto.newPassword, 12);
    await this.prisma.user.update({ where: { id: userId }, data: { password: passwordHash } });

    const activeTokens = await this.redis.smembers(`refresh-tokens:${userId}`);
    await Promise.all(activeTokens.map(async (tokenId) => this.redis.del(this.refreshKey(userId, tokenId))));
    await this.redis.del(`refresh-tokens:${userId}`);
    await this.redis.del(`password-reset:${dto.token}`);

    return { ok: true };
  }

  async logout(dto: LogoutDto): Promise<{ ok: true }> {
    const payload = await this.verifyRefreshToken(dto.refreshToken);
    await this.redis.del(this.refreshKey(payload.sub, payload.tokenId));
    await this.redis.srem(`refresh-tokens:${payload.sub}`, payload.tokenId);
    return { ok: true };
  }

  async authenticate(accessToken: string): Promise<{ sub: string; email: string }> {
    const payload = await this.jwtService.verifyAsync<JwtPayload>(accessToken, {
      secret: this.config.jwtAccessSecret,
    });
    return { sub: payload.sub, email: payload.email };
  }

  private async issueTokenPair(user: { id: string; email: string }): Promise<{ accessToken: string; refreshToken: string }> {
    const tokenId = randomBytes(16).toString('hex');
    const accessToken = await this.jwtService.signAsync(
      { sub: user.id, email: user.email, tokenId },
      {
        secret: this.config.jwtAccessSecret,
        expiresIn: this.config.jwtAccessExpires,
      },
    );
    const refreshToken = await this.jwtService.signAsync(
      { sub: user.id, email: user.email, tokenId },
      {
        secret: this.config.jwtRefreshSecret,
        expiresIn: this.config.jwtRefreshExpires,
      },
    );

    const ttlSeconds = this.parseDurationToSeconds(this.config.jwtRefreshExpires);
    await this.redis.set(this.refreshKey(user.id, tokenId), sha256(refreshToken), ttlSeconds);
    await this.redis.sadd(`refresh-tokens:${user.id}`, tokenId);
    return { accessToken, refreshToken };
  }

  private async verifyRefreshToken(refreshToken: string): Promise<JwtPayload> {
    try {
      return await this.jwtService.verifyAsync<JwtPayload>(refreshToken, {
        secret: this.config.jwtRefreshSecret,
      });
    } catch {
      throw new UnauthorizedException('Invalid refresh token');
    }
  }

  private refreshKey(userId: string, tokenId: string): string {
    return `refresh-token:${userId}:${tokenId}`;
  }

  private parseDurationToSeconds(value: string): number {
    const unit = value.at(-1);
    const amount = Number.parseInt(value.slice(0, -1), 10);
    if (Number.isNaN(amount)) {
      throw new Error(`Invalid duration: ${value}`);
    }

    if (unit === 'm') return amount * 60;
    if (unit === 'h') return amount * 60 * 60;
    if (unit === 'd') return amount * 60 * 60 * 24;
    return amount;
  }

  private createTransporter() {
    if (this.config.smtpHost.length === 0) {
      return null;
    }

    return createTransport({
      host: this.config.smtpHost,
      port: this.config.smtpPort,
      auth: this.config.smtpUser.length > 0 ? { user: this.config.smtpUser, pass: this.config.smtpPass } : undefined,
    });
  }

  private async sendEmail(to: string, subject: string, text: string): Promise<void> {
    if (this.transporter === null) {
      return;
    }

    await this.transporter.sendMail({
      from: this.config.smtpFrom,
      to,
      subject,
      text,
    });
  }
}