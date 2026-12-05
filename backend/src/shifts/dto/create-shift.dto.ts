import { Role, ShiftStaffType } from '@prisma/client';
import { Type } from 'class-transformer';
import {
  ArrayUnique,
  IsArray,
  IsBoolean,
  IsEnum,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  Matches,
  Max,
  MaxLength,
  Min,
} from 'class-validator';

const TIME_HH_MM = /^([01]\d|2[0-3]):[0-5]\d$/;

export class CreateShiftDto {
  @IsEnum(Role)
  @IsNotEmpty()
  actorRole!: Role;

  @IsString()
  @IsNotEmpty()
  @MaxLength(120)
  name!: string;

  @IsString()
  @Matches(TIME_HH_MM, { message: 'startTime must be HH:mm (24h)' })
  startTime!: string;

  @IsString()
  @Matches(TIME_HH_MM, { message: 'endTime must be HH:mm (24h)' })
  endTime!: string;

  @IsArray()
  @ArrayUnique()
  @IsInt({ each: true })
  @Min(1, { each: true })
  @Max(7, { each: true })
  @Type(() => Number)
  offDays!: number[];

  @IsEnum(ShiftStaffType)
  staffType!: ShiftStaffType;

  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}
