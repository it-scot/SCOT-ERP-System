import {
  Body,
  Controller,
  ForbiddenException,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Patch,
  Post,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import {
  InternalWriteGuard,
  type RequestWithActor,
} from '../common/guards/internal-access.guard';
import { AssignTicketDto } from './dto/assign-ticket.dto';
import { CreateTicketDto } from './dto/create-ticket.dto';
import { CreateTicketFeedbackDto } from './dto/create-ticket-feedback.dto';
import { CreateTicketMessageDto } from './dto/create-ticket-message.dto';
import { FindAvailableStaffQueryDto } from './dto/find-available-staff-query.dto';
import { FindTicketQueryDto } from './dto/find-ticket-query.dto';
import { FindTicketsQueryDto } from './dto/find-tickets-query.dto';
import { MarkTicketReadDto } from './dto/mark-ticket-read.dto';
import { UpdateSolvingTypeDto } from './dto/update-solving-type.dto';
import { UpdateTicketPriorityDto } from './dto/update-ticket-priority.dto';
import { UpdateTicketQueueDto } from './dto/update-ticket-queue.dto';
import { UpdateTicketStatusDto } from './dto/update-ticket-status.dto';
import { TicketsService } from './tickets.service';

@Controller('tickets')
@UseGuards(InternalWriteGuard)
export class TicketsController {
  constructor(private readonly ticketsService: TicketsService) {}

  @Post()
  @HttpCode(HttpStatus.CREATED)
  create(@Body() dto: CreateTicketDto) {
    return this.ticketsService.create(dto);
  }

  @Get()
  findAll(@Query() query: FindTicketsQueryDto) {
    return this.ticketsService.findAll(query);
  }

  @Get('summary')
  summary(@Query() query: FindTicketQueryDto) {
    return this.ticketsService.queueSummary(query.actorUserId, query.actorRole);
  }

  @Get('board')
  board(@Query() query: FindTicketQueryDto) {
    return this.ticketsService.board(query.actorUserId);
  }

  @Get('staff/available')
  availableStaff(@Query() query: FindAvailableStaffQueryDto) {
    return this.ticketsService.availableStaff(query);
  }

  @Get(':id')
  findOne(@Param('id') id: string, @Query() query: FindTicketQueryDto) {
    return this.ticketsService.findOne(id, query.actorUserId, query.actorRole);
  }

  @Patch(':id/status')
  updateStatus(@Param('id') id: string, @Body() dto: UpdateTicketStatusDto) {
    return this.ticketsService.updateStatus(id, dto);
  }

  @Patch(':id/assign')
  assign(@Param('id') id: string, @Body() dto: AssignTicketDto) {
    return this.ticketsService.assign(id, dto);
  }

  @Patch(':id/solving-type')
  updateSolvingType(
    @Param('id') id: string,
    @Body() dto: UpdateSolvingTypeDto,
  ) {
    return this.ticketsService.updateSolvingType(id, dto);
  }

  @Patch(':id/priority')
  updatePriority(
    @Param('id') id: string,
    @Body() dto: UpdateTicketPriorityDto,
  ) {
    return this.ticketsService.updatePriority(id, dto);
  }

  @Patch(':id/queue')
  updateQueueNumber(
    @Param('id') id: string,
    @Body() dto: UpdateTicketQueueDto,
  ) {
    return this.ticketsService.updateQueueNumber(id, dto);
  }

  @Patch(':id/read')
  markRead(@Param('id') id: string, @Body() dto: MarkTicketReadDto) {
    return this.ticketsService.markRead(id, dto.actorUserId, dto.actorRole);
  }

  @Post(':id/messages')
  @HttpCode(HttpStatus.CREATED)
  addMessage(
    @Req() req: RequestWithActor,
    @Param('id') id: string,
    @Body() dto: CreateTicketMessageDto,
  ) {
    if (req.actor && dto.senderId !== req.actor.id) {
      throw new ForbiddenException(
        'Message sender ID does not match verified account',
      );
    }
    return this.ticketsService.addMessage(id, dto);
  }

  @Post(':id/feedback')
  @HttpCode(HttpStatus.CREATED)
  addFeedback(@Param('id') id: string, @Body() dto: CreateTicketFeedbackDto) {
    return this.ticketsService.addFeedback(id, dto);
  }
}
