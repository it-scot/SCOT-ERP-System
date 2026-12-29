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
  ValidateIf,
} from 'class-validator';

const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const BOOK_CODE_RE = /^[A-Za-z0-9._-]{1,40}$/;

const trimString = ({ value }: { value: unknown }) =>
  typeof value === 'string' ? value.trim() : value;

const trimNullableString = ({ value }: { value: unknown }) =>
  value === null ? null : typeof value === 'string' ? value.trim() : value;

export class FindBooksQueryDto {
  @IsOptional()
  @Transform(trimString)
  @IsString()
  @MaxLength(120)
  search?: string;

  @IsOptional()
  @Transform(trimString)
  @IsString()
  @MaxLength(120)
  category?: string;

  @IsOptional()
  @Transform(trimString)
  @IsString()
  @MaxLength(120)
  bookClass?: string;

  @IsOptional()
  @Transform(trimString)
  @IsString()
  @MaxLength(120)
  subClass?: string;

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
  @Transform(trimString)
  @ValidateIf((_, v) => v !== undefined && v !== '')
  @IsString()
  @Matches(BOOK_CODE_RE, {
    message: 'Book code may contain only letters, numbers, ., _, and -',
  })
  bookCode?: string;

  @Transform(trimString)
  @IsString()
  @IsNotEmpty({ message: 'Book title is required' })
  @MaxLength(200)
  title!: string;

  @Transform(trimString)
  @IsString()
  @IsNotEmpty({ message: 'Author name is required' })
  @MaxLength(160)
  author!: string;

  @IsOptional()
  @Transform(trimString)
  @IsString()
  @MaxLength(40)
  isbn?: string;

  @IsOptional()
  @Transform(trimString)
  @IsString()
  @MaxLength(120)
  category?: string;

  @IsOptional()
  @Transform(trimString)
  @IsString()
  @MaxLength(120)
  bookClass?: string;

  @IsOptional()
  @Transform(trimString)
  @IsString()
  @MaxLength(120)
  subClass?: string;

  @IsOptional()
  @Transform(trimString)
  @IsString()
  @MaxLength(120)
  publisher?: string;

  @IsOptional()
  @Transform(({ value }) =>
    value === null || value === '' || value === undefined
      ? undefined
      : Number(value),
  )
  @ValidateIf((_, v) => v !== undefined)
  @IsInt()
  @Min(1450)
  @Max(2100)
  publicationYear?: number;

  @IsOptional()
  @Transform(trimString)
  @IsString()
  @MaxLength(60)
  edition?: string;

  @IsOptional()
  @Transform(trimString)
  @IsString()
  @MaxLength(60)
  language?: string;

  @IsOptional()
  @Transform(trimString)
  @IsString()
  @MaxLength(80)
  shelfLocation?: string;

  @IsOptional()
  @Transform(trimString)
  @IsString()
  @MaxLength(2000)
  description?: string;

  @IsOptional()
  @IsString()
  @MaxLength(4_000_000)
  coverImageUrl?: string;

  @IsOptional()
  @Transform(trimString)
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
  @Transform(trimString)
  @ValidateIf((_, v) => v !== undefined && v !== '')
  @IsString()
  @Matches(BOOK_CODE_RE, {
    message: 'Book code may contain only letters, numbers, ., _, and -',
  })
  bookCode?: string;

  @IsOptional()
  @Transform(trimString)
  @IsString()
  @IsNotEmpty({ message: 'Book title cannot be empty' })
  @MaxLength(200)
  title?: string;

  @IsOptional()
  @Transform(trimString)
  @IsString()
  @IsNotEmpty({ message: 'Author name cannot be empty' })
  @MaxLength(160)
  author?: string;

  @IsOptional()
  @Transform(trimString)
  @IsString()
  @MaxLength(40)
  isbn?: string;

  @IsOptional()
  @Transform(trimString)
  @IsString()
  @MaxLength(120)
  category?: string;

  @IsOptional()
  @Transform(trimNullableString)
  @ValidateIf((_, v) => v !== null && v !== undefined)
  @IsString()
  @MaxLength(120)
  bookClass?: string | null;

  @IsOptional()
  @Transform(trimNullableString)
  @ValidateIf((_, v) => v !== null && v !== undefined)
  @IsString()
  @MaxLength(120)
  subClass?: string | null;

  @IsOptional()
  @Transform(trimString)
  @IsString()
  @MaxLength(120)
  publisher?: string;

  @IsOptional()
  @Transform(({ value }) =>
    value === null || value === ''
      ? null
      : value === undefined
        ? undefined
        : Number(value),
  )
  @ValidateIf((_, v) => v !== null && v !== undefined)
  @IsInt()
  @Min(1450)
  @Max(2100)
  publicationYear?: number | null;

  @IsOptional()
  @Transform(trimString)
  @IsString()
  @MaxLength(60)
  edition?: string;

  @IsOptional()
  @Transform(trimString)
  @IsString()
  @MaxLength(60)
  language?: string;

  @IsOptional()
  @Transform(trimString)
  @IsString()
  @MaxLength(80)
  shelfLocation?: string;

  @IsOptional()
  @Transform(trimString)
  @IsString()
  @MaxLength(2000)
  description?: string;

  @IsOptional()
  @ValidateIf((_, v) => v !== null && v !== undefined)
  @IsString()
  @MaxLength(4_000_000)
  coverImageUrl?: string | null;

  @IsOptional()
  @Transform(trimString)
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
  @Transform(trimString)
  @IsString()
  @IsNotEmpty()
  @MaxLength(64)
  bookId!: string;

  @IsOptional()
  @Transform(trimString)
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
  @Transform(trimString)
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
  @Transform(trimString)
  @IsString()
  @MaxLength(1000)
  notes?: string;
}

export class RejectLoanDto {
  @IsOptional()
  @Transform(trimString)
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
  @Transform(trimString)
  @IsString()
  @MaxLength(64)
  departmentId?: string;

  @IsOptional()
  @Transform(trimString)
  @IsString()
  @MaxLength(40)
  employeeNo?: string;

  @IsOptional()
  @Transform(trimString)
  @IsString()
  @MaxLength(120)
  search?: string;
}
