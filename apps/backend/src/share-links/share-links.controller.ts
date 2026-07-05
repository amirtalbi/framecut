import { Body, Controller, Delete, Get, Param, Post, Req } from '@nestjs/common';
import { IsDateString, IsIn, IsOptional, IsString } from 'class-validator';
import { Throttle } from '@nestjs/throttler';
import { Public } from '../common/public.decorator.js';
import { ShareLinksService } from './share-links.service.js';

class CreateShareLinkDto {
  @IsIn(['VIEW', 'COMMENT'])
  permissions!: 'VIEW' | 'COMMENT';

  @IsOptional()
  @IsString()
  @IsDateString()
  expiresAt?: string;
}

@Controller()
@Throttle({ default: { limit: 30, ttl: 60000 } })
export class ShareLinksController {
  constructor(private readonly shareLinksService: ShareLinksService) {}

  @Post('/videos/:id/share-links')
  create(@Req() request: { user: { sub: string } }, @Param('id') id: string, @Body() dto: CreateShareLinkDto) {
    return this.shareLinksService.create(request.user.sub, id, dto.permissions, dto.expiresAt);
  }

  @Public()
  @Get('/share/:token')
  getPublic(@Param('token') token: string) {
    return this.shareLinksService.getPublic(token);
  }

  @Delete('/share-links/:id')
  revoke(@Req() request: { user: { sub: string } }, @Param('id') id: string) {
    return this.shareLinksService.revoke(request.user.sub, id);
  }
}