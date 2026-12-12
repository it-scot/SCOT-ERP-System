import {
  IsEnum,
  IsNotEmpty,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
} from 'class-validator';
import { Role, TicketCategory, TicketPriority } from '@prisma/client';
import {
  IsAllowedDataUrl,
  TICKET_DATA_MIMES,
} from '../../common/validators/request-constraints';

export class CreateTicketDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(160)
  title!: string;

  @IsString()
  @IsNotEmpty()
  @MaxLength(4000)
  description!: string;

  @IsEnum(TicketCategory)
  category!: TicketCategory;

  @IsOptional()
  @IsEnum(TicketPriority)
  priority?: TicketPriority;

  @IsOptional()
  @IsString()
  @MaxLength(8_000_000)
  @IsAllowedDataUrl(TICKET_DATA_MIMES)
  attachmentUrl?: string;

  @IsOptional()
  @IsString()
  @MaxLength(255)
  attachmentFileName?: string;

  @IsString()
  @IsNotEmpty()
  @MaxLength(64)
  @Matches(/^[A-Za-z0-9_-]{1,64}$/)
  createdById!: string;

  @IsEnum(Role)
  actorRole!: Role;
}
