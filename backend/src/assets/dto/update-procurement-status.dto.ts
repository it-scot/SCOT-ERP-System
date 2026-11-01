import { IsEnum, IsNotEmpty, IsString } from 'class-validator';
import { ProcurementStatus, Role } from '@prisma/client';

export class UpdateProcurementStatusDto {
  @IsEnum(ProcurementStatus)
  status!: ProcurementStatus;

  @IsString()
  @IsNotEmpty()
  actorUserId!: string;

  @IsEnum(Role)
  actorRole!: Role;
}
