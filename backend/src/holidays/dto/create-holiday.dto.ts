import { Role } from '@prisma/client';
import { Type } from 'class-transformer';
import {
  ArrayMinSize,
  IsArray,
  IsEnum,
  IsNotEmpty,
  IsString,
  ValidateNested,
} from 'class-validator';
import { HolidayItemDto } from './holiday-item.dto';

export class CreateHolidayDto extends HolidayItemDto {
  @IsEnum(Role)
  @IsNotEmpty()
  actorRole!: Role;

  @IsString()
  @IsNotEmpty()
  actorUserId!: string;
}

export class CreateHolidaysBulkDto {
  @IsEnum(Role)
  @IsNotEmpty()
  actorRole!: Role;

  @IsString()
  @IsNotEmpty()
  actorUserId!: string;

  @IsArray()
  @ArrayMinSize(1)
  @ValidateNested({ each: true })
  @Type(() => HolidayItemDto)
  holidays!: HolidayItemDto[];
}
