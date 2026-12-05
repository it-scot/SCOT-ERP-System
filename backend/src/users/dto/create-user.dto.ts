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
  @Matches(/^\d+$/, { message: 'Staff ID must contain numbers only' })
  @MaxLength(10)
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
  departmentId?: string;

  @IsOptional()
  @IsString()
  supervisorId?: string;

  @IsString()
  @IsNotEmpty({ message: 'Working shift is required' })
  shiftId!: string;

  @IsOptional()
  @IsString()
  @MaxLength(8_000_000)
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
  profileImageUrl?: string;

  @IsOptional()
  @IsString()
  @MaxLength(8_000_000)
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
