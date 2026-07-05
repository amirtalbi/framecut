import { Module } from '@nestjs/common';
import { FrameCutGateway } from './framecut.gateway.js';
import { AuthModule } from '../auth/auth.module.js';
import { PrismaModule } from '../prisma/prisma.module.js';
import { ShareLinksModule } from '../share-links/share-links.module.js';

@Module({
  imports: [AuthModule, PrismaModule, ShareLinksModule],
  providers: [FrameCutGateway],
  exports: [FrameCutGateway],
})
export class GatewayModule {}