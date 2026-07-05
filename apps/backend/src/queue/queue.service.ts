import { Injectable, OnModuleInit } from '@nestjs/common';
import { Queue } from 'bullmq';
import { appConfig } from '../config/env.js';

@Injectable()
export class TranscodeQueueService implements OnModuleInit {
  private readonly queue: Queue<{ videoId: string }>;
  private readonly retentionQueue: Queue<Record<string, never>>;

  constructor() {
    const config = appConfig();
    const url = new URL(config.redisUrl);
    const connection = { host: url.hostname, port: Number(url.port) };

    this.queue = new Queue('transcode', {
      connection,
      defaultJobOptions: {
        attempts: 2,
        backoff: { type: 'exponential', delay: 5000 },
        removeOnComplete: 100,
        removeOnFail: 200,
      },
    });

    this.retentionQueue = new Queue('retention', { connection });
  }

  async onModuleInit(): Promise<void> {
    // Purge quotidienne 03h00, jobId fixe = idempotent au redémarrage
    await this.retentionQueue.add(
      'purge-expired-videos',
      {},
      {
        jobId: 'retention-daily',
        repeat: { pattern: '0 3 * * *' },
        removeOnComplete: 10,
        removeOnFail: 10,
      },
    );
  }

  async enqueueTranscode(videoId: string): Promise<void> {
    await this.queue.add('transcode', { videoId });
  }
}