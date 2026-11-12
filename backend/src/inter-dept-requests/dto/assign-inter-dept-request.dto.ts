import { ArrayMaxSize, ArrayMinSize, IsArray, IsNotEmpty, IsString } from 'class-validator';

export class AssignInterDeptRequestDto {
  @IsString()
  @IsNotEmpty()
  actorUserId!: string;

  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(50)
  @IsString({ each: true })
  assignedToIds!: string[];
}
