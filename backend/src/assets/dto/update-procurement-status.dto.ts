import {
  IsEnum,
  IsNotEmpty,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
  ValidateIf,
} from 'class-validator';
import { ProcurementStatus, Role } from '@prisma/client';

export class UpdateProcurementStatusDto {
  @IsEnum(ProcurementStatus)
  status!: ProcurementStatus;

  @ValidateIf(
    (dto: UpdateProcurementStatusDto) =>
      dto.status === ProcurementStatus.REJECTED ||
      (dto.actorRole === Role.COO &&
        dto.status === ProcurementStatus.QUOTATIONS_ADDED),
  )
  @IsString()
  @IsNotEmpty({ message: 'A rejection reason is required' })
  @MaxLength(2000)
  rejectionReason?: string;

  @IsOptional()
  @IsString()
  @MaxLength(2000)
  notes?: string;

  @IsString()
  @IsNotEmpty()
  @MaxLength(64)
  @Matches(/^[A-Za-z0-9_-]{1,64}$/)
  actorUserId!: string;

  @IsEnum(Role)
  actorRole!: Role;
}
