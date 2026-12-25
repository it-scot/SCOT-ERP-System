import {
  IsEnum,
  IsNotEmpty,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
} from 'class-validator';
import { AssetCondition, Role } from '@prisma/client';

export class ReturnAssignmentDto {
  /** Condition recorded when the asset returns to stock. */
  @IsOptional()
  @IsEnum(AssetCondition)
  condition?: AssetCondition;

  /** Optional Helpdesk ticket linked to this asset return. */
  @IsOptional()
  @IsString()
  @MaxLength(64)
  @Matches(/^[A-Za-z0-9_-]{1,64}$/)
  linkedTicketId?: string;

  @IsOptional()
  @IsString()
  @MaxLength(4000)
  notes?: string;

  @IsString()
  @IsNotEmpty()
  @MaxLength(64)
  @Matches(/^[A-Za-z0-9_-]{1,64}$/)
  actorUserId!: string;

  @IsEnum(Role)
  actorRole!: Role;
}
