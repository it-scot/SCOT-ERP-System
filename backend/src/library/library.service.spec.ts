import 'reflect-metadata';
import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { EmploymentStatus } from '@prisma/client';
import {
  CreateBookDto,
  FindBooksQueryDto,
  UpdateBookDto,
} from './dto/library.dto';
import {
  DEFAULT_LIBRARY_CATEGORY,
  LibraryService,
  addDaysIso,
  assertValidIsoDate,
  diffDaysIso,
  isLibrarianEmployee,
  normalizeEmployeeNo,
} from './library.service';

describe('library.service helpers', () => {
  it('identifies only Harshani (Emp No 147) as the Librarian', () => {
    expect(isLibrarianEmployee('147')).toBe(true);
    expect(isLibrarianEmployee('0147')).toBe(true);
    expect(isLibrarianEmployee(' 147 ')).toBe(true);
    expect(isLibrarianEmployee('167')).toBe(false);
    expect(isLibrarianEmployee('41')).toBe(false);
    expect(isLibrarianEmployee(null)).toBe(false);
    expect(isLibrarianEmployee(undefined)).toBe(false);
  });

  it('normalizes employee numbers cleanly', () => {
    expect(normalizeEmployeeNo('00147')).toBe('147');
    expect(normalizeEmployeeNo('SO-102')).toBe('SO-102');
    expect(normalizeEmployeeNo('')).toBe('');
  });

  it('validates real calendar ISO dates and rejects overflow dates', () => {
    expect(assertValidIsoDate('2026-12-25')).toBe('2026-12-25');
    expect(assertValidIsoDate('2028-02-29')).toBe('2028-02-29');
    expect(() => assertValidIsoDate('2026-02-30')).toThrow();
    expect(() => assertValidIsoDate('2026-02-29')).toThrow();
    expect(() => assertValidIsoDate('2026-13-01')).toThrow();
  });

  it('computes due dates and durations accurately', () => {
    expect(addDaysIso('2026-12-25', 14)).toBe('2027-01-08');
    expect(addDaysIso('2026-12-25', 1)).toBe('2026-12-26');
    expect(diffDaysIso('2026-12-25', '2026-12-26')).toBe(1);
    expect(diffDaysIso('2026-12-26', '2026-12-25')).toBe(-1);
  });
});

describe('Library DTO classification validation', () => {
  it('accepts full Dewey Decimal category, class, and manual subclass on CreateBookDto', async () => {
    const dto = plainToInstance(CreateBookDto, {
      title: 'Clean Code',
      author: 'Robert C. Martin',
      category: ' 000 - Computer Science, Information & General Works ',
      bookClass: ' 000 - Computer Science, Knowledge & Systems ',
      subClass: ' 005 - Software Craftsmanship ',
      totalQty: 3,
    });
    const errors = await validate(dto);
    expect(errors).toHaveLength(0);
    expect(dto.category).toBe(
      '000 - Computer Science, Information & General Works',
    );
    expect(dto.bookClass).toBe('000 - Computer Science, Knowledge & Systems');
    expect(dto.subClass).toBe('005 - Software Craftsmanship');
  });

  it('allows clearing bookClass and subClass via null on UpdateBookDto', async () => {
    const dto = plainToInstance(UpdateBookDto, {
      category: '600 - Technology',
      bookClass: null,
      subClass: null,
    });
    const errors = await validate(dto);
    expect(errors).toHaveLength(0);
    expect(dto.bookClass).toBeNull();
    expect(dto.subClass).toBeNull();
  });

  it('validates FindBooksQueryDto hierarchy parameters and rejects overlong values', async () => {
    const okDto = plainToInstance(FindBooksQueryDto, {
      category: '500 - Science',
      bookClass: '510 - Mathematics',
      subClass: 'Linear Algebra',
    });
    expect(await validate(okDto)).toHaveLength(0);

    const tooLongDto = plainToInstance(FindBooksQueryDto, {
      subClass: 'x'.repeat(121),
    });
    expect((await validate(tooLongDto)).length).toBeGreaterThan(0);
  });
});

describe('LibraryService Dewey hierarchy operations', () => {
  const makeBookRow = (overrides: Record<string, unknown> = {}) => ({
    id: 'libb_1',
    book_code: 'LIB-0001',
    title: 'Introduction to Algorithms',
    author: 'Thomas H. Cormen',
    isbn: '978-0262046305',
    category: '000 - Computer Science, Information & General Works',
    book_class: '000 - Computer Science, Knowledge & Systems',
    sub_class: '005.1 - Algorithms',
    publisher: 'MIT Press',
    publication_year: 2022,
    edition: '4th',
    language: 'English',
    shelf_location: 'Rack A1',
    description: 'Classic textbook on algorithms',
    cover_etag: null,
    total_qty: 4,
    available_qty: 3,
    is_active: true,
    created_at: new Date('2026-12-29T00:00:00Z'),
    updated_at: new Date('2026-12-29T00:00:00Z'),
    ...overrides,
  });

  function createServiceHarness(opts?: { isLibrarian?: boolean }) {
    const isLib = opts?.isLibrarian ?? true;
    const prisma = {
      user: {
        findUnique: jest.fn().mockResolvedValue({
          id: isLib ? 'usr_lib' : 'usr_emp',
          employeeId: isLib ? '147' : '167',
          fullName: isLib ? 'Harshani' : 'Kasun',
          status: EmploymentStatus.PERMANENT,
        }),
      },
    };
    const queries: Array<{ sql: string; params?: unknown[] }> = [];
    const txQueries: Array<{ sql: string; params?: unknown[] }> = [];

    const libraryDb = {
      isConfigured: jest.fn().mockReturnValue(true),
      query: jest.fn(),
      withTransaction: jest.fn(),
    };
    const notifications = { create: jest.fn(), createMany: jest.fn() };
    const settings = {
      getUploadLimits: jest.fn().mockResolvedValue({ maxPhotoSizeMB: 5 }),
    };

    const service = new LibraryService(
      prisma as never,
      libraryDb as never,
      notifications as never,
      settings as never,
    );

    return { service, prisma, libraryDb, queries, txQueries };
  }

  it('filters listBooks by category, bookClass, subClass, and returns classificationFacets', async () => {
    const { service, libraryDb } = createServiceHarness({ isLibrarian: false });
    const row = makeBookRow();

    libraryDb.query.mockImplementation((sql: string) => {
      if (sql.includes('information_schema.columns')) {
        return Promise.resolve({
          rows: [{ column_name: 'book_class' }, { column_name: 'sub_class' }],
        });
      }
      if (sql.includes('GROUP BY category, book_class, sub_class')) {
        return Promise.resolve({
          rows: [
            {
              category: row.category,
              book_class: row.book_class,
              sub_class: row.sub_class,
              count: 2,
            },
          ],
        });
      }
      if (sql.includes('FROM library_loans')) {
        return Promise.resolve({ rows: [] });
      }
      if (sql.includes('SUM(total_qty)')) {
        return Promise.resolve({
          rows: [
            { total_titles: '2', total_copies: '6', available_copies: '5' },
          ],
        });
      }
      return Promise.resolve({ rows: [row] });
    });

    const result = await service.listBooks('usr_emp', {
      category: '000 - Computer Science, Information & General Works',
      bookClass: '000 - Computer Science, Knowledge & Systems',
      subClass: '005.1 - Algorithms',
      search: 'Algorithms',
    });

    const booksQueryCall = libraryDb.query.mock.calls.find(([sql]: [string]) =>
      sql.includes('FROM library_books b'),
    ) as [string, unknown[]];

    expect(booksQueryCall).toBeDefined();
    expect(booksQueryCall[0]).toContain('LOWER(b.category) = LOWER($1)');
    expect(booksQueryCall[0]).toContain(
      "LOWER(COALESCE(b.book_class, '')) = LOWER($2)",
    );
    expect(booksQueryCall[0]).toContain(
      "LOWER(COALESCE(b.sub_class, '')) = LOWER($3)",
    );
    expect(booksQueryCall[1]).toEqual([
      '000 - Computer Science, Information & General Works',
      '000 - Computer Science, Knowledge & Systems',
      '005.1 - Algorithms',
      '%Algorithms%',
      'ALGORITHMS',
      'ALGORITHMS%',
    ]);
    expect(booksQueryCall[0]).toContain('WHEN UPPER(b.book_code) = $5 THEN 0');
    expect(result.books[0]).toMatchObject({
      category: row.category,
      bookClass: row.book_class,
      subClass: row.sub_class,
    });
    expect(result.classificationFacets).toEqual([
      {
        category: row.category,
        bookClass: row.book_class,
        subClass: row.sub_class,
        count: 2,
      },
    ]);
  });

  it('prioritizes exact and leading-zero-normalized Book Code (Acc No) matches on numeric search', async () => {
    const { service, libraryDb } = createServiceHarness({ isLibrarian: false });
    const row = makeBookRow({ book_code: '00161', title: 'Fluid Mechanics' });

    libraryDb.query.mockImplementation((sql: string) => {
      if (sql.includes('information_schema.columns')) {
        return Promise.resolve({
          rows: [{ column_name: 'book_class' }, { column_name: 'sub_class' }],
        });
      }
      if (sql.includes('GROUP BY category, book_class, sub_class')) {
        return Promise.resolve({ rows: [] });
      }
      if (sql.includes('FROM library_loans')) {
        return Promise.resolve({ rows: [] });
      }
      if (sql.includes('SUM(total_qty)')) {
        return Promise.resolve({
          rows: [
            { total_titles: '1', total_copies: '1', available_copies: '1' },
          ],
        });
      }
      return Promise.resolve({ rows: [row] });
    });

    const result = await service.listBooks('usr_emp', { search: '161' });
    const booksQueryCall = libraryDb.query.mock.calls.find(([sql]: [string]) =>
      sql.includes('FROM library_books b'),
    ) as [string, unknown[]];

    expect(booksQueryCall[0]).toContain("LTRIM(b.book_code, '0')");
    expect(booksQueryCall[1]).toEqual(['%161%', '161', '161%', '161']);
    expect(result.books[0].bookCode).toBe('00161');
  });

  it('persists bookClass and subClass on createBook and defaults empty category to DDC 000', async () => {
    const { service, libraryDb } = createServiceHarness({ isLibrarian: true });
    let insertParams: unknown[] = [];

    libraryDb.query.mockResolvedValue({
      rows: [{ column_name: 'book_class' }, { column_name: 'sub_class' }],
    });

    libraryDb.withTransaction.mockImplementation(
      async (fn: (client: { query: jest.Mock }) => Promise<unknown>) => {
        const client = {
          query: jest.fn((sql: string, params?: unknown[]) => {
            if (sql.includes('nextval')) {
              return Promise.resolve({ rows: [{ seq: 1 }] });
            }
            insertParams = params ?? [];
            return Promise.resolve({
              rows: [
                makeBookRow({
                  category: DEFAULT_LIBRARY_CATEGORY,
                  book_class: '020 - Library & Information Sciences',
                  sub_class: 'Cataloging',
                }),
              ],
            });
          }),
        };
        return fn(client);
      },
    );

    const created = await service.createBook('usr_lib', {
      title: 'Library Cataloging Basics',
      author: 'Jane Doe',
      bookClass: '020 - Library & Information Sciences',
      subClass: 'Cataloging',
      totalQty: 2,
    });

    expect(insertParams[4]).toBe(DEFAULT_LIBRARY_CATEGORY);
    expect(insertParams[5]).toBe('020 - Library & Information Sciences');
    expect(insertParams[6]).toBe('Cataloging');
    expect(created.bookClass).toBe('020 - Library & Information Sciences');
    expect(created.subClass).toBe('Cataloging');
  });

  it('updates and clears bookClass and subClass cleanly on updateBook', async () => {
    const { service, libraryDb } = createServiceHarness({ isLibrarian: true });
    let updateParams: unknown[] = [];
    const existing = makeBookRow();

    libraryDb.query.mockResolvedValue({
      rows: [{ column_name: 'book_class' }, { column_name: 'sub_class' }],
    });

    libraryDb.withTransaction.mockImplementation(
      async (fn: (client: { query: jest.Mock }) => Promise<unknown>) => {
        const client = {
          query: jest.fn((sql: string, params?: unknown[]) => {
            if (sql.includes('FOR UPDATE')) {
              return Promise.resolve({ rows: [existing] });
            }
            updateParams = params ?? [];
            return Promise.resolve({
              rows: [
                makeBookRow({
                  category: '600 - Technology',
                  book_class: '620 - Engineering',
                  sub_class: null,
                }),
              ],
            });
          }),
        };
        return fn(client);
      },
    );

    const updated = await service.updateBook('usr_lib', existing.id, {
      category: '600 - Technology',
      bookClass: '620 - Engineering',
      subClass: null,
    });

    expect(updateParams[4]).toBe('600 - Technology');
    expect(updateParams[5]).toBe('620 - Engineering');
    expect(updateParams[6]).toBeNull();
    expect(updateParams[updateParams.length - 1]).toBe(existing.id);
    expect(updated.category).toBe('600 - Technology');
    expect(updated.bookClass).toBe('620 - Engineering');
    expect(updated.subClass).toBeNull();
  });
});
