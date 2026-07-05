import { Body, Controller, Delete, Get, Param, Post, Req } from '@nestjs/common';
import { IsNotEmpty, IsString } from 'class-validator';
import { VideosService } from './videos.service.js';

class UploadUrlDto {
  @IsString()
  @IsNotEmpty()
  projectId!: string;

  @IsString()
  @IsNotEmpty()
  filename!: string;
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

  @Get('/:id')
  get(@Req() request: { user: { sub: string } }, @Param('id') id: string) {
    return this.videosService.get(request.user.sub, id);
  }

  @Delete('/:id')
  delete(@Req() request: { user: { sub: string } }, @Param('id') id: string) {
    return this.videosService.delete(request.user.sub, id);
  }
}