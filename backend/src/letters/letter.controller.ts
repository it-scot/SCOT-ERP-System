import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { InternalWriteGuard } from '../common/guards/internal-access.guard';
import { CreateLetterDto } from './dto/create-letter.dto';
import { DeleteLetterQueryDto } from './dto/delete-letter-query.dto';
import { FindLettersQueryDto } from './dto/find-letters-query.dto';
import { LetterService } from './letter.service';

@Controller('letters')
@UseGuards(InternalWriteGuard)
export class LetterController {
  constructor(private readonly letterService: LetterService) {}

  @Get()
  findAll(@Query() query: FindLettersQueryDto) {
    return this.letterService.findByUser(query.userId);
  }

  @Get(':id/file')
  findFile(@Param('id') id: string) {
    return this.letterService.findFile(id);
  }

  @Post()
  @HttpCode(HttpStatus.CREATED)
  create(@Body() dto: CreateLetterDto) {
    return this.letterService.create(dto);
  }

  @Delete(':id')
  remove(@Param('id') id: string, @Query() query: DeleteLetterQueryDto) {
    return this.letterService.remove(id, query.actorRole);
  }
}
