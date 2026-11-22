import { IsEnum, IsOptional, IsString } from 'class-validator';
import { AssetCategory, ProcurementStatus } from '@prisma/client';

export class FindProcurementQueryDto {
  @IsOptional()
  @IsEnum(ProcurementStatus)
  status?: ProcurementStatus;

  @IsOptional()
  @IsEnum(AssetCategory)
  category?: AssetCategory;

  @IsOptional()
  @IsString()
  requestedById?: string;

  @IsOptional()
  @IsString()
  linkedTicketId?: string;
}
