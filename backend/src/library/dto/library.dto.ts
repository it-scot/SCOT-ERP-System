import { Transform, Type } from 'class-transformer';
import {
  IsBoolean,
  IsIn,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  Matches,
  Max,
  MaxLength,
  Min,
} from 'class-validator';

const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

export class FindBooksQueryDto {
  @IsOptional()
  @IsString()
  @MaxLength(120)
  search?: string;

  @IsOptional()
  @IsString()
  @MaxLength(80)
  category?: string;

  @IsOptional()
  @Transform(({ value }) =>
    value === undefined || value === ''
      ? undefined
      : value === true || value === 'true' || value === '1',
  )
  @IsBoolean()
  includeArchived?: boolean;
}

export class CreateBookDto {
  @IsOptional()
  @IsString()
  @MaxLength(40)
  bookCode?: string;

  @IsString()
  @IsNotEmpty()
  @MaxLength(200)
  title!: string;

  @IsString()
  @IsNotEmpty()
  @MaxLength(160)
  author!: string;

  @IsOptional()
  @IsString()
  @MaxLength(40)
  isbn?: string;

  @IsOptional()
  @IsString()
  @MaxLength(80)
  category?: string;

  @IsOptional()
  @IsString()
  @MaxLength(120)
  publisher?: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1450)
  @Max(2100)
  publicationYear?: number;

  @IsOptional()
  @IsString()
  @MaxLength(60)
  edition?: string;

  @IsOptional()
  @IsString()
  @MaxLength(60)
  language?: string;

  @IsOptional()
  @IsString()
  @MaxLength(80)
  shelfLocation?: string;

  @IsOptional()
  @IsString()
  @MaxLength(2000)
  description?: string;

  @IsOptional()
  @IsString()
  @MaxLength(6_000_000)
  coverImageUrl?: string;

  @IsOptional()
  @IsString()
  @MaxLength(200)
  coverFileName?: string;

  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(1000)
  totalQty!: number;
}

export class UpdateBookDto {
  @IsOptional()
  @IsString()
  @MaxLength(40)
  bookCode?: string;

  @IsOptional()
  @IsString()
  @IsNotEmpty()
  @MaxLength(200)
  title?: string;

  @IsOptional()
  @IsString()
  @IsNotEmpty()
  @MaxLength(160)
  author?: string;

  @IsOptional()
  @IsString()
  @MaxLength(40)
  isbn?: string;

  @IsOptional()
  @IsString()
  @MaxLength(80)
  category?: string;

  @IsOptional()
  @IsString()
  @MaxLength(120)
  publisher?: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1450)
  @Max(2100)
  publicationYear?: number | null;

  @IsOptional()
  @IsString()
  @MaxLength(60)
  edition?: string;

  @IsOptional()
  @IsString()
  @MaxLength(60)
  language?: string;

  @IsOptional()
  @IsString()
  @MaxLength(80)
  shelfLocation?: string;

  @IsOptional()
  @IsString()
  @MaxLength(2000)
  description?: string;

  @IsOptional()
  @IsString()
  @MaxLength(6_000_000)
  coverImageUrl?: string | null;

  @IsOptional()
  @IsString()
  @MaxLength(200)
  coverFileName?: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(1000)
  totalQty?: number;

  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}

export class CreateLoanRequestDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(64)
  bookId!: string;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  notes?: string;
}

export class HandoverLoanDto {
  @IsString()
  @Matches(ISO_DATE_RE, { message: 'handoverDate must be YYYY-MM-DD' })
  handoverDate!: string;

  @IsOptional()
  @IsString()
  @Matches(ISO_DATE_RE, { message: 'dueDate must be YYYY-MM-DD' })
  dueDate?: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(365)
  durationDays?: number;

  @IsOptional()
  @IsString()
  @MaxLength(1000)
  notes?: string;
}

export class ReturnLoanDto {
  @IsOptional()
  @IsString()
  @Matches(ISO_DATE_RE, { message: 'returnedDate must be YYYY-MM-DD' })
  returnedDate?: string;

  @IsOptional()
  @IsIn(['GOOD', 'FAIR', 'DAMAGED'])
  returnCondition?: 'GOOD' | 'FAIR' | 'DAMAGED';

  @IsOptional()
  @IsString()
  @MaxLength(1000)
  notes?: string;
}

export class RejectLoanDto {
  @IsOptional()
  @IsString()
  @MaxLength(500)
  reason?: string;
}

export class FindLoansQueryDto {
  @IsOptional()
  @IsIn([
    'ALL',
    'REQUESTED',
    'ISSUED',
    'OVERDUE',
    'RETURNED',
    'REJECTED',
    'CANCELLED',
  ])
  status?: string;

  @IsOptional()
  @IsString()
  @Matches(ISO_DATE_RE)
  date?: string;

  @IsOptional()
  @IsString()
  @Matches(ISO_DATE_RE)
  from?: string;

  @IsOptional()
  @IsString()
  @Matches(ISO_DATE_RE)
  to?: string;

  @IsOptional()
  @IsString()
  @MaxLength(64)
  departmentId?: string;

  @IsOptional()
  @IsString()
  @MaxLength(40)
  employeeNo?: string;

  @IsOptional()
  @IsString()
  @MaxLength(120)
  search?: string;
}
