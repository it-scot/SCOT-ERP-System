import {
  IsEnum,
  IsNotEmpty,
  IsOptional,
  IsString,
  MaxLength,
  MinLength,
  ValidateIf,
} from 'class-validator';
import { Role } from '@prisma/client';

export class CreatePolicyDto {
  @IsString()
  @IsNotEmpty()
  actorUserId!: string;

  @IsEnum(Role)
  actorRole!: Role;

  @ValidateIf((o: CreatePolicyDto) => !o.typeName?.trim())
  @IsString()
  @IsNotEmpty()
  typeId?: string;

  @ValidateIf((o: CreatePolicyDto) => !o.typeId?.trim())
  @IsString()
  @MinLength(2)
  @MaxLength(80)
  typeName?: string;

  @IsString()
  @IsNotEmpty()
  @MinLength(3)
  @MaxLength(200)
  title!: string;

  @IsOptional()
  @IsString()
  @MaxLength(2000)
  description?: string;

  @IsString()
  @IsNotEmpty()
  @MaxLength(8_000_000)
  fileUrl!: string;

  @IsString()
  @IsNotEmpty()
  @MaxLength(255)
  fileName!: string;
}
