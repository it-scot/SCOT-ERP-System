import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Patch,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { InternalWriteGuard } from '../common/guards/internal-access.guard';
import { CreateNewsDto } from './dto/create-news.dto';
import { DeleteNewsQueryDto } from './dto/delete-news-query.dto';
import { FindNewsQueryDto } from './dto/find-news-query.dto';
import { UpdateNewsDto } from './dto/update-news.dto';
import { NewsService } from './news.service';

@Controller('news')
@UseGuards(InternalWriteGuard)
export class NewsController {
  constructor(private readonly news: NewsService) {}

  @Get()
  findAll(@Query() query: FindNewsQueryDto) {
    return this.news.findAll(query);
  }

  @Post()
  @HttpCode(HttpStatus.CREATED)
  create(@Body() dto: CreateNewsDto) {
    return this.news.create(dto);
  }

  @Patch(':id')
  update(@Param('id') id: string, @Body() dto: UpdateNewsDto) {
    return this.news.update(id, dto);
  }

  @Delete(':id')
  remove(@Param('id') id: string, @Query() query: DeleteNewsQueryDto) {
    return this.news.remove(id, query.actorRole, query.actorUserId);
  }
}
