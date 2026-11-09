import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsNotEmpty,
  IsString,
  ValidateNested,
} from 'class-validator';
import { TaskAttachmentDto } from './task-attachment.dto';

export class AddTaskAttachmentsDto {
  @IsString()
  @IsNotEmpty()
  actorUserId!: string;

  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(5)
  @ValidateNested({ each: true })
  @Type(() => TaskAttachmentDto)
  attachments!: TaskAttachmentDto[];
}
