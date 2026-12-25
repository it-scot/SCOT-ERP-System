import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { EmploymentStatus, NotificationType } from '@prisma/client';
import { assertUpload } from '../files/file-policy';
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

type BookRow = {
  id: string;
  book_code: string;
  title: string;
  author: string;
  isbn: string | null;
  category: string;
  publisher: string | null;
  publication_year: number | null;
  edition: string | null;
  language: string;
  shelf_location: string | null;
  description: string | null;
  cover_image_url: string | null;
  total_qty: number;
  available_qty: number;
  is_active: boolean;
  created_at: Date | string;
  updated_at: Date | string;
};

type LoanJoinRow = {
  id: string;
  loan_no: string;
  book_id: string;
  book_code: string;
  book_title: string;
  book_author: string;
  book_category: string;
  book_isbn: string | null;
  book_shelf_location: string | null;
  book_cover_image_url: string | null;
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
  handover_date: Date | string | null;
  due_date: Date | string | null;
  duration_days: number | null;
  issued_at: Date | string | null;
  issued_by_id: string | null;
  issued_by_name: string | null;
  handover_notes: string | null;
  reminder_sent_at: Date | string | null;
  returned_date: Date | string | null;
  returned_at: Date | string | null;
  returned_by_id: string | null;
  returned_by_name: string | null;
  return_condition: string | null;
  return_notes: string | null;
  rejected_at: Date | string | null;
  rejection_reason: string | null;
};

function toDateOnly(value: Date | string | null | undefined): string | null {
  if (!value) return null;
  if (value instanceof Date) {
    return Number.isNaN(value.getTime())
      ? null
      : value.toISOString().slice(0, 10);
  }
  const s = String(value).trim();
  return s.length >= 10 ? s.slice(0, 10) : s || null;
}

function toIso(value: Date | string | null | undefined): string | null {
  if (!value) return null;
  if (value instanceof Date) {
    return Number.isNaN(value.getTime()) ? null : value.toISOString();
  }
  const s = String(value).trim();
  return s || null;
}

function mapBook(
  row: BookRow,
  myActiveLoanStatus?: string | null,
  activeIssuedCount?: number,
) {
  return {
    id: row.id,
    bookCode: row.book_code,
    title: row.title,
    author: row.author,
    isbn: row.isbn,
    category: row.category,
    publisher: row.publisher,
    publicationYear: row.publication_year,
    edition: row.edition,
    language: row.language,
    shelfLocation: row.shelf_location,
    description: row.description,
    coverImageUrl: row.cover_image_url,
    totalQty: Number(row.total_qty),
    availableQty: Number(row.available_qty),
    issuedQty:
      activeIssuedCount ??
      Math.max(0, Number(row.total_qty) - Number(row.available_qty)),
    isActive: Boolean(row.is_active),
    myActiveLoanStatus: myActiveLoanStatus ?? null,
    createdAt: toIso(row.created_at),
    updatedAt: toIso(row.updated_at),
  };
}

function mapLoan(row: LoanJoinRow, today: string) {
  const dueDate = toDateOnly(row.due_date);
  const handoverDate = toDateOnly(row.handover_date);
  const returnedDate = toDateOnly(row.returned_date);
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
      isbn: row.book_isbn,
      shelfLocation: row.book_shelf_location,
      coverImageUrl: row.book_cover_image_url,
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

const LOAN_SELECT_SQL = `
  SELECT
    l.id,
    l.loan_no,
    l.book_id,
    b.book_code,
    b.title AS book_title,
    b.author AS book_author,
    b.category AS book_category,
    b.isbn AS book_isbn,
    b.shelf_location AS book_shelf_location,
    b.cover_image_url AS book_cover_image_url,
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
  FROM library_loans l
  JOIN library_books b ON b.id = l.book_id
`;

@Injectable()
export class LibraryService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly libraryDb: LibraryDbService,
    private readonly notifications: NotificationsService,
    private readonly settings: SettingsService,
  ) {}

  private async requireActor(actorUserId: string) {
    const user = await this.prisma.user.findUnique({
      where: { id: actorUserId },
      select: {
        id: true,
        email: true,
        employeeId: true,
        fullName: true,
        firstName: true,
        lastName: true,
        role: true,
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
    const actor = await this.requireActor(actorUserId);
    if (!isLibrarianEmployee(actor.employeeId)) {
      throw new ForbiddenException(
        'Only the Campus Librarian (Emp No 147) can manage the library',
      );
    }
    return actor;
  }

  private async findLibrarianIds(): Promise<string[]> {
    const users = await this.prisma.user.findMany({
      where: {
        employeeId: { in: ['147', '0147', '00147'] },
        status: {
          notIn: [
            EmploymentStatus.RESIGNED,
            EmploymentStatus.TERMINATED,
            EmploymentStatus.DISMISSED,
          ],
        },
      },
      select: { id: true },
    });
    return users.map((u) => u.id);
  }

  private async validateCoverImage(
    coverImageUrl: string | null | undefined,
    fileName?: string,
  ): Promise<string | null> {
    const trimmed = coverImageUrl?.trim() ?? '';
    if (!trimmed) return null;
    if (/^https?:\/\//i.test(trimmed)) {
      return trimmed;
    }
    const limits = await this.settings.get();
    await assertUpload({
      kind: 'photo',
      fileName: fileName?.trim() || 'book-cover.jpg',
      dataUrl: trimmed,
      maxSizeMB: limits.maxPhotoSizeMB,
    });
    return trimmed;
  }

  private async nextBookCode(
    queryFn: (
      sql: string,
      params?: unknown[],
    ) => Promise<{ rows: Array<{ max_num: number | null }> }>,
  ) {
    const res = await queryFn(
      `SELECT MAX(
         CASE
           WHEN book_code ~ '^LIB-[0-9]+$'
             THEN substring(book_code FROM '^LIB-([0-9]+)$')::int
           ELSE 0
         END
       ) AS max_num
       FROM library_books`,
    );
    const next = (Number(res.rows[0]?.max_num ?? 0) || 0) + 1;
    return `LIB-${String(next).padStart(4, '0')}`;
  }

  private async nextLoanNo(
    year: number,
    queryFn: (
      sql: string,
      params?: unknown[],
    ) => Promise<{ rows: Array<{ max_num: number | null }> }>,
  ) {
    const prefix = `LN-${year}-`;
    const res = await queryFn(
      `SELECT MAX(
         CASE
           WHEN loan_no LIKE $1
             THEN NULLIF(regexp_replace(substring(loan_no FROM length($2) + 1), '[^0-9]', '', 'g'), '')::int
           ELSE 0
         END
       ) AS max_num
       FROM library_loans`,
      [`${prefix}%`, prefix],
    );
    const next = (Number(res.rows[0]?.max_num ?? 0) || 0) + 1;
    return `${prefix}${String(next).padStart(4, '0')}`;
  }

  // ────────────────────────────── Books Catalog ──────────────────────────────

  async listBooks(actorUserId: string, query: FindBooksQueryDto) {
    const actor = await this.requireActor(actorUserId);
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
    if (query.search?.trim()) {
      params.push(`%${query.search.trim()}%`);
      const p = `$${params.length}`;
      conditions.push(
        `(b.title ILIKE ${p} OR b.author ILIKE ${p} OR b.book_code ILIKE ${p} OR COALESCE(b.isbn, '') ILIKE ${p} OR COALESCE(b.category, '') ILIKE ${p} OR COALESCE(b.description, '') ILIKE ${p})`,
      );
    }

    const whereSql =
      conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';

    const [booksRes, categoriesRes, myLoansRes] = await Promise.all([
      this.libraryDb.query<BookRow>(
        `SELECT b.*
         FROM library_books b
         ${whereSql}
         ORDER BY b.is_active DESC, b.created_at DESC, b.title ASC
         LIMIT 500`,
        params,
      ),
      this.libraryDb.query<{ category: string }>(
        `SELECT DISTINCT category FROM library_books WHERE is_active = TRUE ORDER BY category ASC`,
      ),
      this.libraryDb.query<{ book_id: string; status: string }>(
        `SELECT book_id, status
         FROM library_loans
         WHERE user_id = $1 AND status IN ('REQUESTED', 'ISSUED')`,
        [actor.id],
      ),
    ]);

    const myLoanMap = new Map<string, string>();
    for (const row of myLoansRes.rows) {
      myLoanMap.set(row.book_id, row.status);
    }

    const books = booksRes.rows.map((row) =>
      mapBook(row, myLoanMap.get(row.id) ?? null),
    );
    const totalCopies = books.reduce((s, b) => s + b.totalQty, 0);
    const availableCopies = books.reduce((s, b) => s + b.availableQty, 0);

    return {
      isLibrarian: librarian,
      books,
      categories: categoriesRes.rows.map((r) => r.category),
      summary: {
        totalTitles: books.length,
        totalCopies,
        availableCopies,
        issuedCopies: Math.max(0, totalCopies - availableCopies),
      },
    };
  }

  async createBook(actorUserId: string, dto: CreateBookDto) {
    const actor = await this.requireLibrarian(actorUserId);
    const coverImageUrl = await this.validateCoverImage(
      dto.coverImageUrl,
      dto.coverFileName,
    );

    const book = await this.libraryDb.withTransaction(async (client) => {
      const code =
        dto.bookCode?.trim().toUpperCase() ||
        (await this.nextBookCode((s, p) => client.query(s, p)));

      const duplicate = await client.query<{ id: string }>(
        `SELECT id FROM library_books WHERE UPPER(book_code) = UPPER($1)`,
        [code],
      );
      if (duplicate.rows.length > 0) {
        throw new ConflictException(`Book code ${code} already exists`);
      }

      const inserted = await client.query<BookRow>(
        `INSERT INTO library_books (
           book_code, title, author, isbn, category, publisher,
           publication_year, edition, language, shelf_location,
           description, cover_image_url, total_qty, available_qty,
           created_by_id, updated_by_id
         ) VALUES (
           $1, $2, $3, $4, $5, $6,
           $7, $8, $9, $10,
           $11, $12, $13, $13,
           $14, $14
         )
         RETURNING *`,
        [
          code,
          dto.title.trim(),
          dto.author.trim(),
          dto.isbn?.trim() || null,
          dto.category?.trim() || 'General',
          dto.publisher?.trim() || null,
          dto.publicationYear ?? null,
          dto.edition?.trim() || null,
          dto.language?.trim() || 'English',
          dto.shelfLocation?.trim() || null,
          dto.description?.trim() || null,
          coverImageUrl,
          dto.totalQty,
          actor.id,
        ],
      );
      return inserted.rows[0];
    });

    return mapBook(book, null);
  }

  async updateBook(actorUserId: string, bookId: string, dto: UpdateBookDto) {
    const actor = await this.requireLibrarian(actorUserId);
    const coverImageUrl =
      dto.coverImageUrl === undefined
        ? undefined
        : await this.validateCoverImage(dto.coverImageUrl, dto.coverFileName);

    const updated = await this.libraryDb.withTransaction(async (client) => {
      const existingRes = await client.query<BookRow>(
        `SELECT * FROM library_books WHERE id = $1 FOR UPDATE`,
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

      const nextCode = dto.bookCode?.trim()
        ? dto.bookCode.trim().toUpperCase()
        : existing.book_code;
      if (nextCode.toUpperCase() !== existing.book_code.toUpperCase()) {
        const dup = await client.query<{ id: string }>(
          `SELECT id FROM library_books WHERE UPPER(book_code) = UPPER($1) AND id <> $2`,
          [nextCode, bookId],
        );
        if (dup.rows.length > 0) {
          throw new ConflictException(`Book code ${nextCode} already exists`);
        }
      }

      const res = await client.query<BookRow>(
        `UPDATE library_books
         SET book_code = $1,
             title = $2,
             author = $3,
             isbn = $4,
             category = $5,
             publisher = $6,
             publication_year = $7,
             edition = $8,
             language = $9,
             shelf_location = $10,
             description = $11,
             cover_image_url = $12,
             total_qty = $13,
             available_qty = $14,
             is_active = $15,
             updated_by_id = $16
         WHERE id = $17
         RETURNING *`,
        [
          nextCode,
          dto.title !== undefined ? dto.title.trim() : existing.title,
          dto.author !== undefined ? dto.author.trim() : existing.author,
          dto.isbn !== undefined ? dto.isbn.trim() || null : existing.isbn,
          dto.category !== undefined
            ? dto.category.trim() || 'General'
            : existing.category,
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
          coverImageUrl !== undefined
            ? coverImageUrl
            : existing.cover_image_url,
          nextTotal,
          nextAvailable,
          dto.isActive !== undefined ? dto.isActive : existing.is_active,
          actor.id,
          bookId,
        ],
      );
      return res.rows[0];
    });

    return mapBook(updated, null);
  }

  async deleteBook(actorUserId: string, bookId: string) {
    const actor = await this.requireLibrarian(actorUserId);
    return this.libraryDb.withTransaction(async (client) => {
      const existingRes = await client.query<BookRow>(
        `SELECT * FROM library_books WHERE id = $1 FOR UPDATE`,
        [bookId],
      );
      const existing = existingRes.rows[0];
      if (!existing) throw new NotFoundException('Book not found');

      const activeLoans = await client.query<{ cnt: string }>(
        `SELECT COUNT(*)::text AS cnt
         FROM library_loans
         WHERE book_id = $1 AND status IN ('REQUESTED', 'ISSUED')`,
        [bookId],
      );
      if (Number(activeLoans.rows[0]?.cnt ?? 0) > 0) {
        throw new BadRequestException(
          'Cannot remove a book with pending requests or currently borrowed copies',
        );
      }

      const anyLoans = await client.query<{ cnt: string }>(
        `SELECT COUNT(*)::text AS cnt FROM library_loans WHERE book_id = $1`,
        [bookId],
      );
      if (Number(anyLoans.rows[0]?.cnt ?? 0) > 0) {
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
  }

  // ────────────────────────────── Employee Loans ──────────────────────────────

  async requestBook(actorUserId: string, dto: CreateLoanRequestDto) {
    const actor = await this.requireActor(actorUserId);
    const today = colomboDateToday();
    const year = Number(today.slice(0, 4));

    const { loan, bookTitle, bookCode } = await this.libraryDb.withTransaction(
      async (client) => {
        const bookRes = await client.query<BookRow>(
          `SELECT * FROM library_books WHERE id = $1 FOR UPDATE`,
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

        const dupRes = await client.query<{ id: string; status: string }>(
          `SELECT id, status FROM library_loans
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

        const inserted = await client.query<{ id: string }>(
          `INSERT INTO library_loans (
             loan_no, book_id, user_id, employee_no, employee_name,
             employee_email, department_id, department_name,
             status, request_notes
           ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, 'REQUESTED', $9)
           RETURNING id`,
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
          ],
        );

        const joined = await client.query<LoanJoinRow>(
          `${LOAN_SELECT_SQL} WHERE l.id = $1`,
          [inserted.rows[0].id],
        );

        return {
          loan: mapLoan(joined.rows[0], today),
          bookTitle: book.title,
          bookCode: book.book_code,
        };
      },
    );

    // Notify Librarian (Harshani, Emp No 147) in real time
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

    return loan;
  }

  async cancelMyRequest(actorUserId: string, loanId: string) {
    const actor = await this.requireActor(actorUserId);
    const today = colomboDateToday();

    return this.libraryDb.withTransaction(async (client) => {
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

      await client.query(
        `UPDATE library_loans SET status = 'CANCELLED' WHERE id = $1`,
        [loanId],
      );

      const joined = await client.query<LoanJoinRow>(
        `${LOAN_SELECT_SQL} WHERE l.id = $1`,
        [loanId],
      );
      return mapLoan(joined.rows[0], today);
    });
  }

  async getMyBooks(actorUserId: string) {
    const actor = await this.requireActor(actorUserId);
    const today = colomboDateToday();

    const res = await this.libraryDb.query<LoanJoinRow>(
      `${LOAN_SELECT_SQL}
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
      params.push(`%${query.search.trim()}%`);
      const p = `$${params.length}`;
      conditions.push(
        `(l.loan_no ILIKE ${p} OR l.employee_name ILIKE ${p} OR COALESCE(l.employee_no, '') ILIKE ${p} OR COALESCE(l.department_name, '') ILIKE ${p} OR b.title ILIKE ${p} OR b.book_code ILIKE ${p})`,
      );
    }

    const whereSql =
      conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';

    const [rowsRes, countsRes] = await Promise.all([
      this.libraryDb.query<LoanJoinRow>(
        `${LOAN_SELECT_SQL}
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
    const librarian = await this.requireLibrarian(actorUserId);
    const today = colomboDateToday();

    const handoverDate = dto.handoverDate;
    let dueDate = dto.dueDate;
    let durationDays = dto.durationDays;

    if (!dueDate && !durationDays) {
      durationDays = 14;
      dueDate = addDaysIso(handoverDate, durationDays);
    } else if (dueDate && !durationDays) {
      durationDays = diffDaysIso(handoverDate, dueDate);
    } else if (!dueDate && durationDays) {
      dueDate = addDaysIso(handoverDate, durationDays);
    }

    if (!dueDate || !durationDays || durationDays < 1) {
      throw new BadRequestException(
        'Return due date must be at least 1 day after the handover date',
      );
    }

    const loan = await this.libraryDb.withTransaction(async (client) => {
      const loanRes = await client.query<{
        id: string;
        book_id: string;
        status: string;
      }>(
        `SELECT id, book_id, status FROM library_loans WHERE id = $1 FOR UPDATE`,
        [loanId],
      );
      const current = loanRes.rows[0];
      if (!current) throw new NotFoundException('Book request not found');
      if (current.status !== 'REQUESTED') {
        throw new ConflictException(
          `This request cannot be handed over (status: ${current.status})`,
        );
      }

      const bookRes = await client.query<BookRow>(
        `SELECT * FROM library_books WHERE id = $1 FOR UPDATE`,
        [current.book_id],
      );
      const book = bookRes.rows[0];
      if (!book || Number(book.available_qty) <= 0) {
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

      await client.query(
        `UPDATE library_loans
         SET status = 'ISSUED',
             handover_date = $1::date,
             due_date = $2::date,
             duration_days = $3,
             issued_at = NOW(),
             issued_by_id = $4,
             issued_by_name = $5,
             handover_notes = $6,
             reminder_sent_at = NULL
         WHERE id = $7`,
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

      const joined = await client.query<LoanJoinRow>(
        `${LOAN_SELECT_SQL} WHERE l.id = $1`,
        [loanId],
      );
      return mapLoan(joined.rows[0], today);
    });

    await this.notifications.create({
      userId: loan.userId,
      type: NotificationType.LIBRARY_BOOK_ISSUED,
      title: 'Library book handed over',
      message: `"${loan.book.title}" (${loan.book.bookCode}) has been handed over to you on ${handoverDate}. Please return it by ${dueDate} (${durationDays} day${durationDays === 1 ? '' : 's'}).`,
    });

    return loan;
  }

  async completeReturn(
    actorUserId: string,
    loanId: string,
    dto: ReturnLoanDto,
  ) {
    const librarian = await this.requireLibrarian(actorUserId);
    const today = colomboDateToday();
    const returnedDate = dto.returnedDate || today;

    const loan = await this.libraryDb.withTransaction(async (client) => {
      const loanRes = await client.query<{
        id: string;
        book_id: string;
        status: string;
      }>(
        `SELECT id, book_id, status FROM library_loans WHERE id = $1 FOR UPDATE`,
        [loanId],
      );
      const current = loanRes.rows[0];
      if (!current) throw new NotFoundException('Borrow record not found');
      if (current.status !== 'ISSUED') {
        throw new ConflictException(
          `Only currently issued books can be marked returned (status: ${current.status})`,
        );
      }

      await client.query(
        `SELECT id FROM library_books WHERE id = $1 FOR UPDATE`,
        [current.book_id],
      );

      await client.query(
        `UPDATE library_books
         SET available_qty = LEAST(total_qty, available_qty + 1),
             updated_by_id = $1
         WHERE id = $2`,
        [librarian.id, current.book_id],
      );

      await client.query(
        `UPDATE library_loans
         SET status = 'RETURNED',
             returned_date = $1::date,
             returned_at = NOW(),
             returned_by_id = $2,
             returned_by_name = $3,
             return_condition = $4,
             return_notes = $5
         WHERE id = $6`,
        [
          returnedDate,
          librarian.id,
          librarian.fullName,
          dto.returnCondition || 'GOOD',
          dto.notes?.trim() || null,
          loanId,
        ],
      );

      const joined = await client.query<LoanJoinRow>(
        `${LOAN_SELECT_SQL} WHERE l.id = $1`,
        [loanId],
      );
      return mapLoan(joined.rows[0], today);
    });

    await this.notifications.create({
      userId: loan.userId,
      type: NotificationType.LIBRARY_BOOK_RETURNED,
      title: 'Library book return completed',
      message: `Thank you! Your return of "${loan.book.title}" (${loan.book.bookCode}) was marked complete on ${returnedDate}.`,
    });

    return loan;
  }

  async rejectLoan(actorUserId: string, loanId: string, dto: RejectLoanDto) {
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

      await client.query(
        `UPDATE library_loans
         SET status = 'REJECTED',
             rejected_at = NOW(),
             rejected_by_id = $1,
             rejection_reason = $2
         WHERE id = $3`,
        [librarian.id, dto.reason?.trim() || null, loanId],
      );

      const joined = await client.query<LoanJoinRow>(
        `${LOAN_SELECT_SQL} WHERE l.id = $1`,
        [loanId],
      );
      return mapLoan(joined.rows[0], today);
    });

    await this.notifications.create({
      userId: loan.userId,
      type: NotificationType.LIBRARY_REQUEST_REJECTED,
      title: 'Library book request declined',
      message: `Your request for "${loan.book.title}" (${loan.book.bookCode}) was declined${loan.rejectionReason ? `: ${loan.rejectionReason}` : '.'}`,
    });

    return loan;
  }

  // ────────────────────────────── Librarian Records & Export ──────────────────────────────

  async getRecords(actorUserId: string, query: FindLoansQueryDto) {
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
    }

    if (query.departmentId && query.departmentId !== 'ALL') {
      params.push(query.departmentId.trim());
      conditions.push(`l.department_id = $${params.length}`);
    }

    if (query.employeeNo?.trim()) {
      const norm = normalizeEmployeeNo(query.employeeNo);
      params.push(norm);
      const p = `$${params.length}`;
      conditions.push(
        `(UPPER(TRIM(COALESCE(l.employee_no, ''))) = ${p} OR COALESCE(NULLIF(LTRIM(UPPER(TRIM(COALESCE(l.employee_no, ''))), '0'), ''), '0') = ${p})`,
      );
    }

    if (query.date) {
      params.push(query.date);
      const p = `$${params.length}::date`;
      conditions.push(
        `((l.requested_at AT TIME ZONE 'Asia/Colombo')::date = ${p} OR l.handover_date = ${p} OR l.due_date = ${p} OR l.returned_date = ${p})`,
      );
    } else {
      if (query.from) {
        params.push(query.from);
        const p = `$${params.length}::date`;
        conditions.push(
          `(COALESCE(l.handover_date, (l.requested_at AT TIME ZONE 'Asia/Colombo')::date) >= ${p} OR l.returned_date >= ${p})`,
        );
      }
      if (query.to) {
        params.push(query.to);
        const p = `$${params.length}::date`;
        conditions.push(
          `(COALESCE(l.handover_date, (l.requested_at AT TIME ZONE 'Asia/Colombo')::date) <= ${p} OR l.returned_date <= ${p})`,
        );
      }
    }

    if (query.search?.trim()) {
      params.push(`%${query.search.trim()}%`);
      const p = `$${params.length}`;
      conditions.push(
        `(l.loan_no ILIKE ${p} OR l.employee_name ILIKE ${p} OR COALESCE(l.employee_no, '') ILIKE ${p} OR COALESCE(l.department_name, '') ILIKE ${p} OR b.title ILIKE ${p} OR b.author ILIKE ${p} OR b.book_code ILIKE ${p})`,
      );
    }

    const whereSql =
      conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';

    const res = await this.libraryDb.query<LoanJoinRow>(
      `${LOAN_SELECT_SQL}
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
        date: query.date ?? null,
        from: query.from ?? null,
        to: query.to ?? null,
        departmentId: query.departmentId ?? null,
        employeeNo: query.employeeNo ?? null,
        search: query.search ?? null,
      },
      summary,
      items,
    };
  }

  // ────────────────────────────── Due-Tomorrow Reminder Sweep ──────────────────────────────

  async sendDueTomorrowReminders(): Promise<number> {
    if (!this.libraryDb.isConfigured()) return 0;
    const today = colomboDateToday();
    const tomorrow = addDaysIso(today, 1);

    const dueRes = await this.libraryDb.query<{
      id: string;
      loan_no: string;
      user_id: string;
      due_date: Date | string;
      book_code: string;
      book_title: string;
    }>(
      `SELECT l.id, l.loan_no, l.user_id, to_char(l.due_date, 'YYYY-MM-DD') AS due_date, b.book_code, b.title AS book_title
       FROM library_loans l
       JOIN library_books b ON b.id = l.book_id
       WHERE l.status = 'ISSUED'
         AND l.due_date = $1::date
         AND l.reminder_sent_at IS NULL
       LIMIT 200`,
      [tomorrow],
    );

    if (dueRes.rows.length === 0) return 0;

    const ids: string[] = [];
    const notices = dueRes.rows.map((row) => {
      ids.push(row.id);
      const dueStr = toDateOnly(row.due_date) ?? tomorrow;
      return {
        userId: row.user_id,
        type: NotificationType.LIBRARY_BOOK_DUE_REMINDER,
        title: 'Library return reminder — Due tomorrow',
        message: `Reminder: "${row.book_title}" (${row.book_code}) is due back tomorrow (${dueStr}). Please hand it over to the Library.`,
      };
    });

    await this.notifications.createMany(notices);
    await this.libraryDb.query(
      `UPDATE library_loans
       SET reminder_sent_at = NOW()
       WHERE id = ANY($1::text[])`,
      [ids],
    );

    return ids.length;
  }
}
