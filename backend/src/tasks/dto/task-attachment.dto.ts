import { IsNotEmpty, IsString, MaxLength } from 'class-validator';

export class TaskAttachmentDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(8_000_000)
  url!: string;

  @IsString()
  @IsNotEmpty()
  @MaxLength(255)
  fileName!: string;
}
