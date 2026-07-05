import { BadRequestException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { PrismaService } from '../prisma/prisma.service.js';
import { TranscodeQueueService } from '../queue/queue.service.js';
import { StorageService, MIN_CHUNK_SIZE_BYTES } from '../storage/storage.service.js';
import { RedisService } from '../redis/redis.service.js';

function extensionFromFilename(filename: string): string {
  const match = filename.match(/\.[a-zA-Z0-9]+$/u);
  return match === null ? '' : match[0].toLowerCase();
}

function logicalNameFromFilename(filename: string): string {
  return filename
    .trim()
    .toLowerCase()
    .replace(/\.[^.]+$/u, '');
}

@Injectable()
export class VideosService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly storage: StorageService,
    private readonly queue: TranscodeQueueService,
    private readonly redis: RedisService,
  ) {}

  async createUploadUrl(ownerId: string, projectId: string, filename: string) {
    const project = await this.prisma.project.findUnique({ where: { id: projectId } });
    if (project === null) {
      throw new NotFoundException('Project not found');
    }
    if (project.ownerId !== ownerId) {
      throw new ForbiddenException('Not your project');
    }

    const originalName = logicalNameFromFilename(filename);
    const previousVideo = await this.prisma.video.findFirst({
      where: { projectId, originalName },
      orderBy: { version: 'desc' },
    });
    const version = previousVideo === null ? 1 : previousVideo.version + 1;
    const threadId = previousVideo?.threadId ?? randomUUID();

    const video = await this.prisma.video.create({
      data: {
        projectId,
        originalName,
        threadId,
        version,
        minioKey: `${randomUUID()}${extensionFromFilename(filename)}`,
        status: 'PENDING',
      },
    });

    await this.redis.publish(
      'framecut-events',
      JSON.stringify({
        type: 'project:updated',
        room: `project:${projectId}`,
        payload: { projectId },
      }),
    );

    const uploadForm = await this.storage.getUploadForm(video.minioKey);
    return { videoId: video.id, ...uploadForm, version };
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
    if (video.status !== 'PENDING') {
      return { ok: true };
    }

    const storedObject = await this.storage.statObject(video.minioKey).catch(() => null);
    if (storedObject === null) {
      throw new BadRequestException('Uploaded file not found in storage');
    }
    const contentType = String(storedObject.metaData['content-type'] ?? storedObject.metaData['Content-Type'] ?? '');
    if (!contentType.startsWith('video/')) {
      throw new BadRequestException('Invalid uploaded file type');
    }
    if (storedObject.size <= 0) {
      throw new BadRequestException('Invalid uploaded file size');
    }

    await this.prisma.video.update({
      where: { id: video.id },
      data: { status: 'TRANSCODING' },
    });

    await this.queue.enqueueTranscode(video.id);

    await this.redis.publish(
      'framecut-events',
      JSON.stringify({
        type: 'project:updated',
        room: `project:${video.projectId}`,
        payload: { projectId: video.projectId },
      }),
    );

    return { ok: true };
  }

  async initChunkedUpload(
    ownerId: string,
    videoId: string,
    totalChunks: number,
    chunkSizeBytes: number,
    contentType: string,
  ) {
    const video = await this.prisma.video.findUnique({ where: { id: videoId }, include: { project: true } });
    if (video === null) {
      throw new NotFoundException('Video not found');
    }
    if (video.project.ownerId !== ownerId) {
      throw new ForbiddenException('Not your video');
    }
    if (video.status !== 'PENDING') {
      throw new BadRequestException('Video is not pending upload');
    }
    if (!contentType.startsWith('video/')) {
      throw new BadRequestException('Invalid content type');
    }

    await this.redis.set(
      `upload-session:${videoId}`,
      JSON.stringify({ totalChunks, chunkSizeBytes, contentType }),
      24 * 60 * 60,
    );

    return { ok: true };
  }

  async getChunksStatus(ownerId: string, videoId: string) {
    const video = await this.prisma.video.findUnique({ where: { id: videoId }, include: { project: true } });
    if (video === null) {
      throw new NotFoundException('Video not found');
    }
    if (video.project.ownerId !== ownerId) {
      throw new ForbiddenException('Not your video');
    }

    const uploadedIndexes = await this.redis.smembers(`upload-chunks:${videoId}`);
    return { uploadedIndexes: uploadedIndexes.map((value) => Number(value)) };
  }

  async uploadChunk(ownerId: string, videoId: string, index: number, body: Buffer): Promise<{ ok: true }> {
    const video = await this.prisma.video.findUnique({ where: { id: videoId }, include: { project: true } });
    if (video === null) {
      throw new NotFoundException('Video not found');
    }
    if (video.project.ownerId !== ownerId) {
      throw new ForbiddenException('Not your video');
    }
    if (video.status !== 'PENDING') {
      throw new BadRequestException('Video is not pending upload');
    }

    const sessionRaw = await this.redis.get(`upload-session:${videoId}`);
    if (sessionRaw === null) {
      throw new BadRequestException('No upload session, call chunks/init first');
    }
    const session = JSON.parse(sessionRaw) as {
      totalChunks: number;
      chunkSizeBytes: number;
      contentType: string;
    };

    if (index < 0 || index >= session.totalChunks) {
      throw new BadRequestException('Chunk index out of range');
    }
    if (!Buffer.isBuffer(body) || body.length === 0) {
      throw new BadRequestException('Empty chunk body');
    }

    const isLastChunk = index === session.totalChunks - 1;
    if (!isLastChunk && body.length < MIN_CHUNK_SIZE_BYTES) {
      throw new BadRequestException(`Non-final chunks must be at least ${MIN_CHUNK_SIZE_BYTES} bytes`);
    }

    await this.storage.uploadPart(video.minioKey, index, body, session.contentType);
    await this.redis.sadd(`upload-chunks:${videoId}`, String(index));

    return { ok: true };
  }

  async completeChunkedUpload(ownerId: string, videoId: string) {
    const video = await this.prisma.video.findUnique({ where: { id: videoId }, include: { project: true } });
    if (video === null) {
      throw new NotFoundException('Video not found');
    }
    if (video.project.ownerId !== ownerId) {
      throw new ForbiddenException('Not your video');
    }
    if (video.status !== 'PENDING') {
      return { ok: true };
    }

    const sessionRaw = await this.redis.get(`upload-session:${videoId}`);
    if (sessionRaw === null) {
      throw new BadRequestException('No upload session, call chunks/init first');
    }
    const session = JSON.parse(sessionRaw) as {
      totalChunks: number;
      chunkSizeBytes: number;
      contentType: string;
    };

    const uploadedIndexes = await this.redis.smembers(`upload-chunks:${videoId}`);
    if (uploadedIndexes.length !== session.totalChunks) {
      throw new BadRequestException(
        `Missing chunks: ${uploadedIndexes.length}/${session.totalChunks} uploaded`,
      );
    }

    await this.storage.composeParts(video.minioKey, session.totalChunks, session.contentType);
    await this.storage.removeParts(video.minioKey, session.totalChunks);
    await this.redis.del(`upload-session:${videoId}`);
    await this.redis.del(`upload-chunks:${videoId}`);

    await this.prisma.video.update({ where: { id: video.id }, data: { status: 'TRANSCODING' } });
    await this.queue.enqueueTranscode(video.id);

    await this.redis.publish(
      'framecut-events',
      JSON.stringify({
        type: 'project:updated',
        room: `project:${video.projectId}`,
        payload: { projectId: video.projectId },
      }),
    );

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

    return {
      ...video,
      commentCount: video.comments.length,
    };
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
    await this.redis.publish(
      'framecut-events',
      JSON.stringify({
        type: 'project:updated',
        room: `project:${video.projectId}`,
        payload: { projectId: video.projectId },
      }),
    );
    return { ok: true };
  }
}