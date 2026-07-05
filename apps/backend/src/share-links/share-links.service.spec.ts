import { describe, expect, it, vi } from 'vitest';
import { BadRequestException, ForbiddenException, NotFoundException } from '@nestjs/common';
import { ShareLinksService } from './share-links.service.js';

function buildPrismaMock(overrides: {
  video?: unknown;
  shareLink?: unknown;
  create?: unknown;
  update?: unknown;
}) {
  return {
    video: {
      findUnique: vi.fn().mockResolvedValue(overrides.video ?? null),
    },
    shareLink: {
      findUnique: vi.fn().mockResolvedValue(overrides.shareLink ?? null),
      create: vi.fn().mockResolvedValue(overrides.create ?? {}),
      update: vi.fn().mockResolvedValue(overrides.update ?? {}),
    },
  };
}

function buildStorageMock() {
  return { getDownloadUrl: vi.fn().mockResolvedValue('https://minio.local/signed-url') };
}

describe('ShareLinksService.create', () => {
  it('rejects creation on a video owned by another user', async () => {
    const prisma = buildPrismaMock({ video: { id: 'v1', project: { ownerId: 'owner-a' } } });
    const service = new ShareLinksService(prisma as never, buildStorageMock() as never);

    await expect(service.create('owner-b', 'v1', 'VIEW')).rejects.toBeInstanceOf(ForbiddenException);
  });

  it('rejects a past expiration date', async () => {
    const prisma = buildPrismaMock({ video: { id: 'v1', project: { ownerId: 'owner-a' } } });
    const service = new ShareLinksService(prisma as never, buildStorageMock() as never);

    await expect(
      service.create('owner-a', 'v1', 'COMMENT', new Date(Date.now() - 60_000).toISOString()),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it('rejects a malformed expiration date', async () => {
    const prisma = buildPrismaMock({ video: { id: 'v1', project: { ownerId: 'owner-a' } } });
    const service = new ShareLinksService(prisma as never, buildStorageMock() as never);

    await expect(service.create('owner-a', 'v1', 'COMMENT', 'not-a-date')).rejects.toBeInstanceOf(
      BadRequestException,
    );
  });

  it('creates a link with a valid future expiration date', async () => {
    const prisma = buildPrismaMock({
      video: { id: 'v1', project: { ownerId: 'owner-a' } },
      create: { id: 'link-1', token: 'abc' },
    });
    const service = new ShareLinksService(prisma as never, buildStorageMock() as never);

    const result = await service.create(
      'owner-a',
      'v1',
      'VIEW',
      new Date(Date.now() + 3600_000).toISOString(),
    );
    expect(result).toEqual({ id: 'link-1', token: 'abc' });
  });
});

describe('ShareLinksService.getPublic', () => {
  it('rejects a revoked link', async () => {
    const prisma = buildPrismaMock({
      shareLink: { revoked: true, expiresAt: null, video: { id: 'v1', minioKey: 'key' } },
    });
    const service = new ShareLinksService(prisma as never, buildStorageMock() as never);

    await expect(service.getPublic('token')).rejects.toBeInstanceOf(NotFoundException);
  });

  it('rejects an expired link', async () => {
    const prisma = buildPrismaMock({
      shareLink: {
        revoked: false,
        expiresAt: new Date(Date.now() - 1000),
        video: { id: 'v1', minioKey: 'key' },
      },
    });
    const service = new ShareLinksService(prisma as never, buildStorageMock() as never);

    await expect(service.getPublic('token')).rejects.toBeInstanceOf(NotFoundException);
  });

  it('returns playback info for a valid link', async () => {
    const prisma = buildPrismaMock({
      shareLink: {
        revoked: false,
        expiresAt: null,
        video: { id: 'v1', projectId: 'p1', status: 'READY', durationMs: 1000, minioKey: 'key' },
      },
    });
    const storage = buildStorageMock();
    const service = new ShareLinksService(prisma as never, storage as never);

    const result = await service.getPublic('token');
    expect(result.video.playbackUrl).toEqual('https://minio.local/signed-url');
    expect(storage.getDownloadUrl).toHaveBeenCalledWith('key');
  });
});

describe('ShareLinksService.revoke', () => {
  it('rejects revocation by a non-owner', async () => {
    const prisma = buildPrismaMock({
      shareLink: { id: 'link-1', video: { project: { ownerId: 'owner-a' } } },
    });
    const service = new ShareLinksService(prisma as never, buildStorageMock() as never);

    await expect(service.revoke('owner-b', 'link-1')).rejects.toBeInstanceOf(ForbiddenException);
  });
});
