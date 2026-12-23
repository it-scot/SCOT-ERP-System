import {
  IsEnum,
  IsNotEmpty,
  IsString,
  Matches,
  MaxLength,
} from 'class-validator';
import { Role } from '@prisma/client';
import { ENTITY_ID_PATTERN } from '../../common/validators/request-constraints';

export class ActorQueryDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(64)
  @Matches(ENTITY_ID_PATTERN)
  actorUserId!: string;

  @IsEnum(Role)
  actorRole!: Role;
}
