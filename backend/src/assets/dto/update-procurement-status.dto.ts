import {
  IsEnum,
  IsNotEmpty,
  IsOptional,
  IsString,
  MaxLength,
  ValidateIf,
} from 'class-validator';
import { ProcurementStatus, Role } from '@prisma/client';

export class UpdateProcurementStatusDto {
  @IsEnum(ProcurementStatus)
  status!: ProcurementStatus;

  @ValidateIf((dto: UpdateProcurementStatusDto) => dto.status === ProcurementStatus.REJECTED)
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
  actorUserId!: string;

  @IsEnum(Role)
  actorRole!: Role;
}
