import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsDateString,
  IsEnum,
  IsNotEmpty,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
  ValidateNested,
} from 'class-validator';
import { RepairStatus, RepairType, Role } from '@prisma/client';
import { RepairPartDto } from './repair-part.dto';

export class UpdateRepairDto {
  @IsOptional()
  @IsString()
  @MaxLength(64)
  @Matches(/^[A-Za-z0-9_-]{1,64}$/)
  linkedTicketId?: string | null;

  @IsOptional()
  @IsString()
  @IsNotEmpty()
  @MaxLength(4000)
  faultDescription?: string;

  @IsOptional()
  @IsEnum(RepairType)
  repairType?: RepairType;

  @IsOptional()
  @IsString()
  @MaxLength(160)
  supplier?: string | null;

  @IsOptional()
  @IsEnum(RepairStatus)
  status?: RepairStatus;

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(30)
  @ValidateNested({ each: true })
  @Type(() => RepairPartDto)
  partsReplaced?: RepairPartDto[];

  @IsOptional()
  @IsDateString()
  startedAt?: string;

  @IsOptional()
  @IsDateString()
  completedAt?: string;

  @IsOptional()
  @IsString()
  @MaxLength(4000)
  notes?: string;

  /** When completing a repair, optionally apply a new SCOT warranty seal. */
  @IsOptional()
  @IsString()
  @IsNotEmpty()
  @MaxLength(80)
  sealNumber?: string;

  @IsOptional()
  @IsDateString()
  sealAppliedDate?: string;

  @IsOptional()
  @IsDateString()
  sealValidUntil?: string;

  @IsOptional()
  @IsString()
  @MaxLength(2000)
  sealNotes?: string;

  @IsString()
  @IsNotEmpty()
  @MaxLength(64)
  @Matches(/^[A-Za-z0-9_-]{1,64}$/)
  actorUserId!: string;

  @IsEnum(Role)
  actorRole!: Role;
}
