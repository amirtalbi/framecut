import { BadRequestException, Body, Controller, Delete, Get, Param, Post, Put, Req } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { IsInt, IsNotEmpty, IsString, Max, Min } from 'class-validator';
import { VideosService } from './videos.service.js';

class UploadUrlDto {
  @IsString()
  @IsNotEmpty()
  projectId!: string;

  @IsString()
  @IsNotEmpty()
  filename!: string;
}

class InitChunksDto {
  @IsInt()
  @Min(1)
  @Max(5000)
  totalChunks!: number;

  @IsInt()
  @Min(1)
  chunkSizeBytes!: number;

  @IsString()
  @IsNotEmpty()
  contentType!: string;
}

interface RawBodyRequest {
  user: { sub: string };
  body: Buffer;
}

@Controller('/videos')
export class VideosController {
  constructor(private readonly videosService: VideosService) {}

  @Post('/upload-url')
  uploadUrl(@Req() request: { user: { sub: string } }, @Body() dto: UploadUrlDto) {
    return this.videosService.createUploadUrl(request.user.sub, dto.projectId, dto.filename);
  }

  @Post('/:id/confirm-upload')
  confirmUpload(@Req() request: { user: { sub: string } }, @Param('id') id: string) {
    return this.videosService.confirmUpload(request.user.sub, id);
  }

  @Post('/:id/chunks/init')
  initChunks(
    @Req() request: { user: { sub: string } },
    @Param('id') id: string,
    @Body() dto: InitChunksDto,
  ) {
    return this.videosService.initChunkedUpload(
      request.user.sub,
      id,
      dto.totalChunks,
      dto.chunkSizeBytes,
      dto.contentType,
    );
  }

  @Get('/:id/chunks')
  getChunksStatus(@Req() request: { user: { sub: string } }, @Param('id') id: string) {
    return this.videosService.getChunksStatus(request.user.sub, id);
  }

  @Put('/:id/chunks/:index')
  @Throttle({ default: { limit: 200, ttl: 60000 } })
  uploadChunk(@Req() request: RawBodyRequest, @Param('id') id: string, @Param('index') index: string) {
    const parsedIndex = Number(index);
    if (!Number.isInteger(parsedIndex) || parsedIndex < 0) {
      throw new BadRequestException('Invalid chunk index');
    }
    return this.videosService.uploadChunk(request.user.sub, id, parsedIndex, request.body);
  }

  @Post('/:id/chunks/complete')
  completeChunks(@Req() request: { user: { sub: string } }, @Param('id') id: string) {
    return this.videosService.completeChunkedUpload(request.user.sub, id);
  }

  @Get('/:id')
  get(@Req() request: { user: { sub: string } }, @Param('id') id: string) {
    return this.videosService.get(request.user.sub, id);
  }

  @Delete('/:id')
  delete(@Req() request: { user: { sub: string } }, @Param('id') id: string) {
    return this.videosService.delete(request.user.sub, id);
  }
}