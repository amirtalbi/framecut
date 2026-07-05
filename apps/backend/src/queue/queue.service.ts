import { Injectable } from '@nestjs/common';
import { Queue } from 'bullmq';
import { appConfig } from '../config/env.js';

@Injectable()
export class TranscodeQueueService {
  private readonly queue: Queue<{ videoId: string }>;

  constructor() {
    const config = appConfig();
    const url = new URL(config.redisUrl);
    this.queue = new Queue('transcode', {
      connection: {
        host: url.hostname,
        port: Number(url.port),
      },
      defaultJobOptions: {
        attempts: 2,
        backoff: { type: 'exponential', delay: 5000 },
        removeOnComplete: 100,
        removeOnFail: 200,
      },
    });
  }

  async enqueueTranscode(videoId: string): Promise<void> {
    await this.queue.add('transcode', { videoId });
  }
}