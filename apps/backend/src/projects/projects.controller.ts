import { Body, Controller, Get, Param, Post, Req } from '@nestjs/common';
import { IsNotEmpty, IsString } from 'class-validator';
import { ProjectsService } from './projects.service.js';

class CreateProjectDto {
  @IsString()
  @IsNotEmpty()
  name!: string;
}

@Controller('/projects')
export class ProjectsController {
  constructor(private readonly projectsService: ProjectsService) {}

  @Post()
  create(@Req() request: { user: { sub: string } }, @Body() dto: CreateProjectDto) {
    return this.projectsService.create(request.user.sub, dto.name);
  }

  @Get()
  list(@Req() request: { user: { sub: string } }) {
    return this.projectsService.list(request.user.sub);
  }

  @Get('/:id')
  get(@Req() request: { user: { sub: string } }, @Param('id') id: string) {
    return this.projectsService.get(request.user.sub, id);
  }
}