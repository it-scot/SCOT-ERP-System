import {
  IsDateString,
  IsEnum,
  IsNotEmpty,
  IsOptional,
  IsString,
  MaxLength,
} from 'class-validator';
import { RepairStatus, RepairType, Role } from '@prisma/client';

export class UpdateRepairDto {
  @IsOptional()
  @IsString()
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
  partsReplaced?: unknown;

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

  @IsString()
  @IsNotEmpty()
  actorUserId!: string;

  @IsEnum(Role)
  actorRole!: Role;
}
