import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsInt,
  IsNotEmpty,
  IsString,
  Matches,
  Max,
  MaxLength,
  Min,
  MinLength,
  ValidateNested,
} from 'class-validator';
import { MAX_FACILITY_QUANTITY } from './create-booking.dto';

/** How many different facilities can be added to one classroom booking in a single request. */
export const MAX_LINKED_FACILITIES = 20;

export class LinkedFacilityItemDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(64)
  @Matches(/^[A-Za-z0-9_-]{1,64}$/)
  facilityTypeId!: string;

  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(MAX_FACILITY_QUANTITY)
  quantity!: number;
}

/** Adds one or more facilities to the booker's own classroom booking, for that booking's exact time. */
export class AddLinkedFacilitiesDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(64)
  @Matches(/^[A-Za-z0-9_-]{1,64}$/)
  userId!: string;

  /** Required reason stored on each facility row. The client may pre-fill it from the classroom booking. */
  @IsString()
  @IsNotEmpty()
  @MinLength(3)
  @MaxLength(2000)
  reason!: string;

  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(MAX_LINKED_FACILITIES)
  @ValidateNested({ each: true })
  @Type(() => LinkedFacilityItemDto)
  facilities!: LinkedFacilityItemDto[];
}
