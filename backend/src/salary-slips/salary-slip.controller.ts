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
import { CreateSalarySlipDto } from './dto/create-salary-slip.dto';
import { DeleteSalarySlipQueryDto } from './dto/delete-salary-slip-query.dto';
import { FindSalarySlipsQueryDto } from './dto/find-salary-slips-query.dto';
import { SalarySlipService } from './salary-slip.service';

@Controller('salary-slips')
@UseGuards(InternalAccessGuard)
export class SalarySlipController {
  constructor(private readonly salarySlips: SalarySlipService) {}

  @Get()
  findAll(
    @Query() query: FindSalarySlipsQueryDto,
    @Req() req: RequestWithActor,
  ) {
    const actor = req.actor!;
    return this.salarySlips.findByUser(query.userId, actor.id, actor.role);
  }

  @Get(':id/file')
  findFile(@Param('id') id: string, @Req() req: RequestWithActor) {
    const actor = req.actor!;
    return this.salarySlips.findFile(id, actor.id, actor.role);
  }

  @Post()
  @HttpCode(HttpStatus.CREATED)
  create(@Body() dto: CreateSalarySlipDto, @Req() req: RequestWithActor) {
    const actor = req.actor!;
    if (dto.uploadedById !== actor.id) {
      throw new ForbiddenException(
        'Uploader must match the authenticated actor',
      );
    }
    return this.salarySlips.create({
      ...dto,
      actorRole: actor.role,
      uploadedById: actor.id,
    });
  }

  @Delete(':id')
  remove(
    @Param('id') id: string,
    @Query() _query: DeleteSalarySlipQueryDto,
    @Req() req: RequestWithActor,
  ) {
    const actor = req.actor!;
    return this.salarySlips.remove(id, actor.id, actor.role);
  }
}
