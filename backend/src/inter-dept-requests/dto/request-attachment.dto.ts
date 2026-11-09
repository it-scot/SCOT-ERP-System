import { IsNotEmpty, IsString, MaxLength } from 'class-validator';

export class RequestAttachmentDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(255)
  fileName!: string;

  @IsString()
  @IsNotEmpty()
  @MaxLength(8_000_000)
  url!: string;
}
