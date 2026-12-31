import { createHash } from 'crypto';
import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  Logger,
  NotFoundException,
  OnModuleInit,
} from '@nestjs/common';
import { EmploymentStatus, NotificationType } from '@prisma/client';
import { INACTIVE_EMPLOYMENT_STATUSES } from '../common/exit-cleanup';
import { assertUpload, decodeDataUrl } from '../files/file-policy';
import { NotificationsService } from '../notifications/notifications.service';
import { PrismaService } from '../prisma/prisma.service';
import { SettingsService } from '../settings/settings.service';
import {
  CreateBookDto,
  CreateLoanRequestDto,
  FindBooksQueryDto,
  FindLoansQueryDto,
  HandoverLoanDto,
  RejectLoanDto,
  ReturnLoanDto,
  UpdateBookDto,
} from './dto/library.dto';
import { LibraryDbService } from './library-db.service';

export const LIBRARIAN_EMPLOYEE_NO = '147';
export const DEFAULT_LIBRARY_CATEGORY =
  '000 - Computer Science, Information & General Works';
const CATEGORIES_CACHE_TTL_MS = 5 * 60_000;
const LIBRARIAN_CACHE_TTL_MS = 60_000;

export function normalizeEmployeeNo(value: string | null | undefined): string {
  const trimmed = (value ?? '').trim().toUpperCase();
  if (!trimmed) return '';
  if (/^\d+$/.test(trimmed)) {
    return trimmed.replace(/^0+/, '') || '0';
  }
  return trimmed;
}

export function isLibrarianEmployee(
  employeeId: string | null | undefined,
): boolean {
  return normalizeEmployeeNo(employeeId) === LIBRARIAN_EMPLOYEE_NO;
}

export function colomboDateToday(): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Colombo',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date());
}

export function assertValidIsoDate(value: string, label = 'date'): string {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    throw new BadRequestException(`${label} must be YYYY-MM-DD`);
  }
  const dt = new Date(`${value}T00:00:00.000Z`);
  if (Number.isNaN(dt.getTime()) || dt.toISOString().slice(0, 10) !== value) {
    throw new BadRequestException(`${label} (${value}) is not a valid date`);
  }
  return value;
}

export function addDaysIso(isoDate: string, days: number): string {
  const dt = new Date(`${isoDate}T00:00:00.000Z`);
  dt.setUTCDate(dt.getUTCDate() + days);
  return dt.toISOString().slice(0, 10);
}

export function diffDaysIso(fromIso: string, toIso: string): number {
  const a = new Date(`${fromIso}T00:00:00.000Z`).getTime();
  const b = new Date(`${toIso}T00:00:00.000Z`).getTime();
  return Math.round((b - a) / 86_400_000);
}

function escapeLike(raw: string): string {
  return raw.replace(/[\\%_]/g, '\\$&');
}

function isPgUniqueViolation(err: unknown): boolean {
  return (
    typeof err === 'object' &&
    err !== null &&
    'code' in err &&
    (err as { code?: string }).code === '23505'
  );
}

function coverEndpointUrl(
  bookId: string,
  coverEtag: string | null | undefined,
): string | null {
  if (!coverEtag) return null;
  return `/api/library/books/${bookId}/cover?v=${coverEtag}`;
}

type BookMetaRow = {
  id: string;
  book_code: string;
  title: string;
  author: string;
  isbn: string | null;
  category: string;
  book_class: string | null;
  sub_class: string | null;
  publisher: string | null;
  publication_year: number | null;
  edition: string | null;
  language: string;
  shelf_location: string | null;
  description: string | null;
  cover_etag: string | null;
  total_qty: number;
  available_qty: number;
  is_active: boolean;
  created_at: Date | string;
  updated_at: Date | string;
};

export type LibraryClassificationFacet = {
  category: string;
  bookClass: string | null;
  subClass: string | null;
  count: number;
};

type LoanJoinRow = {
  id: string;
  loan_no: string;
  book_id: string;
  book_code: string;
  book_title: string;
  book_author: string;
  book_category: string;
  book_class: string | null;
  book_sub_class: string | null;
  book_isbn: string | null;
  book_shelf_location: string | null;
  book_cover_etag: string | null;
  book_available_qty: number;
  book_total_qty: number;
  user_id: string;
  employee_no: string | null;
  employee_name: string;
  employee_email: string | null;
  department_id: string | null;
  department_name: string | null;
  status: string;
  request_notes: string | null;
  requested_at: Date | string;
  handover_date: string | null;
  due_date: string | null;
  duration_days: number | null;
  issued_at: Date | string | null;
  issued_by_id: string | null;
  issued_by_name: string | null;
  handover_notes: string | null;
  reminder_sent_at: Date | string | null;
  returned_date: string | null;
  returned_at: Date | string | null;
  returned_by_id: string | null;
  returned_by_name: string | null;
  return_condition: string | null;
  return_notes: string | null;
  rejected_at: Date | string | null;
  rejection_reason: string | null;
};

function toIso(value: Date | string | null | undefined): string | null {
  if (!value) return null;
  if (value instanceof Date) {
    return Number.isNaN(value.getTime()) ? null : value.toISOString();
  }
  const s = String(value).trim();
  return s || null;
}

const BOOK_META_COLS = `
  b.id,
  b.book_code,
  b.title,
  b.author,
  b.isbn,
  b.category,
  b.book_class,
  b.sub_class,
  b.publisher,
  b.publication_year,
  b.edition,
  b.language,
  b.shelf_location,
  b.description,
  b.cover_etag,
  b.total_qty,
  b.available_qty,
  b.is_active,
  b.created_at,
  b.updated_at
`;

const LOAN_WITH_COVER_COLS = `
  l.id,
  l.loan_no,
  l.book_id,
  b.book_code,
  b.title AS book_title,
  b.author AS book_author,
  b.category AS book_category,
  b.book_class AS book_class,
  b.sub_class AS book_sub_class,
  b.isbn AS book_isbn,
  b.shelf_location AS book_shelf_location,
  b.cover_etag AS book_cover_etag,
  b.available_qty AS book_available_qty,
  b.total_qty AS book_total_qty,
  l.user_id,
  l.employee_no,
  l.employee_name,
  l.employee_email,
  l.department_id,
  l.department_name,
  l.status,
  l.request_notes,
  l.requested_at,
  to_char(l.handover_date, 'YYYY-MM-DD') AS handover_date,
  to_char(l.due_date, 'YYYY-MM-DD') AS due_date,
  l.duration_days,
  l.issued_at,
  l.issued_by_id,
  l.issued_by_name,
  l.handover_notes,
  l.reminder_sent_at,
  to_char(l.returned_date, 'YYYY-MM-DD') AS returned_date,
  l.returned_at,
  l.returned_by_id,
  l.returned_by_name,
  l.return_condition,
  l.return_notes,
  l.rejected_at,
  l.rejection_reason
`;

/** Records/export never render book cover thumbnails — omit cover columns completely. */
const LOAN_RECORDS_COLS = LOAN_WITH_COVER_COLS.replace(
  'b.cover_etag AS book_cover_etag,',
  'NULL::text AS book_cover_etag,',
);

function mapBook(row: BookMetaRow, myActiveLoanStatus?: string | null) {
  return {
    id: row.id,
    bookCode: row.book_code,
    title: row.title,
    author: row.author,
    isbn: row.isbn,
    category: row.category,
    bookClass: row.book_class ?? null,
    subClass: row.sub_class ?? null,
    publisher: row.publisher,
    publicationYear: row.publication_year,
    edition: row.edition,
    language: row.language,
    shelfLocation: row.shelf_location,
    description: row.description,
    coverImageUrl: coverEndpointUrl(row.id, row.cover_etag),
    totalQty: Number(row.total_qty),
    availableQty: Number(row.available_qty),
    issuedQty: Math.max(0, Number(row.total_qty) - Number(row.available_qty)),
    isActive: Boolean(row.is_active),
    myActiveLoanStatus: myActiveLoanStatus ?? null,
    createdAt: toIso(row.created_at),
    updatedAt: toIso(row.updated_at),
  };
}

function mapLoan(row: LoanJoinRow, today: string) {
  const dueDate = row.due_date ?? null;
  const handoverDate = row.handover_date ?? null;
  const returnedDate = row.returned_date ?? null;
  const daysRemaining =
    row.status === 'ISSUED' && dueDate ? diffDaysIso(today, dueDate) : null;
  const isOverdue = daysRemaining !== null && daysRemaining < 0;
  const isDueToday = daysRemaining === 0;
  const isDueTomorrow = daysRemaining === 1;

  return {
    id: row.id,
    loanNo: row.loan_no,
    bookId: row.book_id,
    book: {
      id: row.book_id,
      bookCode: row.book_code,
      title: row.book_title,
      author: row.book_author,
      category: row.book_category,
      bookClass: row.book_class ?? null,
      subClass: row.book_sub_class ?? null,
      isbn: row.book_isbn,
      shelfLocation: row.book_shelf_location,
      coverImageUrl: coverEndpointUrl(row.book_id, row.book_cover_etag),
      availableQty: Number(row.book_available_qty),
      totalQty: Number(row.book_total_qty),
    },
    userId: row.user_id,
    employeeNo: row.employee_no,
    employeeName: row.employee_name,
    employeeEmail: row.employee_email,
    departmentId: row.department_id,
    departmentName: row.department_name,
    status: row.status as
      'REQUESTED' | 'ISSUED' | 'RETURNED' | 'REJECTED' | 'CANCELLED',
    effectiveStatus: isOverdue ? 'OVERDUE' : row.status,
    requestNotes: row.request_notes,
    requestedAt: toIso(row.requested_at),
    handoverDate,
    dueDate,
    durationDays: row.duration_days !== null ? Number(row.duration_days) : null,
    issuedAt: toIso(row.issued_at),
    issuedById: row.issued_by_id,
    issuedByName: row.issued_by_name,
    handoverNotes: row.handover_notes,
    reminderSentAt: toIso(row.reminder_sent_at),
    returnedDate,
    returnedAt: toIso(row.returned_at),
    returnedById: row.returned_by_id,
    returnedByName: row.returned_by_name,
    returnCondition: row.return_condition,
    returnNotes: row.return_notes,
    rejectedAt: toIso(row.rejected_at),
    rejectionReason: row.rejection_reason,
    daysRemaining,
    isOverdue,
    isDueToday,
    isDueTomorrow,
  };
}

type DecodedCover = {
  bytes: Buffer;
  mime: string;
  etag: string;
};

@Injectable()
export class LibraryService implements OnModuleInit {
  private readonly logger = new Logger(LibraryService.name);
  private classificationCache: {
    expires: number;
    categories: string[];
    facets: LibraryClassificationFacet[];
  } | null = null;
  private librarianIdsCache: { expires: number; ids: string[] } | null = null;
  private classificationColumnsReady = false;
  private ensureColumnsPromise: Promise<void> | null = null;

  constructor(
    private readonly prisma: PrismaService,
    private readonly libraryDb: LibraryDbService,
    private readonly notifications: NotificationsService,
    private readonly settings: SettingsService,
  ) {}

  async onModuleInit(): Promise<void> {
    if (!this.libraryDb.isConfigured()) return;
    await this.ensureClassificationColumns();
  }

  private async ensureClassificationColumns(): Promise<void> {
    if (this.classificationColumnsReady || !this.libraryDb.isConfigured()) {
      return;
    }
    if (!this.ensureColumnsPromise) {
      this.ensureColumnsPromise = (async () => {
        try {
          const check = await this.libraryDb.query<{ column_name: string }>(
            `SELECT column_name
             FROM information_schema.columns
             WHERE table_schema = 'public'
               AND table_name = 'library_books'
               AND column_name IN ('book_class', 'sub_class')`,
          );
          const found = new Set(check.rows.map((r) => r.column_name));
          if (!found.has('book_class')) {
            await this.libraryDb.query(
              `ALTER TABLE library_books ADD COLUMN IF NOT EXISTS book_class TEXT`,
            );
          }
          if (!found.has('sub_class')) {
            await this.libraryDb.query(
              `ALTER TABLE library_books ADD COLUMN IF NOT EXISTS sub_class TEXT`,
            );
          }
          this.classificationColumnsReady = true;
        } catch (err) {
          this.logger.warn(
            `Could not verify/add library classification columns: ${err instanceof Error ? err.message : String(err)}`,
          );
        } finally {
          this.ensureColumnsPromise = null;
        }
      })();
    }
    await this.ensureColumnsPromise;
  }

  private invalidateCategoriesCache() {
    this.classificationCache = null;
  }

  private async safeNotify(
    task: () => Promise<unknown>,
    context: string,
  ): Promise<void> {
    try {
      await task();
    } catch (err) {
      this.logger.warn(
        `Library notification failed (${context}): ${err instanceof Error ? err.message : String(err)}`,
      );
    }
  }

  /** Slim actor check for read-only routes (no department JOIN). */
  private async requireActorBrief(actorUserId: string) {
    const user = await this.prisma.user.findUnique({
      where: { id: actorUserId },
      select: {
        id: true,
        employeeId: true,
        fullName: true,
        status: true,
      },
    });
    if (!user) throw new NotFoundException('User not found');
    if (
      user.status === EmploymentStatus.RESIGNED ||
      user.status === EmploymentStatus.TERMINATED ||
      user.status === EmploymentStatus.DISMISSED
    ) {
      throw new ForbiddenException('Inactive accounts cannot access Library');
    }
    return user;
  }

  /** Full actor profile for creating loan requests with department snapshot. */
  private async requireActorFull(actorUserId: string) {
    const user = await this.prisma.user.findUnique({
      where: { id: actorUserId },
      select: {
        id: true,
        email: true,
        employeeId: true,
        fullName: true,
        status: true,
        departmentId: true,
        department: { select: { id: true, name: true } },
      },
    });
    if (!user) throw new NotFoundException('User not found');
    if (
      user.status === EmploymentStatus.RESIGNED ||
      user.status === EmploymentStatus.TERMINATED ||
      user.status === EmploymentStatus.DISMISSED
    ) {
      throw new ForbiddenException('Inactive accounts cannot access Library');
    }
    return user;
  }

  private async requireLibrarian(actorUserId: string) {
    const actor = await this.requireActorBrief(actorUserId);
    if (!isLibrarianEmployee(actor.employeeId)) {
      throw new ForbiddenException(
        'Only the Campus Librarian (Emp No 147) can manage the library',
      );
    }
    return actor;
  }

  private async findLibrarianIds(): Promise<string[]> {
    if (this.librarianIdsCache && this.librarianIdsCache.expires > Date.now()) {
      return this.librarianIdsCache.ids;
    }
    const candidates = await this.prisma.user.findMany({
      where: {
        employeeId: { contains: LIBRARIAN_EMPLOYEE_NO },
        status: {
          notIn: [
            EmploymentStatus.RESIGNED,
            EmploymentStatus.TERMINATED,
            EmploymentStatus.DISMISSED,
          ],
        },
      },
      select: { id: true, employeeId: true },
    });
    const ids = candidates
      .filter((u) => isLibrarianEmployee(u.employeeId))
      .map((u) => u.id);
    this.librarianIdsCache = {
      expires: Date.now() + LIBRARIAN_CACHE_TTL_MS,
      ids,
    };
    return ids;
  }

  private async getClassificationCatalog(): Promise<{
    categories: string[];
    facets: LibraryClassificationFacet[];
  }> {
    if (
      this.classificationCache &&
      this.classificationCache.expires > Date.now()
    ) {
      return {
        categories: this.classificationCache.categories,
        facets: this.classificationCache.facets,
      };
    }
    const res = await this.libraryDb.query<{
      category: string;
      book_class: string | null;
      sub_class: string | null;
      count: string | number;
    }>(
      `SELECT category, book_class, sub_class, COUNT(*)::int AS count
       FROM library_books
       WHERE is_active = TRUE
       GROUP BY category, book_class, sub_class
       ORDER BY category ASC, book_class ASC NULLS LAST, sub_class ASC NULLS LAST`,
    );
    const facets: LibraryClassificationFacet[] = res.rows.map((r) => ({
      category: r.category,
      bookClass: r.book_class ?? null,
      subClass: r.sub_class ?? null,
      count: Number(r.count ?? 0),
    }));
    const categories = Array.from(new Set(facets.map((f) => f.category))).sort(
      (a, b) => a.localeCompare(b),
    );
    this.classificationCache = {
      expires: Date.now() + CATEGORIES_CACHE_TTL_MS,
      categories,
      facets,
    };
    return { categories, facets };
  }

  /**
   * Validates uploaded cover data URL via shared file-policy (MIME, magic bytes,
   * size cap, ClamAV) and returns raw bytes + MIME + SHA-256 ETag.
   * Arbitrary external http(s) URLs are rejected to prevent SSRF/tracking/CSP issues.
   */
  private async decodeAndValidateCover(
    coverImageUrl: string | null | undefined,
    fileName?: string,
  ): Promise<DecodedCover | null> {
    const trimmed = coverImageUrl?.trim() ?? '';
    if (!trimmed) return null;
    if (!trimmed.startsWith('data:')) {
      throw new BadRequestException(
        'Book cover must be an uploaded JPG, PNG, or WebP image',
      );
    }
    const decoded = decodeDataUrl(trimmed);
    if (!decoded) {
      throw new BadRequestException('Invalid book cover image data');
    }
    const extByMime: Record<string, string> = {
      'image/jpeg': '.jpg',
      'image/png': '.png',
      'image/webp': '.webp',
    };
    const ext = extByMime[decoded.mime.toLowerCase()];
    if (!ext) {
      throw new BadRequestException(
        'Book cover must be a JPG, PNG, or WebP image',
      );
    }
    const baseName = (fileName?.trim() || 'book-cover').replace(/\.[^.]+$/, '');
    const normalizedFileName = `${baseName || 'book-cover'}${ext}`;
    const limits = await this.settings.getUploadLimits();
    await assertUpload({
      kind: 'photo',
      fileName: normalizedFileName,
      dataUrl: trimmed,
      maxSizeMB: limits.maxPhotoSizeMB,
    });
    const etag = createHash('sha256')
      .update(decoded.bytes)
      .digest('hex')
      .slice(0, 16);
    return {
      bytes: decoded.bytes,
      mime: decoded.mime,
      etag,
    };
  }

  private async nextBookCode(
    queryFn: (
      sql: string,
      params?: unknown[],
    ) => Promise<{ rows: Array<{ seq: string | number }> }>,
  ): Promise<string> {
    const res = await queryFn(`SELECT nextval('library_book_code_seq') AS seq`);
    const num = Number(res.rows[0]?.seq ?? 1);
    return `LIB-${String(num).padStart(4, '0')}`;
  }

  private async nextLoanNo(
    year: number,
    queryFn: (
      sql: string,
      params?: unknown[],
    ) => Promise<{ rows: Array<{ last_seq: number }> }>,
  ): Promise<string> {
    const res = await queryFn(
      `INSERT INTO library_loan_counters (year, last_seq)
       VALUES ($1, 1)
       ON CONFLICT (year) DO UPDATE
         SET last_seq = library_loan_counters.last_seq + 1
       RETURNING last_seq`,
      [year],
    );
    const num = Number(res.rows[0]?.last_seq ?? 1);
    return `LN-${year}-${String(num).padStart(4, '0')}`;
  }

  // ────────────────────────────── Binary Cover Endpoint ──────────────────────────────

  async getBookCover(bookId: string): Promise<{
    bytes: Buffer;
    mime: string;
    etag: string;
  } | null> {
    const res = await this.libraryDb.query<{
      cover_data: Buffer | null;
      cover_mime: string | null;
      cover_etag: string | null;
      cover_image_url: string | null;
    }>(
      `SELECT cover_data, cover_mime, cover_etag, cover_image_url
       FROM library_books
       WHERE id = $1
       LIMIT 1`,
      [bookId],
    );
    const row = res.rows[0];
    if (!row) return null;

    if (row.cover_data && row.cover_mime && row.cover_etag) {
      return {
        bytes: row.cover_data,
        mime: row.cover_mime,
        etag: row.cover_etag,
      };
    }

    // Legacy fallback if a row still has data URL in cover_image_url
    if (row.cover_image_url?.startsWith('data:')) {
      const decoded = decodeDataUrl(row.cover_image_url);
      if (decoded) {
        const etag =
          row.cover_etag ||
          createHash('sha256').update(decoded.bytes).digest('hex').slice(0, 16);
        return { bytes: decoded.bytes, mime: decoded.mime, etag };
      }
    }
    return null;
  }

  // ────────────────────────────── Books Catalog ──────────────────────────────

  async listBooks(actorUserId: string, query: FindBooksQueryDto) {
    await this.ensureClassificationColumns();
    const actor = await this.requireActorBrief(actorUserId);
    const librarian = isLibrarianEmployee(actor.employeeId);
    const includeArchived = librarian && Boolean(query.includeArchived);

    const conditions: string[] = [];
    const params: unknown[] = [];

    if (!includeArchived) {
      conditions.push(`b.is_active = TRUE`);
    }
    if (query.category && query.category !== 'ALL') {
      params.push(query.category.trim());
      conditions.push(`LOWER(b.category) = LOWER($${params.length})`);
    }
    if (query.bookClass && query.bookClass !== 'ALL') {
      params.push(query.bookClass.trim());
      conditions.push(
        `LOWER(COALESCE(b.book_class, '')) = LOWER($${params.length})`,
      );
    }
    if (query.subClass && query.subClass !== 'ALL') {
      params.push(query.subClass.trim());
      conditions.push(
        `LOWER(COALESCE(b.sub_class, '')) = LOWER($${params.length})`,
      );
    }
    let orderSql = `ORDER BY b.is_active DESC, b.created_at DESC, b.book_code ASC, b.title ASC`;

    if (query.search?.trim()) {
      const rawSearch = query.search.trim();
      const escaped = escapeLike(rawSearch);
      params.push(`%${escaped}%`);
      const likeParam = `$${params.length}`;

      params.push(rawSearch.toUpperCase());
      const exactParam = `$${params.length}`;

      params.push(`${escaped.toUpperCase()}%`);
      const prefixParam = `$${params.length}`;

      const numericAccNorm = /^\d+$/.test(rawSearch)
        ? rawSearch.replace(/^0+/, '') || '0'
        : '';

      if (numericAccNorm) {
        params.push(numericAccNorm);
        const normParam = `$${params.length}`;
        conditions.push(
          `(UPPER(b.book_code) = ${exactParam} OR (b.book_code ~ '^[0-9]+$' AND COALESCE(NULLIF(LTRIM(b.book_code, '0'), ''), '0') = ${normParam}) OR (b.title || ' ' || b.author || ' ' || b.book_code || ' ' || COALESCE(b.isbn, '') || ' ' || b.category || ' ' || COALESCE(b.book_class, '') || ' ' || COALESCE(b.sub_class, '')) ILIKE ${likeParam} ESCAPE '\\' OR COALESCE(b.description, '') ILIKE ${likeParam} ESCAPE '\\')`,
        );
        orderSql = `ORDER BY
          CASE
            WHEN UPPER(b.book_code) = ${exactParam} THEN 0
            WHEN b.book_code ~ '^[0-9]+$' AND COALESCE(NULLIF(LTRIM(b.book_code, '0'), ''), '0') = ${normParam} THEN 1
            WHEN UPPER(b.book_code) LIKE ${prefixParam} ESCAPE '\\' THEN 2
            WHEN b.book_code ILIKE ${likeParam} ESCAPE '\\' THEN 3
            ELSE 4
          END ASC,
          b.is_active DESC,
          b.book_code ASC,
          b.title ASC`;
      } else {
        conditions.push(
          `(UPPER(b.book_code) = ${exactParam} OR (b.title || ' ' || b.author || ' ' || b.book_code || ' ' || COALESCE(b.isbn, '') || ' ' || b.category || ' ' || COALESCE(b.book_class, '') || ' ' || COALESCE(b.sub_class, '')) ILIKE ${likeParam} ESCAPE '\\' OR COALESCE(b.description, '') ILIKE ${likeParam} ESCAPE '\\')`,
        );
        orderSql = `ORDER BY
          CASE
            WHEN UPPER(b.book_code) = ${exactParam} THEN 0
            WHEN UPPER(b.book_code) LIKE ${prefixParam} ESCAPE '\\' THEN 1
            WHEN b.book_code ILIKE ${likeParam} ESCAPE '\\' THEN 2
            ELSE 3
          END ASC,
          b.is_active DESC,
          b.book_code ASC,
          b.title ASC`;
      }
    }

    const whereSql =
      conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';

    const [booksRes, classificationCatalog, myLoansRes, catalogTotalsRes] =
      await Promise.all([
        this.libraryDb.query<BookMetaRow>(
          `SELECT ${BOOK_META_COLS}
           FROM library_books b
           ${whereSql}
           ${orderSql}
           LIMIT 2500`,
          params,
        ),
        this.getClassificationCatalog(),
        this.libraryDb.query<{ book_id: string; status: string }>(
          `SELECT book_id, status
           FROM library_loans
           WHERE user_id = $1 AND status IN ('REQUESTED', 'ISSUED')`,
          [actor.id],
        ),
        this.libraryDb.query<{
          total_titles: string;
          total_copies: string;
          available_copies: string;
        }>(
          `SELECT
             COUNT(*)::text AS total_titles,
             COALESCE(SUM(total_qty), 0)::text AS total_copies,
             COALESCE(SUM(available_qty), 0)::text AS available_copies
           FROM library_books
           WHERE is_active = TRUE`,
        ),
      ]);

    const myLoanMap = new Map<string, string>();
    for (const row of myLoansRes.rows) {
      myLoanMap.set(row.book_id, row.status);
    }

    const books = booksRes.rows.map((row) =>
      mapBook(row, myLoanMap.get(row.id) ?? null),
    );
    const totals = catalogTotalsRes.rows[0];
    const totalTitles = Number(totals?.total_titles ?? 0);
    const totalCopies = Number(totals?.total_copies ?? 0);
    const availableCopies = Number(totals?.available_copies ?? 0);

    return {
      isLibrarian: librarian,
      books,
      categories: classificationCatalog.categories,
      classificationFacets: classificationCatalog.facets,
      summary: {
        totalTitles,
        totalCopies,
        availableCopies,
        issuedCopies: Math.max(0, totalCopies - availableCopies),
      },
    };
  }

  async createBook(actorUserId: string, dto: CreateBookDto) {
    await this.ensureClassificationColumns();
    const actor = await this.requireLibrarian(actorUserId);
    const cover = await this.decodeAndValidateCover(
      dto.coverImageUrl,
      dto.coverFileName,
    );

    try {
      const book = await this.libraryDb.withTransaction(async (client) => {
        const manualCode = dto.bookCode?.trim().toUpperCase();
        const code =
          manualCode || (await this.nextBookCode((s, p) => client.query(s, p)));

        const inserted = await client.query<BookMetaRow>(
          `INSERT INTO library_books (
             book_code, title, author, isbn, category, book_class, sub_class,
             publisher, publication_year, edition, language, shelf_location,
             description, cover_image_url, cover_etag, cover_mime, cover_data,
             total_qty, available_qty, created_by_id, updated_by_id
           ) VALUES (
             $1, $2, $3, $4, $5, $6, $7,
             $8, $9, $10, $11, $12,
             $13, NULL, $14, $15, $16,
             $17, $17, $18, $18
           )
           RETURNING ${BOOK_META_COLS.replace(/b\./g, '')}`,
          [
            code,
            dto.title.trim(),
            dto.author.trim(),
            dto.isbn?.trim() || null,
            dto.category?.trim() || DEFAULT_LIBRARY_CATEGORY,
            dto.bookClass?.trim() || null,
            dto.subClass?.trim() || null,
            dto.publisher?.trim() || null,
            dto.publicationYear ?? null,
            dto.edition?.trim() || null,
            dto.language?.trim() || 'English',
            dto.shelfLocation?.trim() || null,
            dto.description?.trim() || null,
            cover?.etag ?? null,
            cover?.mime ?? null,
            cover?.bytes ?? null,
            dto.totalQty,
            actor.id,
          ],
        );
        return inserted.rows[0];
      });

      this.invalidateCategoriesCache();
      return mapBook(book, null);
    } catch (err) {
      if (isPgUniqueViolation(err)) {
        throw new ConflictException(
          `Book code ${dto.bookCode?.trim().toUpperCase() || ''} already exists`,
        );
      }
      throw err;
    }
  }

  async updateBook(actorUserId: string, bookId: string, dto: UpdateBookDto) {
    await this.ensureClassificationColumns();
    const actor = await this.requireLibrarian(actorUserId);

    // Treat existing cover endpoint URL as "unchanged" during edits
    const incomingCover = dto.coverImageUrl;
    const isUnchangedEndpointUrl =
      typeof incomingCover === 'string' &&
      incomingCover.includes(`/api/library/books/${bookId}/cover`);

    let coverUpdate: {
      changed: boolean;
      cover: DecodedCover | null;
    } = { changed: false, cover: null };

    if (incomingCover !== undefined && !isUnchangedEndpointUrl) {
      coverUpdate = {
        changed: true,
        cover: await this.decodeAndValidateCover(
          incomingCover,
          dto.coverFileName,
        ),
      };
    }

    try {
      const updated = await this.libraryDb.withTransaction(async (client) => {
        const existingRes = await client.query<BookMetaRow>(
          `SELECT ${BOOK_META_COLS} FROM library_books b WHERE b.id = $1 FOR UPDATE`,
          [bookId],
        );
        const existing = existingRes.rows[0];
        if (!existing) throw new NotFoundException('Book not found');

        const issuedNow = Math.max(
          0,
          Number(existing.total_qty) - Number(existing.available_qty),
        );

        let nextTotal = Number(existing.total_qty);
        let nextAvailable = Number(existing.available_qty);
        if (dto.totalQty !== undefined) {
          if (dto.totalQty < issuedNow) {
            throw new BadRequestException(
              `Total quantity cannot be less than ${issuedNow} currently issued copy(ies)`,
            );
          }
          nextTotal = dto.totalQty;
          nextAvailable = dto.totalQty - issuedNow;
        }

        if (dto.isActive === false && existing.is_active) {
          const activeRes = await client.query<{ has_active: boolean }>(
            `SELECT EXISTS(
               SELECT 1 FROM library_loans
               WHERE book_id = $1 AND status IN ('REQUESTED', 'ISSUED')
             ) AS has_active`,
            [bookId],
          );
          if (activeRes.rows[0]?.has_active) {
            throw new BadRequestException(
              'Cannot archive a book with pending requests or currently borrowed copies',
            );
          }
        }

        const nextCode = dto.bookCode?.trim()
          ? dto.bookCode.trim().toUpperCase()
          : existing.book_code;

        const coverClause = coverUpdate.changed
          ? `, cover_image_url = NULL, cover_etag = $18, cover_mime = $19, cover_data = $20`
          : '';

        const params: unknown[] = [
          nextCode,
          dto.title !== undefined ? dto.title.trim() : existing.title,
          dto.author !== undefined ? dto.author.trim() : existing.author,
          dto.isbn !== undefined ? dto.isbn.trim() || null : existing.isbn,
          dto.category !== undefined
            ? dto.category.trim() || DEFAULT_LIBRARY_CATEGORY
            : existing.category,
          dto.bookClass !== undefined
            ? dto.bookClass?.trim() || null
            : existing.book_class,
          dto.subClass !== undefined
            ? dto.subClass?.trim() || null
            : existing.sub_class,
          dto.publisher !== undefined
            ? dto.publisher.trim() || null
            : existing.publisher,
          dto.publicationYear !== undefined
            ? dto.publicationYear
            : existing.publication_year,
          dto.edition !== undefined
            ? dto.edition.trim() || null
            : existing.edition,
          dto.language !== undefined
            ? dto.language.trim() || 'English'
            : existing.language,
          dto.shelfLocation !== undefined
            ? dto.shelfLocation.trim() || null
            : existing.shelf_location,
          dto.description !== undefined
            ? dto.description.trim() || null
            : existing.description,
          nextTotal,
          nextAvailable,
          dto.isActive !== undefined ? dto.isActive : existing.is_active,
          actor.id,
        ];

        if (coverUpdate.changed) {
          params.push(
            coverUpdate.cover?.etag ?? null,
            coverUpdate.cover?.mime ?? null,
            coverUpdate.cover?.bytes ?? null,
          );
        }
        params.push(bookId);
        const idParam = `$${params.length}`;

        const res = await client.query<BookMetaRow>(
          `UPDATE library_books
           SET book_code = $1,
               title = $2,
               author = $3,
               isbn = $4,
               category = $5,
               book_class = $6,
               sub_class = $7,
               publisher = $8,
               publication_year = $9,
               edition = $10,
               language = $11,
               shelf_location = $12,
               description = $13,
               total_qty = $14,
               available_qty = $15,
               is_active = $16,
               updated_by_id = $17
               ${coverClause}
           WHERE id = ${idParam}
           RETURNING ${BOOK_META_COLS.replace(/b\./g, '')}`,
          params,
        );
        return res.rows[0];
      });

      this.invalidateCategoriesCache();
      return mapBook(updated, null);
    } catch (err) {
      if (isPgUniqueViolation(err)) {
        throw new ConflictException(
          `Book code ${dto.bookCode?.trim().toUpperCase() || ''} already exists`,
        );
      }
      throw err;
    }
  }

  async deleteBook(actorUserId: string, bookId: string) {
    const actor = await this.requireLibrarian(actorUserId);
    const result = await this.libraryDb.withTransaction(async (client) => {
      const existingRes = await client.query<{
        id: string;
        is_active: boolean;
      }>(`SELECT id, is_active FROM library_books WHERE id = $1 FOR UPDATE`, [
        bookId,
      ]);
      const existing = existingRes.rows[0];
      if (!existing) throw new NotFoundException('Book not found');

      const flagsRes = await client.query<{
        has_active: boolean;
        has_any: boolean;
      }>(
        `SELECT
           EXISTS(
             SELECT 1 FROM library_loans
             WHERE book_id = $1 AND status IN ('REQUESTED', 'ISSUED')
           ) AS has_active,
           EXISTS(
             SELECT 1 FROM library_loans WHERE book_id = $1
           ) AS has_any`,
        [bookId],
      );
      const flags = flagsRes.rows[0];
      if (flags?.has_active) {
        throw new BadRequestException(
          'Cannot remove a book with pending requests or currently borrowed copies',
        );
      }

      if (flags?.has_any) {
        if (!existing.is_active) {
          return {
            id: bookId,
            archived: true,
            deleted: false,
            message:
              'Book is already archived to preserve borrow/return history',
          };
        }
        await client.query(
          `UPDATE library_books SET is_active = FALSE, updated_by_id = $1 WHERE id = $2`,
          [actor.id, bookId],
        );
        return {
          id: bookId,
          archived: true,
          deleted: false,
          message: 'Book archived to preserve borrow/return history',
        };
      }

      await client.query(`DELETE FROM library_books WHERE id = $1`, [bookId]);
      return {
        id: bookId,
        archived: false,
        deleted: true,
        message: 'Book deleted',
      };
    });

    this.invalidateCategoriesCache();
    return result;
  }

  // ────────────────────────────── Employee Loans ──────────────────────────────

  async requestBook(actorUserId: string, dto: CreateLoanRequestDto) {
    await this.ensureClassificationColumns();
    const actor = await this.requireActorFull(actorUserId);
    const today = colomboDateToday();
    const year = Number(today.slice(0, 4));

    let loan: ReturnType<typeof mapLoan>;
    let bookTitle = '';
    let bookCode = '';

    try {
      const result = await this.libraryDb.withTransaction(async (client) => {
        const bookRes = await client.query<{
          id: string;
          book_code: string;
          title: string;
          is_active: boolean;
          available_qty: number;
        }>(
          `SELECT id, book_code, title, is_active, available_qty
           FROM library_books
           WHERE id = $1
           FOR UPDATE`,
          [dto.bookId],
        );
        const book = bookRes.rows[0];
        if (!book || !book.is_active) {
          throw new NotFoundException('Book is not available in the library');
        }
        if (Number(book.available_qty) <= 0) {
          throw new BadRequestException(
            'All copies of this book are currently borrowed',
          );
        }

        const dupRes = await client.query<{ status: string }>(
          `SELECT status FROM library_loans
           WHERE book_id = $1 AND user_id = $2 AND status IN ('REQUESTED', 'ISSUED')
           LIMIT 1`,
          [dto.bookId, actor.id],
        );
        if (dupRes.rows.length > 0) {
          throw new ConflictException(
            dupRes.rows[0].status === 'ISSUED'
              ? 'You already have this book borrowed'
              : 'You already have a pending request for this book',
          );
        }

        const loanNo = await this.nextLoanNo(year, (s, p) =>
          client.query(s, p),
        );

        const inserted = await client.query<LoanJoinRow>(
          `WITH created AS (
             INSERT INTO library_loans (
               loan_no, book_id, user_id, employee_no, employee_name,
               employee_email, department_id, department_name,
               status, request_notes, requested_date
             ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, 'REQUESTED', $9, $10::date)
             RETURNING *
           )
           SELECT ${LOAN_WITH_COVER_COLS}
           FROM created l
           JOIN library_books b ON b.id = l.book_id`,
          [
            loanNo,
            book.id,
            actor.id,
            actor.employeeId?.trim() || null,
            actor.fullName,
            actor.email,
            actor.department?.id ?? actor.departmentId ?? null,
            actor.department?.name ?? null,
            dto.notes?.trim() || null,
            today,
          ],
        );

        return {
          loan: mapLoan(inserted.rows[0], today),
          bookTitle: book.title,
          bookCode: book.book_code,
        };
      });

      loan = result.loan;
      bookTitle = result.bookTitle;
      bookCode = result.bookCode;
    } catch (err) {
      if (isPgUniqueViolation(err)) {
        throw new ConflictException(
          'You already have an active request or borrow for this book',
        );
      }
      throw err;
    }

    // Best-effort real-time notification to Librarian (Harshani, Emp No 147)
    await this.safeNotify(async () => {
      const librarianIds = await this.findLibrarianIds();
      const recipients = librarianIds.filter((id) => id !== actor.id);
      if (recipients.length > 0) {
        await this.notifications.createMany(
          recipients.map((userId) => ({
            userId,
            type: NotificationType.LIBRARY_BOOK_REQUESTED,
            title: 'New library book request',
            message: `${actor.fullName}${actor.employeeId ? ` (Emp ${actor.employeeId})` : ''} requested "${bookTitle}" (${bookCode}).`,
          })),
        );
      }
    }, 'requestBook');

    return loan;
  }

  async cancelMyRequest(actorUserId: string, loanId: string) {
    await this.ensureClassificationColumns();
    const actor = await this.requireActorBrief(actorUserId);
    const today = colomboDateToday();

    const cancelled = await this.libraryDb.withTransaction(async (client) => {
      const res = await client.query<{
        id: string;
        user_id: string;
        status: string;
      }>(
        `SELECT id, user_id, status FROM library_loans WHERE id = $1 FOR UPDATE`,
        [loanId],
      );
      const row = res.rows[0];
      if (!row) throw new NotFoundException('Book request not found');
      if (row.user_id !== actor.id) {
        throw new ForbiddenException('You can only cancel your own requests');
      }
      if (row.status !== 'REQUESTED') {
        throw new BadRequestException('Only pending requests can be cancelled');
      }

      const updated = await client.query<LoanJoinRow>(
        `WITH changed AS (
           UPDATE library_loans SET status = 'CANCELLED' WHERE id = $1 RETURNING *
         )
         SELECT ${LOAN_WITH_COVER_COLS}
         FROM changed l
         JOIN library_books b ON b.id = l.book_id`,
        [loanId],
      );
      return mapLoan(updated.rows[0], today);
    });

    await this.safeNotify(async () => {
      const librarians = await this.findLibrarianIds();
      const recipients = librarians.filter((id) => id !== actor.id);
      if (recipients.length > 0) {
        await this.notifications.createMany(
          recipients.map((userId) => ({
            userId,
            type: NotificationType.LIBRARY_REQUEST_CANCELLED,
            title: 'Library book request cancelled',
            message: `${actor.fullName}${actor.employeeId ? ` (Emp ${actor.employeeId})` : ''} cancelled their request for "${cancelled.book.title}" (${cancelled.book.bookCode}).`,
          })),
        );
      }
    }, 'cancelMyRequest');

    return cancelled;
  }

  async getMyBooks(actorUserId: string) {
    await this.ensureClassificationColumns();
    const actor = await this.requireActorBrief(actorUserId);
    const today = colomboDateToday();

    const res = await this.libraryDb.query<LoanJoinRow>(
      `SELECT ${LOAN_WITH_COVER_COLS}
       FROM library_loans l
       JOIN library_books b ON b.id = l.book_id
       WHERE l.user_id = $1
       ORDER BY
         CASE l.status
           WHEN 'ISSUED' THEN 1
           WHEN 'REQUESTED' THEN 2
           WHEN 'RETURNED' THEN 3
           ELSE 4
         END ASC,
         l.due_date ASC NULLS LAST,
         l.requested_at DESC
       LIMIT 300`,
      [actor.id],
    );

    const items = res.rows.map((r) => mapLoan(r, today));
    return {
      today,
      items,
      summary: {
        issued: items.filter((i) => i.status === 'ISSUED').length,
        requested: items.filter((i) => i.status === 'REQUESTED').length,
        dueSoon: items.filter(
          (i) => i.isDueTomorrow || i.isDueToday || i.isOverdue,
        ).length,
        returned: items.filter((i) => i.status === 'RETURNED').length,
      },
    };
  }

  // ────────────────────────────── Librarian Borrow / Return ──────────────────────────────

  async listManageLoans(actorUserId: string, query: FindLoansQueryDto) {
    await this.ensureClassificationColumns();
    await this.requireLibrarian(actorUserId);
    const today = colomboDateToday();

    const conditions: string[] = [];
    const params: unknown[] = [];

    if (query.status && query.status !== 'ALL') {
      if (query.status === 'OVERDUE') {
        params.push(today);
        conditions.push(
          `l.status = 'ISSUED' AND l.due_date < $${params.length}::date`,
        );
      } else {
        params.push(query.status);
        conditions.push(`l.status = $${params.length}`);
      }
    } else {
      conditions.push(`l.status IN ('REQUESTED', 'ISSUED')`);
    }

    if (query.search?.trim()) {
      params.push(`%${escapeLike(query.search.trim())}%`);
      const p = `$${params.length}`;
      conditions.push(
        `((l.loan_no || ' ' || l.employee_name || ' ' || COALESCE(l.employee_no, '') || ' ' || COALESCE(l.department_name, '')) ILIKE ${p} ESCAPE '\\' OR (b.title || ' ' || b.author || ' ' || b.book_code || ' ' || COALESCE(b.isbn, '') || ' ' || b.category || ' ' || COALESCE(b.book_class, '') || ' ' || COALESCE(b.sub_class, '')) ILIKE ${p} ESCAPE '\\')`,
      );
    }

    const whereSql =
      conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';

    const [rowsRes, countsRes] = await Promise.all([
      this.libraryDb.query<LoanJoinRow>(
        `SELECT ${LOAN_WITH_COVER_COLS}
         FROM library_loans l
         JOIN library_books b ON b.id = l.book_id
         ${whereSql}
         ORDER BY
           CASE l.status WHEN 'REQUESTED' THEN 1 WHEN 'ISSUED' THEN 2 ELSE 3 END ASC,
           l.due_date ASC NULLS LAST,
           l.requested_at DESC
         LIMIT 400`,
        params,
      ),
      this.libraryDb.query<{
        requested_cnt: string;
        issued_cnt: string;
        due_tomorrow_cnt: string;
        overdue_cnt: string;
        returned_cnt: string;
      }>(
        `SELECT
           COUNT(*) FILTER (WHERE status = 'REQUESTED')::text AS requested_cnt,
           COUNT(*) FILTER (WHERE status = 'ISSUED')::text AS issued_cnt,
           COUNT(*) FILTER (WHERE status = 'ISSUED' AND due_date = ($1::date + INTERVAL '1 day')::date)::text AS due_tomorrow_cnt,
           COUNT(*) FILTER (WHERE status = 'ISSUED' AND due_date < $1::date)::text AS overdue_cnt,
           COUNT(*) FILTER (WHERE status = 'RETURNED')::text AS returned_cnt
         FROM library_loans`,
        [today],
      ),
    ]);

    const c = countsRes.rows[0];
    return {
      today,
      items: rowsRes.rows.map((r) => mapLoan(r, today)),
      summary: {
        pendingRequests: Number(c?.requested_cnt ?? 0),
        activeIssued: Number(c?.issued_cnt ?? 0),
        dueTomorrow: Number(c?.due_tomorrow_cnt ?? 0),
        overdue: Number(c?.overdue_cnt ?? 0),
        returnedTotal: Number(c?.returned_cnt ?? 0),
      },
    };
  }

  async handoverLoan(
    actorUserId: string,
    loanId: string,
    dto: HandoverLoanDto,
  ) {
    await this.ensureClassificationColumns();
    const librarian = await this.requireLibrarian(actorUserId);
    const today = colomboDateToday();

    const handoverDate = assertValidIsoDate(dto.handoverDate, 'handoverDate');
    let dueDate: string;
    let durationDays: number;

    if (dto.dueDate) {
      dueDate = assertValidIsoDate(dto.dueDate, 'dueDate');
      durationDays = diffDaysIso(handoverDate, dueDate);
    } else {
      durationDays = dto.durationDays ?? 14;
      dueDate = addDaysIso(handoverDate, durationDays);
    }

    if (durationDays < 1 || durationDays > 365) {
      throw new BadRequestException(
        'Return due date must be between 1 and 365 days after the handover date',
      );
    }

    const loan = await this.libraryDb.withTransaction(async (client) => {
      const loanRes = await client.query<{
        id: string;
        book_id: string;
        user_id: string;
        status: string;
      }>(
        `SELECT id, book_id, user_id, status FROM library_loans WHERE id = $1 FOR UPDATE`,
        [loanId],
      );
      const current = loanRes.rows[0];
      if (!current) throw new NotFoundException('Book request not found');
      if (current.status !== 'REQUESTED') {
        throw new ConflictException(
          `This request cannot be handed over (status: ${current.status})`,
        );
      }

      const borrower = await this.prisma.user.findUnique({
        where: { id: current.user_id },
        select: { id: true, status: true, isSystemAdmin: true },
      });
      if (
        !borrower ||
        borrower.isSystemAdmin ||
        INACTIVE_EMPLOYMENT_STATUSES.includes(borrower.status)
      ) {
        throw new BadRequestException(
          'Cannot hand over a book to an inactive or exited staff member',
        );
      }

      const bookRes = await client.query<{
        id: string;
        is_active: boolean;
        available_qty: number;
      }>(
        `SELECT id, is_active, available_qty FROM library_books WHERE id = $1 FOR UPDATE`,
        [current.book_id],
      );
      const book = bookRes.rows[0];
      if (!book || !book.is_active) {
        throw new BadRequestException('This book is no longer active');
      }
      if (Number(book.available_qty) <= 0) {
        throw new BadRequestException(
          'No available copies left in stock for this book',
        );
      }

      await client.query(
        `UPDATE library_books
         SET available_qty = available_qty - 1,
             updated_by_id = $1
         WHERE id = $2`,
        [librarian.id, book.id],
      );

      const updated = await client.query<LoanJoinRow>(
        `WITH changed AS (
           UPDATE library_loans
           SET status = 'ISSUED',
               handover_date = $1::date,
               due_date = $2::date,
               duration_days = $3,
               issued_at = NOW(),
               issued_by_id = $4,
               issued_by_name = $5,
               handover_notes = $6,
               reminder_sent_at = NULL
           WHERE id = $7
           RETURNING *
         )
         SELECT ${LOAN_WITH_COVER_COLS}
         FROM changed l
         JOIN library_books b ON b.id = l.book_id`,
        [
          handoverDate,
          dueDate,
          durationDays,
          librarian.id,
          librarian.fullName,
          dto.notes?.trim() || null,
          loanId,
        ],
      );
      return mapLoan(updated.rows[0], today);
    });

    await this.safeNotify(
      () =>
        this.notifications.create({
          userId: loan.userId,
          type: NotificationType.LIBRARY_BOOK_ISSUED,
          title: 'Library book handed over',
          message: `"${loan.book.title}" (${loan.book.bookCode}) has been handed over to you on ${handoverDate}. Please return it by ${dueDate} (${durationDays} day${durationDays === 1 ? '' : 's'}).`,
        }),
      'handoverLoan',
    );

    return loan;
  }

  async completeReturn(
    actorUserId: string,
    loanId: string,
    dto: ReturnLoanDto,
  ) {
    await this.ensureClassificationColumns();
    const librarian = await this.requireLibrarian(actorUserId);
    const today = colomboDateToday();
    const returnedDate = dto.returnedDate
      ? assertValidIsoDate(dto.returnedDate, 'returnedDate')
      : today;

    const loan = await this.libraryDb.withTransaction(async (client) => {
      const loanRes = await client.query<{
        id: string;
        book_id: string;
        status: string;
        handover_date: string | null;
      }>(
        `SELECT id, book_id, status, to_char(handover_date, 'YYYY-MM-DD') AS handover_date
         FROM library_loans
         WHERE id = $1
         FOR UPDATE`,
        [loanId],
      );
      const current = loanRes.rows[0];
      if (!current) throw new NotFoundException('Borrow record not found');
      if (current.status !== 'ISSUED') {
        throw new ConflictException(
          `Only currently issued books can be marked returned (status: ${current.status})`,
        );
      }
      if (current.handover_date && returnedDate < current.handover_date) {
        throw new BadRequestException(
          `Return date (${returnedDate}) cannot be earlier than handover date (${current.handover_date})`,
        );
      }

      await client.query(
        `UPDATE library_books
         SET available_qty = LEAST(total_qty, available_qty + 1),
             updated_by_id = $1
         WHERE id = $2`,
        [librarian.id, current.book_id],
      );

      const updated = await client.query<LoanJoinRow>(
        `WITH changed AS (
           UPDATE library_loans
           SET status = 'RETURNED',
               returned_date = $1::date,
               returned_at = NOW(),
               returned_by_id = $2,
               returned_by_name = $3,
               return_condition = $4,
               return_notes = $5
           WHERE id = $6
           RETURNING *
         )
         SELECT ${LOAN_WITH_COVER_COLS}
         FROM changed l
         JOIN library_books b ON b.id = l.book_id`,
        [
          returnedDate,
          librarian.id,
          librarian.fullName,
          dto.returnCondition || 'GOOD',
          dto.notes?.trim() || null,
          loanId,
        ],
      );
      return mapLoan(updated.rows[0], today);
    });

    await this.safeNotify(
      () =>
        this.notifications.create({
          userId: loan.userId,
          type: NotificationType.LIBRARY_BOOK_RETURNED,
          title: 'Library book return completed',
          message: `Thank you! Your return of "${loan.book.title}" (${loan.book.bookCode}) was marked complete on ${returnedDate}.`,
        }),
      'completeReturn',
    );

    return loan;
  }

  async rejectLoan(actorUserId: string, loanId: string, dto: RejectLoanDto) {
    await this.ensureClassificationColumns();
    const librarian = await this.requireLibrarian(actorUserId);
    const today = colomboDateToday();

    const loan = await this.libraryDb.withTransaction(async (client) => {
      const loanRes = await client.query<{ id: string; status: string }>(
        `SELECT id, status FROM library_loans WHERE id = $1 FOR UPDATE`,
        [loanId],
      );
      const current = loanRes.rows[0];
      if (!current) throw new NotFoundException('Book request not found');
      if (current.status !== 'REQUESTED') {
        throw new ConflictException('Only pending requests can be declined');
      }

      const updated = await client.query<LoanJoinRow>(
        `WITH changed AS (
           UPDATE library_loans
           SET status = 'REJECTED',
               rejected_at = NOW(),
               rejected_by_id = $1,
               rejection_reason = $2
           WHERE id = $3
           RETURNING *
         )
         SELECT ${LOAN_WITH_COVER_COLS}
         FROM changed l
         JOIN library_books b ON b.id = l.book_id`,
        [librarian.id, dto.reason?.trim() || null, loanId],
      );
      return mapLoan(updated.rows[0], today);
    });

    await this.safeNotify(
      () =>
        this.notifications.create({
          userId: loan.userId,
          type: NotificationType.LIBRARY_REQUEST_REJECTED,
          title: 'Library book request declined',
          message: `Your request for "${loan.book.title}" (${loan.book.bookCode}) was declined${loan.rejectionReason ? `: ${loan.rejectionReason}` : '.'}`,
        }),
      'rejectLoan',
    );

    return loan;
  }

  // ────────────────────────────── Librarian Records & Export ──────────────────────────────

  async getRecords(actorUserId: string, query: FindLoansQueryDto) {
    await this.ensureClassificationColumns();
    await this.requireLibrarian(actorUserId);
    const today = colomboDateToday();

    const date = query.date ? assertValidIsoDate(query.date, 'date') : null;
    const from = query.from ? assertValidIsoDate(query.from, 'from') : null;
    const to = query.to ? assertValidIsoDate(query.to, 'to') : null;

    if (from && to && from > to) {
      throw new BadRequestException(
        'Start date (from) must be on or before end date (to)',
      );
    }

    const conditions: string[] = [];
    const params: unknown[] = [];

    if (query.status && query.status !== 'ALL') {
      if (query.status === 'OVERDUE') {
        params.push(today);
        conditions.push(
          `l.status = 'ISSUED' AND l.due_date < $${params.length}::date`,
        );
      } else {
        params.push(query.status);
        conditions.push(`l.status = $${params.length}`);
      }
    }

    if (query.departmentId && query.departmentId !== 'ALL') {
      params.push(query.departmentId.trim());
      conditions.push(`l.department_id = $${params.length}`);
    }

    if (query.employeeNo?.trim()) {
      const norm = normalizeEmployeeNo(query.employeeNo);
      params.push(norm);
      conditions.push(`l.employee_no_norm = $${params.length}`);
    }

    if (date) {
      params.push(date);
      const p = `$${params.length}::date`;
      conditions.push(
        `(l.requested_date = ${p} OR l.handover_date = ${p} OR l.due_date = ${p} OR l.returned_date = ${p})`,
      );
    } else if (from && to) {
      params.push(from, to);
      const pFrom = `$${params.length - 1}::date`;
      const pTo = `$${params.length}::date`;
      conditions.push(
        `(l.requested_date BETWEEN ${pFrom} AND ${pTo} OR l.handover_date BETWEEN ${pFrom} AND ${pTo} OR l.returned_date BETWEEN ${pFrom} AND ${pTo})`,
      );
    } else if (from) {
      params.push(from);
      const pFrom = `$${params.length}::date`;
      conditions.push(
        `(l.requested_date >= ${pFrom} OR l.handover_date >= ${pFrom} OR l.returned_date >= ${pFrom})`,
      );
    } else if (to) {
      params.push(to);
      const pTo = `$${params.length}::date`;
      conditions.push(
        `(l.requested_date <= ${pTo} OR l.handover_date <= ${pTo} OR l.returned_date <= ${pTo})`,
      );
    }

    if (query.search?.trim()) {
      params.push(`%${escapeLike(query.search.trim())}%`);
      const p = `$${params.length}`;
      conditions.push(
        `((l.loan_no || ' ' || l.employee_name || ' ' || COALESCE(l.employee_no, '') || ' ' || COALESCE(l.department_name, '')) ILIKE ${p} ESCAPE '\\' OR (b.title || ' ' || b.author || ' ' || b.book_code || ' ' || COALESCE(b.isbn, '') || ' ' || b.category || ' ' || COALESCE(b.book_class, '') || ' ' || COALESCE(b.sub_class, '')) ILIKE ${p} ESCAPE '\\')`,
      );
    }

    const whereSql =
      conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';

    const res = await this.libraryDb.query<LoanJoinRow>(
      `SELECT ${LOAN_RECORDS_COLS}
       FROM library_loans l
       JOIN library_books b ON b.id = l.book_id
       ${whereSql}
       ORDER BY COALESCE(l.issued_at, l.requested_at) DESC
       LIMIT 2500`,
      params,
    );

    const items = res.rows.map((r) => mapLoan(r, today));
    const summary = {
      total: items.length,
      requested: items.filter((i) => i.status === 'REQUESTED').length,
      issued: items.filter((i) => i.status === 'ISSUED' && !i.isOverdue).length,
      overdue: items.filter((i) => i.isOverdue).length,
      returned: items.filter((i) => i.status === 'RETURNED').length,
      rejected: items.filter((i) => i.status === 'REJECTED').length,
      cancelled: items.filter((i) => i.status === 'CANCELLED').length,
    };

    return {
      generatedAt: new Date().toISOString(),
      today,
      filters: {
        status: query.status ?? 'ALL',
        date,
        from,
        to,
        departmentId: query.departmentId ?? null,
        employeeNo: query.employeeNo ?? null,
        search: query.search ?? null,
      },
      summary,
      items,
    };
  }

  // ────────────────────────────── Due-Tomorrow Reminder Sweep ──────────────────────────────

  /**
   * Atomically claims due-tomorrow issued loans with `FOR UPDATE SKIP LOCKED`
   * BEFORE dispatching notifications so multi-replica deployments never double-send.
   */
  async sendDueTomorrowReminders(): Promise<number> {
    if (!this.libraryDb.isConfigured()) return 0;
    const today = colomboDateToday();
    const tomorrow = addDaysIso(today, 1);

    const claimedRes = await this.libraryDb.query<{
      id: string;
      loan_no: string;
      user_id: string;
      due_date: string;
      book_code: string;
      book_title: string;
    }>(
      `WITH claimed AS (
         UPDATE library_loans l
         SET reminder_sent_at = NOW()
         WHERE l.id IN (
           SELECT id
           FROM library_loans
           WHERE status = 'ISSUED'
             AND due_date = $1::date
             AND reminder_sent_at IS NULL
           ORDER BY id
           FOR UPDATE SKIP LOCKED
           LIMIT 200
         )
         RETURNING l.id, l.loan_no, l.user_id, l.book_id,
                   to_char(l.due_date, 'YYYY-MM-DD') AS due_date
       )
       SELECT c.id, c.loan_no, c.user_id, c.due_date, b.book_code, b.title AS book_title
       FROM claimed c
       JOIN library_books b ON b.id = c.book_id`,
      [tomorrow],
    );

    if (claimedRes.rows.length === 0) return 0;

    const notices = claimedRes.rows.map((row) => ({
      userId: row.user_id,
      type: NotificationType.LIBRARY_BOOK_DUE_REMINDER,
      title: 'Library return reminder — Due tomorrow',
      message: `Reminder: "${row.book_title}" (${row.book_code}) is due back tomorrow (${row.due_date || tomorrow}). Please hand it over to the Library.`,
    }));

    await this.safeNotify(
      () => this.notifications.createMany(notices),
      'sendDueTomorrowReminders',
    );

    return claimedRes.rows.length;
  }

  /**
   * Atomically claims overdue issued loans (`due_date < today`) with
   * `FOR UPDATE SKIP LOCKED` and notifies both the borrower and Librarian.
   */
  async sendOverdueReminders(): Promise<number> {
    if (!this.libraryDb.isConfigured()) return 0;
    const today = colomboDateToday();

    const claimedRes = await this.libraryDb.query<{
      id: string;
      loan_no: string;
      user_id: string;
      employee_name: string;
      employee_no: string | null;
      due_date: string;
      book_code: string;
      book_title: string;
    }>(
      `WITH claimed AS (
         UPDATE library_loans l
         SET overdue_notified_at = NOW()
         WHERE l.id IN (
           SELECT id
           FROM library_loans
           WHERE status = 'ISSUED'
             AND due_date < $1::date
             AND overdue_notified_at IS NULL
           ORDER BY id
           FOR UPDATE SKIP LOCKED
           LIMIT 200
         )
         RETURNING l.id, l.loan_no, l.user_id, l.employee_name, l.employee_no, l.book_id,
                   to_char(l.due_date, 'YYYY-MM-DD') AS due_date
       )
       SELECT c.id, c.loan_no, c.user_id, c.employee_name, c.employee_no,
              c.due_date, b.book_code, b.title AS book_title
       FROM claimed c
       JOIN library_books b ON b.id = c.book_id`,
      [today],
    );

    if (claimedRes.rows.length === 0) return 0;

    const librarians = await this.findLibrarianIds();
    const notices: Array<{
      userId: string;
      type: NotificationType;
      title: string;
      message: string;
    }> = [];

    for (const row of claimedRes.rows) {
      notices.push({
        userId: row.user_id,
        type: NotificationType.LIBRARY_BOOK_OVERDUE,
        title: 'Overdue library book',
        message: `"${row.book_title}" (${row.book_code}) was due on ${row.due_date}. Please return it to the Library immediately.`,
      });
      for (const libId of librarians) {
        if (libId === row.user_id) continue;
        notices.push({
          userId: libId,
          type: NotificationType.LIBRARY_BOOK_OVERDUE,
          title: 'Overdue book alert',
          message: `${row.employee_name}${row.employee_no ? ` (Emp ${row.employee_no})` : ''} has an overdue book: "${row.book_title}" (${row.book_code}), due ${row.due_date}.`,
        });
      }
    }

    await this.safeNotify(
      () => this.notifications.createMany(notices),
      'sendOverdueReminders',
    );

    return claimedRes.rows.length;
  }
}
