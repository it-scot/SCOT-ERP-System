import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsNotEmpty,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
  MinLength,
  ValidateNested,
} from 'class-validator';
import { RequestAttachmentDto } from './request-attachment.dto';

export class DeliverInterDeptRequestDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(64)
  @Matches(/^[A-Za-z0-9_-]{1,64}$/)
  actorUserId!: string;

  @IsString()
  @IsNotEmpty()
  @MinLength(2)
  @MaxLength(4000)
  resultMessage!: string;

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(5)
  @ValidateNested({ each: true })
  @Type(() => RequestAttachmentDto)
  resultAttachments?: RequestAttachmentDto[];
}
