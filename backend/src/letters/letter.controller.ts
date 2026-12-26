import {
  Body,
  Controller,
  Delete,
  ForbiddenException,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Post,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import {
  InternalAccessGuard,
  type RequestWithActor,
} from '../common/guards/internal-access.guard';
import { CreateLetterDto } from './dto/create-letter.dto';
import { DeleteLetterQueryDto } from './dto/delete-letter-query.dto';
import { FindLettersQueryDto } from './dto/find-letters-query.dto';
import { LetterService } from './letter.service';

@Controller('letters')
@UseGuards(InternalAccessGuard)
export class LetterController {
  constructor(private readonly letterService: LetterService) {}

  @Get()
  findAll(@Req() req: RequestWithActor, @Query() query: FindLettersQueryDto) {
    return this.letterService.findByUser(query.userId, req.actor);
  }

  @Get(':id/file')
  findFile(@Req() req: RequestWithActor, @Param('id') id: string) {
    return this.letterService.findFile(id, req.actor);
  }

  @Post()
  @HttpCode(HttpStatus.CREATED)
  create(@Req() req: RequestWithActor, @Body() dto: CreateLetterDto) {
    if (req.actor && dto.uploadedById !== req.actor.id) {
      throw new ForbiddenException(
        'Uploader ID does not match verified account',
      );
    }
    return this.letterService.create(dto);
  }

  @Delete(':id')
  remove(@Param('id') id: string, @Query() query: DeleteLetterQueryDto) {
    return this.letterService.remove(id, query.actorRole);
  }
}
