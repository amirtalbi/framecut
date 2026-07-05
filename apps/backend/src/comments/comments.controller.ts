import { Body, Controller, Get, Headers, Param, Patch, Post, Req } from '@nestjs/common';
import { IsInt, IsNotEmpty, IsString, MaxLength, Min } from 'class-validator';
import { Throttle } from '@nestjs/throttler';
import { AuthService } from '../auth/auth.service.js';
import { Public } from '../common/public.decorator.js';
import { CommentsService } from './comments.service.js';

class CreateCommentDto {
  @IsInt()
  @Min(0)
  timecodeMs!: number;

  @IsString()
  @IsNotEmpty()
  @MaxLength(2000)
  content!: string;

  @IsString()
  @IsNotEmpty()
  @MaxLength(80)
  authorName!: string;
}

@Controller()
@Throttle({ default: { limit: 30, ttl: 60000 } })
export class CommentsController {
  constructor(
    private readonly commentsService: CommentsService,
    private readonly authService: AuthService,
  ) {}

  @Public()
  @Get('/videos/:id/comments')
  list(
    @Param('id') id: string,
    @Headers('authorization') authorization: string | undefined,
    @Headers('x-share-token') shareToken: string | undefined,
  ): Promise<unknown> {
    return this.listOrCreateOwnerId(authorization).then((ownerId) =>
      this.commentsService.list(ownerId, id, shareToken ?? null),
    );
  }

  @Public()
  @Post('/videos/:id/comments')
  create(
    @Param('id') id: string,
    @Headers('authorization') authorization: string | undefined,
    @Headers('x-share-token') shareToken: string | undefined,
    @Body() dto: CreateCommentDto,
  ): Promise<unknown> {
    return this.listOrCreateOwnerId(authorization).then((ownerId) =>
      this.commentsService.create(ownerId, id, shareToken ?? null, dto),
    );
  }

  @Patch('/comments/:id/resolve')
  resolve(@Req() request: { user: { sub: string } }, @Param('id') id: string) {
    return this.commentsService.resolve(request.user.sub, id);
  }

  private async listOrCreateOwnerId(authorization: string | undefined): Promise<string | null> {
    if (authorization === undefined || !authorization.startsWith('Bearer ')) {
      return null;
    }

    const payload = await this.authService.authenticate(authorization.slice('Bearer '.length));
    return payload.sub;
  }
}