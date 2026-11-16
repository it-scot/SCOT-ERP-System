import { Type } from 'class-transformer';
import {
  ArrayMinSize,
  IsArray,
  IsEnum,
  IsInt,
  IsOptional,
  Min,
  ValidateIf,
  ValidateNested,
} from 'class-validator';
import { Role } from '@prisma/client';

export class RoleLimitItemDto {
  @IsEnum(Role)
  role!: Role;

  /** Pass `null` for unlimited. */
  @IsOptional()
  @ValidateIf((_, value) => value !== null && value !== undefined)
  @Type(() => Number)
  @IsInt()
  @Min(1)
  maxCount?: number | null;
}

export class UpdateRoleLimitsDto {
  @IsArray()
  @ArrayMinSize(1)
  @ValidateNested({ each: true })
  @Type(() => RoleLimitItemDto)
  limits!: RoleLimitItemDto[];

  @IsEnum(Role)
  actorRole!: Role;
}
