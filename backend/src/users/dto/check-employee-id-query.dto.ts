import { IsOptional, IsString, Matches, MaxLength } from 'class-validator';

export class CheckEmployeeIdQueryDto {
  @IsString()
  @Matches(/^(\d+|T\d+)$/i, {
    message: 'Staff ID must be digits (56) or temporary T# (T1)',
  })
  @MaxLength(12)
  employeeId!: string;

  /** On edit, exclude the staff record being edited. */
  @IsOptional()
  @IsString()
  @Matches(/^[A-Za-z0-9_-]{1,64}$/)
  excludeUserId?: string;
}
