import { IsEnum, IsOptional, IsString } from 'class-validator';
import { RepairStatus, RepairType } from '@prisma/client';

export class FindRepairsQueryDto {
  @IsOptional()
  @IsString()
  assetId?: string;

  @IsOptional()
  @IsEnum(RepairStatus)
  status?: RepairStatus;

  @IsOptional()
  @IsEnum(RepairType)
  repairType?: RepairType;
}
