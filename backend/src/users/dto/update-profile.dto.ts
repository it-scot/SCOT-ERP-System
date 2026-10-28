import { IsOptional, IsString, MaxLength } from 'class-validator';

const IMAGE_URL_MAX = 8_000_000;

export class UpdateProfileDto {
  @IsOptional()
  @IsString()
  @MaxLength(500)
  bio?: string;

  @IsOptional()
  @IsString()
  @MaxLength(IMAGE_URL_MAX)
  profileImageUrl?: string;

  @IsOptional()
  @IsString()
  @MaxLength(IMAGE_URL_MAX)
  bannerImageUrl?: string;

  @IsOptional()
  @IsString()
  @MaxLength(IMAGE_URL_MAX)
  cvUrl?: string;

  @IsOptional()
  @IsString()
  @MaxLength(255)
  cvFileName?: string;
}
