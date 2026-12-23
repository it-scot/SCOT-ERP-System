import {
  IsEnum,
  IsNotEmpty,
  IsString,
  MaxLength,
  ValidateIf,
} from 'class-validator';
import { Role } from '@prisma/client';

/** Points a facility at an Asset type (same category as the facility), or clears the link with null. */
export class SaveFacilityLinkDto {
  @IsEnum(Role)
  actorRole!: Role;

  @ValidateIf((dto: SaveFacilityLinkDto) => dto.assetType !== null)
  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  assetType!: string | null;
}
