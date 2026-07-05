import { Module } from '@nestjs/common';
import { FrameCutGateway } from './framecut.gateway.js';
import { AuthModule } from '../auth/auth.module.js';
import { ShareLinksModule } from '../share-links/share-links.module.js';

@Module({
  imports: [AuthModule, ShareLinksModule],
  providers: [FrameCutGateway],
})
export class GatewayModule {}