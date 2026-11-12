import { IsEnum, IsNotEmpty, IsOptional, IsString } from 'class-validator';
import { PolicyStatus, Role } from '@prisma/client';

export class FindPoliciesQueryDto {
  @IsString()
  @IsNotEmpty()
  actorUserId!: string;

  @IsEnum(Role)
  actorRole!: Role;

  @IsOptional()
  @IsEnum(PolicyStatus)
  status?: PolicyStatus;

  @IsOptional()
  @IsString()
  typeId?: string;
}
