import { IsEnum, IsNotEmpty, IsOptional, IsString, MaxLength } from 'class-validator';
import { AssetCondition, Role } from '@prisma/client';

export class ReturnAssignmentDto {
  /** Condition recorded when the asset returns to stock. */
  @IsOptional()
  @IsEnum(AssetCondition)
  condition?: AssetCondition;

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
