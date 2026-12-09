ALTER TABLE support_orders ADD COLUMN public_consent_version INTEGER NOT NULL DEFAULT 1 CHECK (public_consent_version IN (1, 2));
ALTER TABLE support_orders ADD COLUMN public_note TEXT CHECK (public_note IS NULL OR (
  public_consent_version = 2 AND show_name = 1 AND length(public_note) BETWEEN 1 AND 160
));

CREATE INDEX IF NOT EXISTS support_captured_ledger ON support_orders(captured_at, payment_id)
  WHERE captured_at IS NOT NULL;

-- Append-only cursor for the private spreadsheet sync. No names, notes,
-- customer contact data or credentials belong in this export.
CREATE TABLE support_sheet_export (
  seq INTEGER PRIMARY KEY AUTOINCREMENT,
  payment_id TEXT NOT NULL UNIQUE,
  captured_at INTEGER NOT NULL,
  amount_minor INTEGER NOT NULL,
  show_name INTEGER NOT NULL CHECK (show_name IN (0, 1))
);
INSERT INTO support_sheet_export (payment_id, captured_at, amount_minor, show_name)
SELECT payment_id, captured_at, amount_minor, show_name
FROM support_orders WHERE payment_id IS NOT NULL AND captured_at IS NOT NULL
ORDER BY captured_at, payment_id;

CREATE TRIGGER support_export_on_capture
AFTER UPDATE OF captured_at ON support_orders
WHEN OLD.captured_at IS NULL AND NEW.captured_at IS NOT NULL
BEGIN
  INSERT INTO support_sheet_export (payment_id, captured_at, amount_minor, show_name)
  VALUES(NEW.payment_id, NEW.captured_at, NEW.amount_minor, NEW.show_name);
END;
