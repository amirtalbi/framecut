import { describe, expect, it, vi } from 'vitest';
import { ForbiddenException } from '@nestjs/common';
import { CommentsService } from './comments.service.js';

function buildPrismaMock(overrides: {
  video?: unknown;
  shareLink?: unknown;
  commentCreate?: unknown;
}) {
  return {
    video: {
      findUnique: vi.fn().mockResolvedValue(overrides.video ?? null),
    },
    shareLink: {
      findUnique: vi.fn().mockResolvedValue(overrides.shareLink ?? null),
    },
    comment: {
      create: vi.fn().mockResolvedValue(overrides.commentCreate ?? {}),
      findMany: vi.fn().mockResolvedValue([]),
    },
  };
}

function buildRedisMock() {
  return { publish: vi.fn().mockResolvedValue(1) };
}

describe('CommentsService.create — share link permission enforcement', () => {
  it('rejects comment creation on a VIEW-only share link', async () => {
    const prisma = buildPrismaMock({
      video: { id: 'video-1', project: { ownerId: 'owner-1' } },
      shareLink: {
        videoId: 'video-1',
        revoked: false,
        expiresAt: null,
        permissions: 'VIEW',
      },
    });
    const redis = buildRedisMock();
    const service = new CommentsService(prisma as never, redis as never);

    await expect(
      service.create(null, 'video-1', 'token-view-only', {
        timecodeMs: 0,
        content: 'test',
        authorName: 'tester',
      }),
    ).rejects.toBeInstanceOf(ForbiddenException);

    expect(prisma.comment.create).not.toHaveBeenCalled();
  });

  it('allows comment creation on a COMMENT share link', async () => {
    const prisma = buildPrismaMock({
      video: { id: 'video-1', threadId: 'thread-1', project: { ownerId: 'owner-1' } },
      shareLink: {
        videoId: 'video-1',
        revoked: false,
        expiresAt: null,
        permissions: 'COMMENT',
      },
      commentCreate: { id: 'comment-1' },
    });
    const redis = buildRedisMock();
    const service = new CommentsService(prisma as never, redis as never);

    const result = await service.create(null, 'video-1', 'token-comment', {
      timecodeMs: 0,
      content: 'test',
      authorName: 'tester',
    });

    expect(result).toEqual({ id: 'comment-1' });
    expect(prisma.comment.create).toHaveBeenCalledOnce();
  });

  it('rejects when share token is missing entirely', async () => {
    const prisma = buildPrismaMock({ video: { id: 'video-1', project: { ownerId: 'owner-1' } } });
    const redis = buildRedisMock();
    const service = new CommentsService(prisma as never, redis as never);

    await expect(
      service.create(null, 'video-1', null, {
        timecodeMs: 0,
        content: 'test',
        authorName: 'tester',
      }),
    ).rejects.toBeInstanceOf(ForbiddenException);
  });
});
