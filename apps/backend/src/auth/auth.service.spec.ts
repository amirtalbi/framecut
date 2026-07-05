import { describe, expect, it, vi, beforeEach } from 'vitest';
import { JwtService } from '@nestjs/jwt';
import { BadRequestException, UnauthorizedException } from '@nestjs/common';
import { AuthService } from './auth.service.js';

process.env['JWT_ACCESS_SECRET'] = 'test-access-secret-32-characters-min';
process.env['JWT_REFRESH_SECRET'] = 'test-refresh-secret-32-characters-min';
process.env['DATABASE_URL'] = 'postgresql://test:test@localhost:5432/test';
process.env['MINIO_ENDPOINT'] = 'localhost';
process.env['MINIO_ACCESS_KEY'] = 'test';
process.env['MINIO_SECRET_KEY'] = 'test';

function buildPrismaMock(overrides: { user?: unknown } = {}) {
  return {
    user: {
      findUnique: vi.fn().mockResolvedValue(overrides.user ?? null),
      create: vi.fn().mockImplementation(({ data }: { data: Record<string, unknown> }) =>
        Promise.resolve({ id: 'user-1', ...data }),
      ),
      update: vi.fn().mockResolvedValue({}),
    },
  };
}

function buildRedisMock() {
  const store = new Map<string, string>();
  const sets = new Map<string, Set<string>>();
  return {
    get: vi.fn(async (key: string) => store.get(key) ?? null),
    set: vi.fn(async (key: string, value: string, ttlSeconds?: number) => {
      void ttlSeconds;
      store.set(key, value);
    }),
    del: vi.fn(async (key: string) => {
      store.delete(key);
    }),
    sadd: vi.fn(async (key: string, value: string) => {
      const set = sets.get(key) ?? new Set<string>();
      set.add(value);
      sets.set(key, set);
    }),
    srem: vi.fn(async (key: string, value: string) => {
      sets.get(key)?.delete(value);
    }),
    smembers: vi.fn(async (key: string) => Array.from(sets.get(key) ?? [])),
    __store: store,
  };
}

describe('AuthService', () => {
  let jwtService: JwtService;

  beforeEach(() => {
    jwtService = new JwtService();
  });

  it('rejects signup with an already registered email', async () => {
    const prisma = buildPrismaMock({ user: { id: 'existing', email: 'a@a.com' } });
    const redis = buildRedisMock();
    const service = new AuthService(prisma as never, redis as never, jwtService);

    await expect(
      service.signup({ email: 'a@a.com', password: 'password1234' }),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it('rejects login for unverified account', async () => {
    const prisma = buildPrismaMock({
      user: { id: 'u1', email: 'a@a.com', password: 'hash', isVerified: false },
    });
    const redis = buildRedisMock();
    const service = new AuthService(prisma as never, redis as never, jwtService);

    await expect(service.login({ email: 'a@a.com', password: 'whatever' })).rejects.toBeInstanceOf(
      UnauthorizedException,
    );
  });

  it('rejects login with wrong password', async () => {
    const bcrypt = await import('bcryptjs');
    const passwordHash = await bcrypt.hash('correct-password', 12);
    const prisma = buildPrismaMock({
      user: { id: 'u1', email: 'a@a.com', password: passwordHash, isVerified: true },
    });
    const redis = buildRedisMock();
    const service = new AuthService(prisma as never, redis as never, jwtService);

    await expect(service.login({ email: 'a@a.com', password: 'wrong-password' })).rejects.toBeInstanceOf(
      UnauthorizedException,
    );
  });

  it('issues a token pair on successful login and rotates refresh token on refresh', async () => {
    const bcrypt = await import('bcryptjs');
    const passwordHash = await bcrypt.hash('correct-password', 12);
    const user = { id: 'u1', email: 'a@a.com', password: passwordHash, isVerified: true };
    const prisma = buildPrismaMock({ user });
    const redis = buildRedisMock();
    const service = new AuthService(prisma as never, redis as never, jwtService);

    const tokens = await service.login({ email: 'a@a.com', password: 'correct-password' });
    expect(tokens.accessToken).toBeTruthy();
    expect(tokens.refreshToken).toBeTruthy();

    const rotated = await service.refresh({ refreshToken: tokens.refreshToken });
    expect(rotated.refreshToken).not.toEqual(tokens.refreshToken);

    // L'ancien refresh token, une fois consommé, doit être rejeté (rotation stricte)
    await expect(service.refresh({ refreshToken: tokens.refreshToken })).rejects.toBeInstanceOf(
      UnauthorizedException,
    );
  });

  it('invalidates all active refresh tokens on password reset', async () => {
    const bcrypt = await import('bcryptjs');
    const passwordHash = await bcrypt.hash('correct-password', 12);
    const user = { id: 'u1', email: 'a@a.com', password: passwordHash, isVerified: true };
    const prisma = buildPrismaMock({ user });
    const redis = buildRedisMock();
    const service = new AuthService(prisma as never, redis as never, jwtService);

    const tokens = await service.login({ email: 'a@a.com', password: 'correct-password' });
    await redis.set('password-reset:reset-token-1', 'u1', 1800);

    await service.resetPassword({ token: 'reset-token-1', newPassword: 'new-password-1234' });

    await expect(service.refresh({ refreshToken: tokens.refreshToken })).rejects.toBeInstanceOf(
      UnauthorizedException,
    );
  });
});
