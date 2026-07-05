import { ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';
import { RedisService } from '../redis/redis.service.js';

interface CreateCommentInput {
  timecodeMs: number;
  content: string;
  authorName: string;
}

@Injectable()
export class CommentsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly redis: RedisService,
  ) {}

  async list(ownerId: string | null, videoId: string, shareToken: string | null) {
    if (ownerId !== null) {
      await this.ensureOwnVideo(ownerId, videoId);
    } else {
      await this.ensureShareToken(videoId, shareToken);
    }

    return this.prisma.comment.findMany({
      where: { videoId },
      orderBy: { createdAt: 'asc' },
    });
  }

  async create(ownerId: string | null, videoId: string, shareToken: string | null, dto: CreateCommentInput) {
    if (ownerId !== null) {
      await this.ensureOwnVideo(ownerId, videoId);
    } else {
      await this.ensureShareToken(videoId, shareToken);
    }

    const comment = await this.prisma.comment.create({
      data: {
        videoId,
        timecodeMs: dto.timecodeMs,
        content: dto.content,
        authorName: dto.authorName,
      },
    });

    await this.redis.publish(
      'framecut-events',
      JSON.stringify({
        type: 'comment:new',
        room: `video:${videoId}`,
        payload: comment,
      }),
    );

    return comment;
  }

  async resolve(ownerId: string, commentId: string) {
    const comment = await this.prisma.comment.findUnique({ include: { video: { include: { project: true } } }, where: { id: commentId } });
    if (comment === null) {
      throw new NotFoundException('Comment not found');
    }
    if (comment.video.project.ownerId !== ownerId) {
      throw new ForbiddenException('Not your comment');
    }

    const updated = await this.prisma.comment.update({ where: { id: commentId }, data: { resolved: true } });
    await this.redis.publish(
      'framecut-events',
      JSON.stringify({
        type: 'comment:resolved',
        room: `video:${comment.videoId}`,
        payload: { commentId },
      }),
    );

    return updated;
  }

  private async ensureOwnVideo(ownerId: string, videoId: string): Promise<void> {
    const video = await this.prisma.video.findUnique({ where: { id: videoId }, include: { project: true } });
    if (video === null) {
      throw new NotFoundException('Video not found');
    }
    if (video.project.ownerId !== ownerId) {
      throw new ForbiddenException('Not your video');
    }
  }

  private async ensureShareToken(videoId: string, shareToken: string | null): Promise<void> {
    if (shareToken === null) {
      throw new ForbiddenException('Share token required');
    }

    const link = await this.prisma.shareLink.findUnique({ where: { token: shareToken } });
    if (link === null || link.videoId !== videoId || link.revoked) {
      throw new ForbiddenException('Invalid share token');
    }
    if (link.expiresAt !== null && link.expiresAt.getTime() < Date.now()) {
      throw new ForbiddenException('Share token expired');
    }
  }
}