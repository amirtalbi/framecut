import 'reflect-metadata';
import { Worker } from 'bullmq';
import { randomUUID } from 'node:crypto';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { spawn } from 'node:child_process';
import { PrismaClient } from '@prisma/client';
import { Redis as IORedis } from 'ioredis';
import { appConfig } from './config/env.js';
import { StorageService } from './storage/storage.service.js';

interface TranscodeJob {
  videoId: string;
}

async function runCommand(command: string, args: string[]): Promise<void> {
  await new Promise<void>((resolve, reject) => {
    const child = spawn(command, args, { stdio: 'inherit' });
    child.on('close', (code) => {
      if (code === 0) {
        resolve();
        return;
      }

      reject(new Error(`${command} exited with code ${code ?? 'unknown'}`));
    });
  });
}

async function processTranscode(
  videoId: string,
  prisma: PrismaClient,
  storage: StorageService,
  redis: IORedis,
): Promise<void> {
  const video = await prisma.video.findUnique({ where: { id: videoId }, include: { project: true } });
  if (video === null) {
    throw new Error('Video not found');
  }

  const workspace = await mkdtemp(join(tmpdir(), 'framecut-'));
  const inputPath = join(workspace, `${randomUUID()}.input`);
  const previewPath = join(workspace, 'preview.mp4');
  const thumbnailPath = join(workspace, 'thumbnail.jpg');

  try {
    const downloadUrl = await storage.getDownloadUrl(video.minioKey, 900);
    const response = await fetch(downloadUrl);
    if (!response.ok || response.body === null) {
      throw new Error('Unable to download source video');
    }

    const buffer = Buffer.from(await response.arrayBuffer());
    await writeFile(inputPath, buffer);

    await runCommand('ffmpeg', [
      '-y',
      '-i',
      inputPath,
      '-vf',
      'scale=-2:720',
      '-c:v',
      'libx264',
      '-preset',
      'fast',
      '-crf',
      '23',
      '-movflags',
      '+faststart',
      '-c:a',
      'aac',
      '-b:a',
      '128k',
      previewPath,
    ]);

    await runCommand('ffmpeg', [
      '-y',
      '-i',
      inputPath,
      '-vf',
      'thumbnail,scale=640:-1',
      '-frames:v',
      '1',
      thumbnailPath,
    ]);

    const previewKey = `${video.minioKey}.preview.mp4`;
    const thumbnailKey = `${video.minioKey}.thumbnail.jpg`;
    await storage.uploadFile(previewKey, previewPath, 'video/mp4');
    await storage.uploadFile(thumbnailKey, thumbnailPath, 'image/jpeg');

    await prisma.video.update({
      where: { id: videoId },
      data: {
        status: 'READY',
        previewKey,
        thumbKey: thumbnailKey,
      },
    });

    await redis.publish(
      'framecut-events',
      JSON.stringify({
        type: 'video:ready',
        room: `project:${video.projectId}`,
        payload: { videoId },
      }),
    );
  } finally {
    await rm(workspace, { force: true, recursive: true });
  }
}

async function handleFailure(
  videoId: string,
  error: Error,
  prisma: PrismaClient,
  redis: IORedis,
): Promise<void> {
  await prisma.video.update({ where: { id: videoId }, data: { status: 'FAILED' } });
  const failedVideo = await prisma.video.findUnique({ where: { id: videoId } });
  await redis.publish(
    'framecut-events',
    JSON.stringify({
      type: 'video:failed',
      room: `project:${failedVideo?.projectId ?? videoId}`,
      payload: { videoId, reason: error.message },
    }),
  );
  console.error(error);
}

async function purgeExpiredVideos(prisma: PrismaClient, storage: StorageService): Promise<void> {
  const config = appConfig();
  const cutoff = new Date(Date.now() - config.retentionDays * 24 * 60 * 60 * 1000);

  const candidates = await prisma.video.findMany({
    where: {
      status: 'READY',
      updatedAt: { lt: cutoff },
    },
    include: { shareLinks: true },
  });

  interface ShareLinkLike {
    revoked: boolean;
    expiresAt: Date | null;
  }
  interface VideoLike {
    id: string;
    minioKey: string;
    previewKey: string | null;
    thumbKey: string | null;
    shareLinks: ShareLinkLike[];
  }

  const eligible = (candidates as VideoLike[]).filter((video) =>
    video.shareLinks.every(
      (link) => link.revoked || (link.expiresAt !== null && link.expiresAt.getTime() < Date.now()),
    ),
  );

  for (const video of eligible) {
    await prisma.$transaction([
      prisma.comment.deleteMany({ where: { videoId: video.id } }),
      prisma.shareLink.deleteMany({ where: { videoId: video.id } }),
      prisma.video.delete({ where: { id: video.id } }),
    ]);

    await storage.deleteObject(video.minioKey);
    if (video.previewKey !== null) {
      await storage.deleteObject(video.previewKey);
    }
    if (video.thumbKey !== null) {
      await storage.deleteObject(video.thumbKey);
    }
  }

  console.error(`[retention] purged ${eligible.length} video(s) older than ${config.retentionDays}d`);
}

async function bootstrap(): Promise<void> {
  const config = appConfig();
  const connection = { host: new URL(config.redisUrl).hostname, port: Number(new URL(config.redisUrl).port) };

  const prisma = new PrismaClient();
  const storage = new StorageService();
  const redis = new IORedis(config.redisUrl);

  const transcodeWorker = new Worker<TranscodeJob>(
    'transcode',
    async (job) => {
      await processTranscode(job.data.videoId, prisma, storage, redis);
    },
    { connection },
  );

  transcodeWorker.on('failed', async (job, error) => {
    if (job === undefined) {
      return;
    }

    await handleFailure(job.data.videoId, error, prisma, redis);
  });

  const retentionWorker = new Worker(
    'retention',
    async () => {
      await purgeExpiredVideos(prisma, storage);
    },
    { connection },
  );

  retentionWorker.on('failed', (_job, error) => {
    console.error('[retention] purge failed', error);
  });

  const shutdown = async (): Promise<void> => {
    await transcodeWorker.close();
    await retentionWorker.close();
    await redis.quit();
    await prisma.$disconnect();
    process.exit(0);
  };

  process.on('SIGTERM', () => void shutdown());
  process.on('SIGINT', () => void shutdown());
}

bootstrap().catch((error: Error) => {
  console.error(error);
  process.exitCode = 1;
});
