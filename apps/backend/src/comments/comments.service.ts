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
    const video = await this.ensureVideoAccess(ownerId, videoId, shareToken, false);

    return this.prisma.comment.findMany({
      where: { threadId: video.threadId },
      orderBy: { createdAt: 'asc' },
    });
  }

  async create(ownerId: string | null, videoId: string, shareToken: string | null, dto: CreateCommentInput) {
    const video = await this.ensureVideoAccess(ownerId, videoId, shareToken, true);

    const comment = await this.prisma.comment.create({
      data: {
        videoId,
        threadId: video.threadId,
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

  private async ensureVideoAccess(
    ownerId: string | null,
    videoId: string,
    shareToken: string | null,
    requiresCommentPermission: boolean,
  ) {
    const video = await this.prisma.video.findUnique({ where: { id: videoId }, include: { project: true } });
    if (video === null) {
      throw new NotFoundException('Video not found');
    }

    if (ownerId !== null) {
      if (video.project.ownerId !== ownerId) {
        throw new ForbiddenException('Not your video');
      }
      return video;
    }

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
    if (requiresCommentPermission && link.permissions !== 'COMMENT') {
      throw new ForbiddenException('Comment permission required');
    }

    return video;
  }
}