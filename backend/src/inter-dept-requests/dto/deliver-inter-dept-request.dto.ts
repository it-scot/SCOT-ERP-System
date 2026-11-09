import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsNotEmpty,
  IsOptional,
  IsString,
  MaxLength,
  MinLength,
  ValidateNested,
} from 'class-validator';
import { RequestAttachmentDto } from './request-attachment.dto';

export class DeliverInterDeptRequestDto {
  @IsString()
  @IsNotEmpty()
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
