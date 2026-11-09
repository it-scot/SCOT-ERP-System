import { IsNotEmpty, IsOptional, IsString } from 'class-validator';

export class FindInterDeptActorQueryDto {
  @IsString()
  @IsNotEmpty()
  actorUserId!: string;
}

export class FindInterDeptHodQueryDto {
  @IsString()
  @IsNotEmpty()
  hodUserId!: string;

  @IsOptional()
  @IsString()
  status?: string;
}

export class FindMyInterDeptAssignmentsQueryDto {
  @IsString()
  @IsNotEmpty()
  userId!: string;
}
