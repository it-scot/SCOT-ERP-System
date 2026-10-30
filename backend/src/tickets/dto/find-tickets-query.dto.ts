import { IsEnum, IsIn, IsNotEmpty, IsOptional, IsString } from 'class-validator';
import {
  Role,
  TicketCategory,
  TicketPriority,
  TicketStatus,
} from '@prisma/client';

export class FindTicketsQueryDto {
  @IsString()
  @IsNotEmpty()
  actorUserId!: string;

  @IsEnum(Role)
  actorRole!: Role;

  @IsOptional()
  @IsEnum(TicketStatus)
  status?: TicketStatus;

  @IsOptional()
  @IsEnum(TicketPriority)
  priority?: TicketPriority;

  @IsOptional()
  @IsEnum(TicketCategory)
  category?: TicketCategory;

  @IsOptional()
  @IsIn(['priority', 'createdAt', 'queueNumber'])
  sort?: 'priority' | 'createdAt' | 'queueNumber';

  @IsOptional()
  @IsIn(['asc', 'desc'])
  order?: 'asc' | 'desc';
}
