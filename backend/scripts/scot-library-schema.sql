-- SCOT Campus Library Management Database Schema (`scot-library`)
-- Idempotent DDL for PostgreSQL 16+ / Google Cloud SQL PostgreSQL 19.

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- 1. Books Catalog
CREATE TABLE IF NOT EXISTS library_books (
  id                TEXT PRIMARY KEY DEFAULT ('libb_' || replace(gen_random_uuid()::text, '-', '')),
  book_code         TEXT NOT NULL UNIQUE,
  title             TEXT NOT NULL,
  author            TEXT NOT NULL,
  isbn              TEXT,
  category          TEXT NOT NULL DEFAULT 'General',
  publisher         TEXT,
  publication_year  INTEGER,
  edition           TEXT,
  language          TEXT NOT NULL DEFAULT 'English',
  shelf_location    TEXT,
  description       TEXT,
  cover_image_url   TEXT,
  total_qty         INTEGER NOT NULL DEFAULT 1 CHECK (total_qty >= 0),
  available_qty     INTEGER NOT NULL DEFAULT 1 CHECK (available_qty >= 0 AND available_qty <= total_qty),
  is_active         BOOLEAN NOT NULL DEFAULT TRUE,
  created_by_id     TEXT,
  updated_by_id     TEXT,
  created_at        TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at        TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_library_books_active_category
  ON library_books (is_active, category, title);

CREATE INDEX IF NOT EXISTS idx_library_books_title_lower
  ON library_books (LOWER(title));

CREATE INDEX IF NOT EXISTS idx_library_books_isbn
  ON library_books (isbn)
  WHERE isbn IS NOT NULL;

-- 2. Borrow / Return Transactions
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
  handover_date        DATE,
  due_date             DATE,
  duration_days        INTEGER CHECK (duration_days IS NULL OR duration_days > 0),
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

CREATE INDEX IF NOT EXISTS idx_library_loans_user_status
  ON library_loans (user_id, status, requested_at DESC);

CREATE INDEX IF NOT EXISTS idx_library_loans_book_status
  ON library_loans (book_id, status);

CREATE INDEX IF NOT EXISTS idx_library_loans_status_due
  ON library_loans (status, due_date)
  WHERE status = 'ISSUED';

CREATE INDEX IF NOT EXISTS idx_library_loans_reminder
  ON library_loans (due_date)
  WHERE status = 'ISSUED' AND reminder_sent_at IS NULL;

CREATE INDEX IF NOT EXISTS idx_library_loans_dept_date
  ON library_loans (department_id, requested_at DESC);

CREATE INDEX IF NOT EXISTS idx_library_loans_emp_no
  ON library_loans (employee_no);

CREATE INDEX IF NOT EXISTS idx_library_loans_handover_date
  ON library_loans (handover_date);

CREATE INDEX IF NOT EXISTS idx_library_loans_returned_date
  ON library_loans (returned_date);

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
