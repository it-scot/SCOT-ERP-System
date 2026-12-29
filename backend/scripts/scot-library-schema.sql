-- SCOT Campus Library Management Database Schema (`scot-library`)
-- Idempotent production DDL for PostgreSQL 16+ / Google Cloud SQL PostgreSQL 19.

CREATE EXTENSION IF NOT EXISTS pgcrypto;
CREATE EXTENSION IF NOT EXISTS pg_trgm;

-- 1. Books Catalog
CREATE TABLE IF NOT EXISTS library_books (
  id                TEXT PRIMARY KEY DEFAULT ('libb_' || replace(gen_random_uuid()::text, '-', '')),
  book_code         TEXT NOT NULL UNIQUE,
  title             TEXT NOT NULL,
  author            TEXT NOT NULL,
  isbn              TEXT,
  category          TEXT NOT NULL DEFAULT '000 - Computer Science, Information & General Works',
  book_class        TEXT,
  sub_class         TEXT,
  publisher         TEXT,
  publication_year  INTEGER,
  edition           TEXT,
  language          TEXT NOT NULL DEFAULT 'English',
  shelf_location    TEXT,
  description       TEXT,
  cover_image_url   TEXT,
  cover_etag        TEXT,
  cover_mime        TEXT,
  cover_data        BYTEA,
  total_qty         INTEGER NOT NULL DEFAULT 1 CHECK (total_qty >= 0),
  available_qty     INTEGER NOT NULL DEFAULT 1 CHECK (available_qty >= 0 AND available_qty <= total_qty),
  is_active         BOOLEAN NOT NULL DEFAULT TRUE,
  created_by_id     TEXT,
  updated_by_id     TEXT,
  created_at        TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at        TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Additive upgrades for existing deployments
ALTER TABLE library_books ADD COLUMN IF NOT EXISTS cover_etag TEXT;
ALTER TABLE library_books ADD COLUMN IF NOT EXISTS cover_mime TEXT;
ALTER TABLE library_books ADD COLUMN IF NOT EXISTS cover_data BYTEA;
ALTER TABLE library_books ADD COLUMN IF NOT EXISTS book_class TEXT;
ALTER TABLE library_books ADD COLUMN IF NOT EXISTS sub_class TEXT;
ALTER TABLE library_books
  ALTER COLUMN category SET DEFAULT '000 - Computer Science, Information & General Works';

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'chk_library_books_nonempty_title_author'
  ) THEN
    ALTER TABLE library_books
      ADD CONSTRAINT chk_library_books_nonempty_title_author
      CHECK (length(trim(title)) > 0 AND length(trim(author)) > 0);
  END IF;
END $$;

-- O(1) lock-free sequence for LIB-0001, LIB-0002, ...
CREATE SEQUENCE IF NOT EXISTS library_book_code_seq START 1;
SELECT setval(
  'library_book_code_seq',
  GREATEST(
    1,
    COALESCE(
      (SELECT MAX(substring(book_code FROM '^LIB-([0-9]+)$')::bigint)
       FROM library_books
       WHERE book_code ~ '^LIB-[0-9]+$'),
      0
    )
  ),
  EXISTS (SELECT 1 FROM library_books WHERE book_code ~ '^LIB-[0-9]+$')
);

-- Drop unused / superseded index
DROP INDEX IF EXISTS idx_library_books_title_lower;

CREATE UNIQUE INDEX IF NOT EXISTS uq_library_books_code_upper
  ON library_books (UPPER(book_code));

CREATE INDEX IF NOT EXISTS idx_library_books_active_category
  ON library_books (is_active, category, title);

CREATE INDEX IF NOT EXISTS idx_library_books_active_category_lower
  ON library_books (is_active, LOWER(category), created_at DESC);

CREATE INDEX IF NOT EXISTS idx_library_books_active_hierarchy
  ON library_books (is_active, LOWER(category), LOWER(COALESCE(book_class, '')), LOWER(COALESCE(sub_class, '')));

CREATE INDEX IF NOT EXISTS idx_library_books_isbn
  ON library_books (isbn)
  WHERE isbn IS NOT NULL;

DROP INDEX IF EXISTS idx_library_books_search_trgm;
CREATE INDEX IF NOT EXISTS idx_library_books_search_trgm
  ON library_books USING gin (
    (title || ' ' || author || ' ' || book_code || ' ' || COALESCE(isbn, '') || ' ' || category || ' ' || COALESCE(book_class, '') || ' ' || COALESCE(sub_class, '')) gin_trgm_ops
  );

-- 2. Per-year atomic loan number counter (LN-YYYY-0001, ...)
CREATE TABLE IF NOT EXISTS library_loan_counters (
  year      INTEGER PRIMARY KEY,
  last_seq  INTEGER NOT NULL DEFAULT 0
);

-- 3. Borrow / Return Transactions
CREATE TABLE IF NOT EXISTS library_loans (
  id                   TEXT PRIMARY KEY DEFAULT ('libl_' || replace(gen_random_uuid()::text, '-', '')),
  loan_no              TEXT NOT NULL UNIQUE,
  book_id              TEXT NOT NULL REFERENCES library_books(id) ON DELETE RESTRICT,
  user_id              TEXT NOT NULL,
  employee_no          TEXT,
  employee_name        TEXT NOT NULL,
  employee_email       TEXT,
  department_id        TEXT,
  department_name      TEXT,
  status               TEXT NOT NULL DEFAULT 'REQUESTED'
                       CHECK (status IN ('REQUESTED', 'ISSUED', 'RETURNED', 'REJECTED', 'CANCELLED')),
  request_notes        TEXT,
  requested_at         TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  requested_date       DATE NOT NULL DEFAULT ((NOW() AT TIME ZONE 'Asia/Colombo')::date),
  handover_date        DATE,
  due_date             DATE,
  duration_days        INTEGER CHECK (duration_days IS NULL OR (duration_days >= 1 AND duration_days <= 365)),
  issued_at            TIMESTAMPTZ,
  issued_by_id         TEXT,
  issued_by_name       TEXT,
  handover_notes       TEXT,
  reminder_sent_at     TIMESTAMPTZ,
  returned_date        DATE,
  returned_at          TIMESTAMPTZ,
  returned_by_id       TEXT,
  returned_by_name     TEXT,
  return_condition     TEXT,
  return_notes         TEXT,
  rejected_at          TIMESTAMPTZ,
  rejected_by_id       TEXT,
  rejection_reason     TEXT,
  created_at           TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at           TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Additive columns & constraints for existing deployments
ALTER TABLE library_loans
  ADD COLUMN IF NOT EXISTS requested_date DATE NOT NULL DEFAULT ((NOW() AT TIME ZONE 'Asia/Colombo')::date);

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public'
      AND table_name = 'library_loans'
      AND column_name = 'employee_no_norm'
  ) THEN
    ALTER TABLE library_loans
      ADD COLUMN employee_no_norm TEXT GENERATED ALWAYS AS (
        CASE
          WHEN NULLIF(TRIM(COALESCE(employee_no, '')), '') IS NULL THEN ''
          WHEN TRIM(employee_no) ~ '^[0-9]+$'
            THEN COALESCE(NULLIF(LTRIM(TRIM(employee_no), '0'), ''), '0')
          ELSE UPPER(TRIM(employee_no))
        END
      ) STORED;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'library_loans'
      AND column_name = 'overdue_notified_at'
  ) THEN
    ALTER TABLE library_loans
      ADD COLUMN overdue_notified_at TIMESTAMPTZ;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'chk_library_loans_due_after_handover'
  ) THEN
    ALTER TABLE library_loans
      ADD CONSTRAINT chk_library_loans_due_after_handover
      CHECK (due_date IS NULL OR handover_date IS NULL OR due_date > handover_date);
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'chk_library_loans_duration_range'
  ) THEN
    ALTER TABLE library_loans
      ADD CONSTRAINT chk_library_loans_duration_range
      CHECK (duration_days IS NULL OR (duration_days >= 1 AND duration_days <= 365));
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'chk_library_loans_returned_after_handover'
  ) THEN
    ALTER TABLE library_loans
      ADD CONSTRAINT chk_library_loans_returned_after_handover
      CHECK (returned_date IS NULL OR handover_date IS NULL OR returned_date >= handover_date);
  END IF;
END $$;

-- Sync existing loan counters (safe no-op on empty table)
INSERT INTO library_loan_counters (year, last_seq)
SELECT
  substring(loan_no FROM '^LN-([0-9]{4})-')::int AS yr,
  MAX(substring(loan_no FROM '^LN-[0-9]{4}-([0-9]+)$')::int) AS max_seq
FROM library_loans
WHERE loan_no ~ '^LN-[0-9]{4}-[0-9]+$'
GROUP BY 1
ON CONFLICT (year) DO UPDATE
  SET last_seq = GREATEST(library_loan_counters.last_seq, EXCLUDED.last_seq);

-- Prevent duplicate active request/borrow for the same user + book at DB layer
CREATE UNIQUE INDEX IF NOT EXISTS uq_library_loans_user_book_active
  ON library_loans (book_id, user_id)
  WHERE status IN ('REQUESTED', 'ISSUED');

-- Drop superseded non-normalized emp_no index
DROP INDEX IF EXISTS idx_library_loans_emp_no;

CREATE INDEX IF NOT EXISTS idx_library_loans_emp_no_norm
  ON library_loans (employee_no_norm)
  WHERE employee_no_norm <> '';

CREATE INDEX IF NOT EXISTS idx_library_loans_user_status
  ON library_loans (user_id, status, requested_at DESC);

CREATE INDEX IF NOT EXISTS idx_library_loans_book_status
  ON library_loans (book_id, status);

CREATE INDEX IF NOT EXISTS idx_library_loans_status_requested
  ON library_loans (requested_at DESC)
  WHERE status = 'REQUESTED';

CREATE INDEX IF NOT EXISTS idx_library_loans_status_due
  ON library_loans (status, due_date)
  WHERE status = 'ISSUED';

CREATE INDEX IF NOT EXISTS idx_library_loans_reminder
  ON library_loans (due_date)
  WHERE status = 'ISSUED' AND reminder_sent_at IS NULL;

CREATE INDEX IF NOT EXISTS idx_library_loans_overdue
  ON library_loans (due_date)
  WHERE status = 'ISSUED' AND overdue_notified_at IS NULL;

CREATE INDEX IF NOT EXISTS idx_library_loans_dept_date
  ON library_loans (department_id, requested_at DESC);

CREATE INDEX IF NOT EXISTS idx_library_loans_requested_date
  ON library_loans (requested_date);

CREATE INDEX IF NOT EXISTS idx_library_loans_handover_date
  ON library_loans (handover_date)
  WHERE handover_date IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_library_loans_due_date
  ON library_loans (due_date)
  WHERE due_date IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_library_loans_returned_date
  ON library_loans (returned_date)
  WHERE returned_date IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_library_loans_sort_ts
  ON library_loans (COALESCE(issued_at, requested_at) DESC);

CREATE INDEX IF NOT EXISTS idx_library_loans_search_trgm
  ON library_loans USING gin (
    (loan_no || ' ' || employee_name || ' ' || COALESCE(employee_no, '') || ' ' || COALESCE(department_name, '')) gin_trgm_ops
  );

-- Auto-updated_at trigger
CREATE OR REPLACE FUNCTION set_library_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_library_books_updated ON library_books;
CREATE TRIGGER trg_library_books_updated
BEFORE UPDATE ON library_books
FOR EACH ROW EXECUTE FUNCTION set_library_updated_at();

DROP TRIGGER IF EXISTS trg_library_loans_updated ON library_loans;
CREATE TRIGGER trg_library_loans_updated
BEFORE UPDATE ON library_loans
FOR EACH ROW EXECUTE FUNCTION set_library_updated_at();
