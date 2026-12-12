-- Staff form wizard: Title.REV + Spouse contact/address fields
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_enum e
    JOIN pg_type t ON e.enumtypid = t.oid
    WHERE t.typname = 'Title' AND e.enumlabel = 'REV'
  ) THEN
    ALTER TYPE "Title" ADD VALUE 'REV';
  END IF;
END $$;

ALTER TABLE spouses ADD COLUMN IF NOT EXISTS title "Title";
ALTER TABLE spouses ADD COLUMN IF NOT EXISTS address TEXT;
ALTER TABLE spouses ADD COLUMN IF NOT EXISTS "mobile2" TEXT;
ALTER TABLE spouses ADD COLUMN IF NOT EXISTS landline TEXT;
