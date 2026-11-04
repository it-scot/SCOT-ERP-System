import { IsOptional, IsString } from 'class-validator';

export class FindMovementsQueryDto {
  @IsOptional()
  @IsString()
  assetId?: string;

  @IsOptional()
  @IsString()
  userId?: string;
}
