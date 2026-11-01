import { IsEnum, IsOptional, IsString } from 'class-validator';
import { ProcurementStatus } from '@prisma/client';

export class FindProcurementQueryDto {
  @IsOptional()
  @IsEnum(ProcurementStatus)
  status?: ProcurementStatus;

  @IsOptional()
  @IsString()
  requestedById?: string;

  @IsOptional()
  @IsString()
  linkedTicketId?: string;
}
