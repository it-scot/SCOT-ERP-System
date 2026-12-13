import { Transform, Type } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsDateString,
  IsEmail,
  IsEnum,
  IsNotEmpty,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
  ValidateIf,
  ValidateNested,
} from 'class-validator';
import {
  EmploymentStatus,
  Gender,
  MaritalStatus,
  Role,
  StaffType,
  Title,
} from '@prisma/client';
import {
  DOCUMENT_DATA_MIMES,
  IsAllowedDataUrl,
  PHOTO_DATA_MIMES,
} from '../../common/validators/request-constraints';
import {
  ChildDto,
  EmployeePersonalInfoDto,
  SecondaryRoleDto,
  SpouseDto,
} from './employee-extended.dto';

export class CreateUserDto {
  @IsEmail()
  @IsNotEmpty()
  @MaxLength(255)
  email!: string;

  @IsOptional()
  @IsEmail()
  @MaxLength(255)
  personalEmail?: string;

  @IsOptional()
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim() || undefined : value,
  )
  @Matches(/^(\d+|T\d+)$/, {
    message: 'Staff ID must be digits (56) or temporary T# (T1)',
  })
  @MaxLength(12)
  employeeId?: string;

  @IsEnum(Title)
  @IsNotEmpty()
  title!: Title;

  @IsOptional()
  @IsString()
  @MaxLength(100)
  firstName?: string;

  @IsOptional()
  @IsString()
  @MaxLength(100)
  lastName?: string;

  @IsString()
  @IsNotEmpty()
  @MaxLength(200)
  fullName!: string;

  @IsOptional()
  @IsString()
  @MaxLength(20)
  nic?: string;

  @IsOptional()
  @IsDateString()
  dateOfBirth?: string;

  @IsOptional()
  @IsEnum(MaritalStatus)
  maritalStatus?: MaritalStatus;

  @IsEnum(Gender)
  gender!: Gender;

  @IsOptional()
  @IsString()
  @MaxLength(20)
  phone?: string;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  address?: string;

  @IsOptional()
  @IsString()
  @MaxLength(100)
  emergencyContactName?: string;

  @IsOptional()
  @IsString()
  @MaxLength(50)
  emergencyContactRelationship?: string;

  @IsOptional()
  @IsString()
  @MaxLength(20)
  emergencyContactPhone?: string;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  emergencyContactAddress?: string;

  @IsOptional()
  @IsEnum(Role)
  role?: Role;

  @IsOptional()
  @IsEnum(StaffType)
  staffType?: StaffType;

  @IsOptional()
  @IsEnum(EmploymentStatus)
  status?: EmploymentStatus;

  @IsOptional()
  @IsDateString()
  joinedAt?: string;

  @IsOptional()
  @IsDateString()
  probationEndDate?: string;

  @IsOptional()
  @IsString()
  @MaxLength(200)
  epfName?: string;

  @IsOptional()
  @IsDateString()
  resignedAt?: string;

  @IsString()
  @IsNotEmpty()
  @MaxLength(150)
  designation!: string;

  @IsOptional()
  @IsString()
  @MaxLength(64)
  @Matches(/^[A-Za-z0-9_-]{1,64}$/)
  departmentId?: string;

  /** CUID of supervisor. Empty/null = auto-link to department HOD (or COO for HOD). */
  @IsOptional()
  @Transform(({ value }) => (value === '' ? null : value))
  @ValidateIf((_, value) => value !== null && value !== undefined)
  @IsString()
  @MaxLength(64)
  @Matches(/^[A-Za-z0-9_-]{1,64}$/)
  supervisorId?: string | null;

  @IsString()
  @IsNotEmpty({ message: 'Working shift is required' })
  @MaxLength(64)
  @Matches(/^[A-Za-z0-9_-]{1,64}$/)
  shiftId!: string;

  @IsOptional()
  @IsString()
  @MaxLength(8_000_000)
  @IsAllowedDataUrl(DOCUMENT_DATA_MIMES)
  cvUrl?: string;

  @IsOptional()
  @IsString()
  @MaxLength(255)
  cvFileName?: string;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  bio?: string;

  @IsOptional()
  @IsString()
  @MaxLength(8_000_000)
  @IsAllowedDataUrl(PHOTO_DATA_MIMES)
  profileImageUrl?: string;

  @IsOptional()
  @IsString()
  @MaxLength(8_000_000)
  @IsAllowedDataUrl(PHOTO_DATA_MIMES)
  bannerImageUrl?: string;

  @IsOptional()
  @ValidateNested()
  @Type(() => EmployeePersonalInfoDto)
  personalInfo?: EmployeePersonalInfoDto;

  @IsOptional()
  @ValidateNested()
  @Type(() => SpouseDto)
  spouse?: SpouseDto;

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(5)
  @ValidateNested({ each: true })
  @Type(() => ChildDto)
  children?: ChildDto[];

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(3)
  @ValidateNested({ each: true })
  @Type(() => SecondaryRoleDto)
  secondaryRoles?: SecondaryRoleDto[];

  @IsOptional()
  @IsEnum(Role)
  actorRole?: Role;
}
