import { IsNotEmpty, IsString, MaxLength } from 'class-validator';

export class RequestAttachmentDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(255)
  fileName!: string;

  @IsString()
  @IsNotEmpty()
  url!: string;
}
