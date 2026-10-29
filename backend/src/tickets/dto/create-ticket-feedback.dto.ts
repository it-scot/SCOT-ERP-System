import {
  IsBoolean,
  IsEnum,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
} from 'class-validator';
import { Role } from '@prisma/client';
import { Type } from 'class-transformer';

export class CreateTicketFeedbackDto {
  @IsBoolean()
  issueFixed!: boolean;

  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(5)
  rating!: number;

  @IsOptional()
  @IsString()
  @MaxLength(1000)
  comment?: string;

  @IsString()
  @IsNotEmpty()
  submittedById!: string;

  @IsEnum(Role)
  actorRole!: Role;
}
