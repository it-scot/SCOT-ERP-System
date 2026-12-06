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
  MaxLength,
  Min,
  Validate,
  ValidationArguments,
  ValidatorConstraint,
  ValidatorConstraintInterface,
} from 'class-validator';
import { Role } from '@prisma/client';

@ValidatorConstraint({ name: 'maxSeatsCoversSeats', async: false })
class MaxSeatsCoversSeats implements ValidatorConstraintInterface {
  validate(_value: unknown, args: ValidationArguments) {
    const dto = args.object as SaveClassroomDto;
    if (!Number.isInteger(dto.seats) || !Number.isInteger(dto.maxSeats)) return true;
    return dto.maxSeats >= dto.seats;
  }

  defaultMessage() {
    return 'Maximum seats must be at least the fixed seats';
  }
}

export class SaveClassroomDto {
  @IsEnum(Role)
  actorRole!: Role;

  @IsString()
  @IsNotEmpty()
  @MaxLength(120)
  name!: string;

  @IsString()
  @IsNotEmpty()
  @MaxLength(120)
  location!: string;

  @Type(() => Number)
  @IsInt()
  @Min(1)
  seats!: number;

  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Validate(MaxSeatsCoversSeats)
  maxSeats!: number;

  @IsOptional()
  @IsBoolean()
  isActive?: boolean;

  /** Built-in facility type ids shown as badges on the booking schedule. */
  @IsOptional()
  @IsArray()
  @ArrayUnique()
  @IsString({ each: true })
  builtInFacilityIds?: string[];
}
