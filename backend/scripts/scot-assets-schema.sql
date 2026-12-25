-- ============================================================================
-- SCOT ASSETS DATABASE — CLEAN RELATIONAL SCHEMA, INDEXES & VIEWS
-- Target database : scot-assets (PostgreSQL)
-- Source system   : AssetFlow (legacy NoSQL export)
-- Safe to re-run  : All DDL statements use IF NOT EXISTS / CREATE OR REPLACE
-- ============================================================================

CREATE TABLE IF NOT EXISTS departments (
  name       TEXT PRIMARY KEY,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS employees (
  id          TEXT PRIMARY KEY,
  emp_no      TEXT NOT NULL,
  name        TEXT NOT NULL,
  email       TEXT,
  department  TEXT NOT NULL REFERENCES departments(name) ON UPDATE CASCADE,
  designation TEXT,
  status      TEXT NOT NULL DEFAULT 'Active',
  created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_employees_emp_no
  ON employees (emp_no);
CREATE INDEX IF NOT EXISTS idx_employees_emp_no_norm
  ON employees (UPPER(TRIM(emp_no)));
CREATE INDEX IF NOT EXISTS idx_employees_email_lower
  ON employees (LOWER(TRIM(email)));
CREATE INDEX IF NOT EXISTS idx_employees_department
  ON employees (department);
CREATE INDEX IF NOT EXISTS idx_employees_status
  ON employees (status);

CREATE TABLE IF NOT EXISTS assets (
  id                   TEXT PRIMARY KEY,
  code                 TEXT UNIQUE NOT NULL,
  legacy_code          TEXT,
  name                 TEXT NOT NULL,
  category             TEXT NOT NULL,
  type                 TEXT NOT NULL,
  brand                TEXT,
  model                TEXT,
  serial_number        TEXT,
  location             TEXT,
  allocation_type      TEXT,
  assigned_department  TEXT REFERENCES departments(name) ON UPDATE CASCADE ON DELETE SET NULL,
  status               TEXT NOT NULL,
  effective_status     TEXT NOT NULL,
  employee_id          TEXT REFERENCES employees(id) ON DELETE SET NULL,
  custodian_name       TEXT,
  custodian_department TEXT,
  condition            TEXT NOT NULL,
  verified             BOOLEAN NOT NULL DEFAULT FALSE,
  details              TEXT,
  specs                JSONB NOT NULL DEFAULT '{}'::jsonb,
  image_key            TEXT,
  updated_at           DATE,
  imported_at          TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE assets ADD COLUMN IF NOT EXISTS legacy_code TEXT;
ALTER TABLE assets ADD COLUMN IF NOT EXISTS imported_at TIMESTAMPTZ NOT NULL DEFAULT NOW();

CREATE INDEX IF NOT EXISTS idx_assets_employee_id
  ON assets (employee_id);
CREATE INDEX IF NOT EXISTS idx_assets_category
  ON assets (category);
CREATE INDEX IF NOT EXISTS idx_assets_type
  ON assets (type);
CREATE INDEX IF NOT EXISTS idx_assets_effective_status
  ON assets (effective_status);
CREATE INDEX IF NOT EXISTS idx_assets_serial_number
  ON assets (serial_number);
CREATE INDEX IF NOT EXISTS idx_assets_assigned_department
  ON assets (assigned_department);
CREATE INDEX IF NOT EXISTS idx_assets_location
  ON assets (location);
CREATE INDEX IF NOT EXISTS idx_assets_specs_gin
  ON assets USING GIN (specs);

CREATE TABLE IF NOT EXISTS asset_history (
  id            TEXT PRIMARY KEY,
  asset_id      TEXT REFERENCES assets(id) ON DELETE CASCADE,
  employee_id   TEXT REFERENCES employees(id) ON DELETE SET NULL,
  event_type    TEXT NOT NULL,
  event_date    DATE,
  created_at    TIMESTAMPTZ,
  employee_name TEXT,
  department    TEXT,
  note          TEXT
);

CREATE INDEX IF NOT EXISTS idx_asset_history_asset_id
  ON asset_history (asset_id);
CREATE INDEX IF NOT EXISTS idx_asset_history_employee_id
  ON asset_history (employee_id);
CREATE INDEX IF NOT EXISTS idx_asset_history_event_date
  ON asset_history (event_date DESC);

CREATE TABLE IF NOT EXISTS toner_stock (
  id               TEXT PRIMARY KEY,
  printer_model    TEXT NOT NULL,
  printer_brand    TEXT,
  toner_model      TEXT NOT NULL,
  color            TEXT NOT NULL,
  quantity         INTEGER NOT NULL DEFAULT 0,
  min_stock        INTEGER NOT NULL DEFAULT 0,
  storage_location TEXT,
  notes            TEXT,
  updated_at       DATE
);

CREATE TABLE IF NOT EXISTS toner_transactions (
  id               TEXT PRIMARY KEY,
  toner_id         TEXT REFERENCES toner_stock(id) ON DELETE SET NULL,
  printer_asset_id TEXT REFERENCES assets(id) ON DELETE SET NULL,
  printer_code     TEXT,
  printer_name     TEXT,
  printer_model    TEXT NOT NULL,
  toner_model      TEXT NOT NULL,
  color            TEXT,
  tx_type          TEXT NOT NULL,
  quantity         INTEGER NOT NULL,
  resulting_stock  INTEGER NOT NULL,
  department       TEXT,
  recipient_name   TEXT,
  performed_by     TEXT,
  tx_date          DATE,
  created_at       TIMESTAMPTZ,
  note             TEXT
);

CREATE INDEX IF NOT EXISTS idx_toner_tx_toner_id
  ON toner_transactions (toner_id);
CREATE INDEX IF NOT EXISTS idx_toner_tx_printer_id
  ON toner_transactions (printer_asset_id);

CREATE TABLE IF NOT EXISTS department_requirements (
  id              TEXT PRIMARY KEY,
  department      TEXT NOT NULL,
  item            TEXT NOT NULL,
  quantity        INTEGER NOT NULL DEFAULT 1,
  needed_date     DATE,
  reason          TEXT,
  status          TEXT NOT NULL DEFAULT 'Pending',
  requester_name  TEXT,
  requester_email TEXT,
  created_at      TIMESTAMPTZ
);

-- ============================================================================
-- RELATIONAL VIEWS FOR REPORTING & UMS INTEGRATION
-- ============================================================================

CREATE OR REPLACE VIEW vw_employee_assigned_assets AS
SELECT
  e.id            AS employee_id,
  e.emp_no,
  e.name          AS employee_name,
  e.department,
  e.designation,
  e.email,
  e.status        AS employee_status,
  a.id            AS asset_id,
  a.code          AS asset_code,
  a.legacy_code,
  a.name          AS asset_name,
  a.category,
  a.type          AS asset_type,
  a.brand,
  a.model,
  a.serial_number,
  a.location,
  a.status,
  a.effective_status,
  a.condition,
  a.verified,
  a.specs->>'processor'       AS processor,
  a.specs->>'pCores'          AS p_cores,
  a.specs->>'eCores'          AS e_cores,
  a.specs->>'ram'             AS ram,
  a.specs->>'storageSize'     AS storage_size,
  a.specs->>'storageType'     AS storage_type,
  a.specs->>'screenSize'      AS screen_size,
  a.specs->>'resolution'      AS resolution,
  a.specs->>'imei'            AS imei,
  a.specs->>'phoneNumber'     AS phone_number,
  a.specs->>'network'         AS network,
  a.specs->>'compatibleToner' AS compatible_toner,
  a.specs,
  a.details,
  a.updated_at
FROM employees e
JOIN assets a ON a.employee_id = e.id
ORDER BY e.department ASC, e.name ASC, a.category ASC, a.type ASC, a.code ASC;

CREATE OR REPLACE VIEW vw_asset_history_detailed AS
SELECT
  h.id                                  AS history_id,
  h.event_date,
  h.created_at,
  h.event_type,
  a.id                                  AS asset_id,
  a.code                                AS asset_code,
  a.name                                AS asset_name,
  a.category,
  a.type                                AS asset_type,
  a.serial_number,
  e.id                                  AS employee_id,
  e.emp_no,
  COALESCE(e.name, h.employee_name)     AS employee_name,
  COALESCE(e.department, h.department)  AS department,
  h.note
FROM asset_history h
LEFT JOIN assets a ON a.id = h.asset_id
LEFT JOIN employees e ON e.id = h.employee_id
ORDER BY COALESCE(h.created_at, h.event_date::timestamptz) DESC;

CREATE OR REPLACE VIEW vw_available_items AS
SELECT
  a.id                                  AS asset_id,
  a.code                                AS asset_code,
  a.name                                AS asset_name,
  a.category,
  a.type                                AS asset_type,
  a.brand,
  a.model,
  a.serial_number,
  COALESCE(a.location, 'Central Stock') AS location,
  a.condition,
  a.verified,
  a.specs,
  a.details,
  a.updated_at
FROM assets a
WHERE a.effective_status = 'Available'
ORDER BY a.category ASC, a.type ASC, a.code ASC;

CREATE OR REPLACE VIEW vw_asset_summary_by_category AS
SELECT
  category,
  type                                                    AS asset_type,
  COUNT(*)::int                                           AS total_count,
  COUNT(*) FILTER (WHERE effective_status = 'Assigned')::int  AS assigned_count,
  COUNT(*) FILTER (WHERE effective_status = 'Available')::int AS available_count,
  COUNT(*) FILTER (WHERE effective_status = 'In repair')::int AS in_repair_count,
  COUNT(*) FILTER (WHERE effective_status = 'Damage')::int    AS damaged_count
FROM assets
GROUP BY category, type
ORDER BY category ASC, total_count DESC, type ASC;

CREATE OR REPLACE VIEW vw_employee_asset_counts AS
SELECT
  e.id                                                      AS employee_id,
  e.emp_no,
  e.name                                                    AS employee_name,
  e.email,
  e.department,
  e.designation,
  e.status,
  COUNT(a.id)::int                                          AS total_assets,
  COUNT(a.id) FILTER (WHERE a.category = 'IT Asset')::int     AS it_assets,
  COUNT(a.id) FILTER (WHERE a.category = 'Non-IT Asset')::int AS non_it_assets
FROM employees e
LEFT JOIN assets a ON a.employee_id = e.id
GROUP BY e.id, e.emp_no, e.name, e.email, e.department, e.designation, e.status
ORDER BY e.department ASC, e.name ASC;
