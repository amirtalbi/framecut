import { BadRequestException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { PrismaService } from '../prisma/prisma.service.js';
import { TranscodeQueueService } from '../queue/queue.service.js';
import { StorageService } from '../storage/storage.service.js';

function extensionFromFilename(filename: string): string {
  const match = filename.match(/\.[a-zA-Z0-9]+$/u);
  return match === null ? '' : match[0].toLowerCase();
}

@Injectable()
export class VideosService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly storage: StorageService,
    private readonly queue: TranscodeQueueService,
  ) {}

  async createUploadUrl(ownerId: string, projectId: string, filename: string) {
    const project = await this.prisma.project.findUnique({ where: { id: projectId } });
    if (project === null) {
      throw new NotFoundException('Project not found');
    }
    if (project.ownerId !== ownerId) {
      throw new ForbiddenException('Not your project');
    }

    const video = await this.prisma.video.create({
      data: {
        projectId,
        minioKey: `${randomUUID()}${extensionFromFilename(filename)}`,
        status: 'PENDING',
      },
    });

    const uploadUrl = await this.storage.getUploadUrl(video.minioKey);
    return { videoId: video.id, uploadUrl };
  }

  async confirmUpload(ownerId: string, videoId: string) {
    const video = await this.prisma.video.findUnique({
      where: { id: videoId },
      include: { project: true },
    });
    if (video === null) {
      throw new NotFoundException('Video not found');
    }
    if (video.project.ownerId !== ownerId) {
      throw new ForbiddenException('Not your video');
    }

    const exists = await this.storage.objectExists(video.minioKey);
    if (!exists) {
      throw new BadRequestException('Uploaded file not found in storage');
    }

    await this.prisma.video.update({
      where: { id: video.id },
      data: { status: 'TRANSCODING' },
    });

    await this.queue.enqueueTranscode(video.id);

    return { ok: true };
  }

  async get(ownerId: string, videoId: string) {
    const video = await this.prisma.video.findUnique({
      where: { id: videoId },
      include: { project: true, comments: true, shareLinks: true },
    });
    if (video === null) {
      throw new NotFoundException('Video not found');
    }
    if (video.project.ownerId !== ownerId) {
      throw new ForbiddenException('Not your video');
    }

    return video;
  }

  async delete(ownerId: string, videoId: string) {
    const video = await this.prisma.video.findUnique({ where: { id: videoId }, include: { project: true } });
    if (video === null) {
      throw new NotFoundException('Video not found');
    }
    if (video.project.ownerId !== ownerId) {
      throw new ForbiddenException('Not your video');
    }

    await this.prisma.$transaction([
      this.prisma.comment.deleteMany({ where: { videoId } }),
      this.prisma.shareLink.deleteMany({ where: { videoId } }),
      this.prisma.video.delete({ where: { id: videoId } }),
    ]);

    await this.storage.deleteObject(video.minioKey);
    return { ok: true };
  }
}