import { Injectable, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { WebSocketGateway, WebSocketServer } from '@nestjs/websockets';
import { JwtService } from '@nestjs/jwt';
import { Server, Socket } from 'socket.io';
import { appConfig } from '../config/env.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { ShareLinksService } from '../share-links/share-links.service.js';
import { RedisService } from '../redis/redis.service.js';

interface JwtPayload {
  sub: string;
  email: string;
  tokenId: string;
}

@Injectable()
@WebSocketGateway({
  cors: { origin: appConfig().frontendUrl, credentials: true },
  namespace: '/framecut',
})
export class FrameCutGateway implements OnModuleInit, OnModuleDestroy {
  private readonly config = appConfig();
  private subscriber: ReturnType<RedisService['createDuplicate']> | null = null;

  constructor(
    private readonly shareLinksService: ShareLinksService,
    private readonly jwtService: JwtService,
    private readonly prisma: PrismaService,
    private readonly redis: RedisService,
  ) {}

  @WebSocketServer()
  server!: Server;

  async onModuleInit(): Promise<void> {
    this.subscriber = this.redis.createDuplicate();
    await this.subscriber.connect();
    this.subscriber.on('message', (_channel: string, message: string) => {
      void this.handleEvent(message);
    });
    await this.subscriber.subscribe('framecut-events');
  }

  async onModuleDestroy(): Promise<void> {
    await this.subscriber?.quit();
  }

  async handleConnection(client: Socket): Promise<void> {
    const ip = this.extractIp(client);
    const withinLimit = await this.checkConnectionRateLimit(ip);
    if (!withinLimit) {
      client.disconnect();
      return;
    }

    try {
      const jwtToken = client.handshake.auth.token as string | undefined;
      const shareToken = client.handshake.auth.shareToken as string | undefined;

      if (jwtToken !== undefined) {
        const payload = await this.jwtService.verifyAsync<JwtPayload>(jwtToken, {
          secret: this.config.jwtAccessSecret,
        });
        await client.join(`user:${payload.sub}`);
        const projects = await this.prisma.project.findMany({
          where: { ownerId: payload.sub },
          select: { id: true },
        });
        await Promise.all(projects.map(async (project: { id: string }) => client.join(`project:${project.id}`)));
        return;
      }

      if (shareToken !== undefined) {
        const link = await this.shareLinksService.getPublic(shareToken);
        await client.join(`video:${link.video.id}`);
        await client.join(`project:${link.video.projectId}`);
        return;
      }

      client.disconnect();
    } catch {
      client.disconnect();
    }
  }

  private extractIp(client: Socket): string {
    const forwarded = client.handshake.headers['x-forwarded-for'];
    if (typeof forwarded === 'string' && forwarded.length > 0) {
      return forwarded.split(',')[0]?.trim() ?? client.handshake.address;
    }
    return client.handshake.address;
  }

  private async checkConnectionRateLimit(ip: string): Promise<boolean> {
    const maxConnectionsPerWindow = 60;
    const windowSeconds = 60;
    const count = await this.redis.incrWithExpiry(`ws-conn-rate:${ip}`, windowSeconds);
    return count <= maxConnectionsPerWindow;
  }

  emitVideoReady(videoId: string): void {
    this.server.to(`video:${videoId}`).emit('video:ready', { videoId });
  }

  emitVideoFailed(videoId: string, reason: string): void {
    this.server.to(`video:${videoId}`).emit('video:failed', { videoId, reason });
  }

  emitCommentNew(videoId: string, payload: { timecodeMs: number; content: string; authorName: string }): void {
    this.server.to(`video:${videoId}`).emit('comment:new', { videoId, ...payload });
  }

  emitCommentResolved(commentId: string, videoId: string): void {
    this.server.to(`video:${videoId}`).emit('comment:resolved', { commentId });
  }

  emitProjectUpdated(projectId: string): void {
    this.server.to(`project:${projectId}`).emit('project:updated', { projectId });
  }

  private async handleEvent(message: string): Promise<void> {
    const event = JSON.parse(message) as
      | { type: 'video:ready'; room: string; payload: { videoId: string } }
      | { type: 'video:failed'; room: string; payload: { videoId: string; reason: string } }
      | { type: 'comment:new'; room: string; payload: unknown }
      | { type: 'comment:resolved'; room: string; payload: { commentId: string } };

    this.server.to(event.room).emit(event.type, event.payload);
  }
}