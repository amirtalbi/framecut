import { BadRequestException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { randomBytes } from 'node:crypto';
import { PrismaService } from '../prisma/prisma.service.js';
import { StorageService } from '../storage/storage.service.js';

@Injectable()
export class ShareLinksService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly storage: StorageService,
  ) {}

  async create(ownerId: string, videoId: string, permissions: 'VIEW' | 'COMMENT', expiresAt?: string) {
    const video = await this.prisma.video.findUnique({ where: { id: videoId }, include: { project: true } });
    if (video === null) {
      throw new NotFoundException('Video not found');
    }
    if (video.project.ownerId !== ownerId) {
      throw new ForbiddenException('Not your video');
    }

    const expiresAtDate = expiresAt === undefined ? null : new Date(expiresAt);
    if (expiresAtDate !== null && Number.isNaN(expiresAtDate.getTime())) {
      throw new BadRequestException('Invalid expiration date');
    }
    if (expiresAtDate !== null && expiresAtDate.getTime() <= Date.now()) {
      throw new BadRequestException('Expiration date must be in the future');
    }

    return this.prisma.shareLink.create({
      data: {
        videoId,
        token: randomBytes(24).toString('hex'),
        permissions,
        expiresAt: expiresAtDate,
      },
    });
  }

  async getPublic(token: string) {
    const link = await this.prisma.shareLink.findUnique({ where: { token }, include: { video: true } });
    if (link === null || link.revoked) {
      throw new NotFoundException('Share link not found');
    }
    if (link.expiresAt !== null && link.expiresAt.getTime() < Date.now()) {
      throw new NotFoundException('Share link expired');
    }

    return {
      link,
      video: {
        id: link.video.id,
        projectId: link.video.projectId,
        status: link.video.status,
        durationMs: link.video.durationMs,
        playbackUrl: await this.storage.getDownloadUrl(link.video.minioKey),
      },
    };
  }

  async revoke(ownerId: string, shareLinkId: string) {
    const link = await this.prisma.shareLink.findUnique({ where: { id: shareLinkId }, include: { video: { include: { project: true } } } });
    if (link === null) {
      throw new NotFoundException('Share link not found');
    }
    if (link.video.project.ownerId !== ownerId) {
      throw new ForbiddenException('Not your share link');
    }

    await this.prisma.shareLink.update({ where: { id: shareLinkId }, data: { revoked: true } });
    return { ok: true };
  }
}