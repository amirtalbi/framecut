import { Global, Module } from '@nestjs/common';
import { TranscodeQueueService } from './queue.service.js';

@Global()
@Module({
  providers: [TranscodeQueueService],
  exports: [TranscodeQueueService],
})
export class QueueModule {}