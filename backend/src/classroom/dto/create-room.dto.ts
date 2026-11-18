import { Type } from 'class-transformer';
import {
  ArrayUnique,
  IsArray,
  IsEnum,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
  MinLength,
} from 'class-validator';
import { ClassroomFacility, Role } from '@prisma/client';

export class CreateRoomDto {
  @IsString()
  @IsNotEmpty()
  @MinLength(1)
  @MaxLength(80)
  building!: string;

  @IsString()
  @IsNotEmpty()
  @MinLength(1)
  @MaxLength(80)
  name!: string;

  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(2000)
  capacity!: number;

  @IsOptional()
  @IsArray()
  @ArrayUnique()
  @IsEnum(ClassroomFacility, { each: true })
  facilities?: ClassroomFacility[];

  @IsString()
  @IsNotEmpty()
  actorUserId!: string;

  @IsEnum(Role)
  actorRole!: Role;
}
