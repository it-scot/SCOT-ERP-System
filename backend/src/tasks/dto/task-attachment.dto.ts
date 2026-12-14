import { IsNotEmpty, IsString, MaxLength } from 'class-validator';
import {
  IsAllowedDataUrl,
  TICKET_DATA_MIMES,
} from '../../common/validators/request-constraints';

export class TaskAttachmentDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(8_000_000)
  @IsAllowedDataUrl(TICKET_DATA_MIMES)
  url!: string;

  @IsString()
  @IsNotEmpty()
  @MaxLength(255)
  fileName!: string;
}
