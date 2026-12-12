import { IsOptional, IsString, MaxLength } from 'class-validator';
import {
  DOCUMENT_DATA_MIMES,
  IsAllowedDataUrl,
  PHOTO_DATA_MIMES,
} from '../../common/validators/request-constraints';

const IMAGE_URL_MAX = 8_000_000;

export class UpdateProfileDto {
  @IsOptional()
  @IsString()
  @MaxLength(500)
  bio?: string;

  @IsOptional()
  @IsString()
  @MaxLength(IMAGE_URL_MAX)
  @IsAllowedDataUrl(PHOTO_DATA_MIMES)
  profileImageUrl?: string;

  @IsOptional()
  @IsString()
  @MaxLength(IMAGE_URL_MAX)
  @IsAllowedDataUrl(PHOTO_DATA_MIMES)
  bannerImageUrl?: string;

  @IsOptional()
  @IsString()
  @MaxLength(IMAGE_URL_MAX)
  @IsAllowedDataUrl(DOCUMENT_DATA_MIMES)
  cvUrl?: string;

  @IsOptional()
  @IsString()
  @MaxLength(255)
  cvFileName?: string;
}
