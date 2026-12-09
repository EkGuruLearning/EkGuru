ALTER TABLE support_orders ADD COLUMN next_check_at INTEGER;

UPDATE support_orders
SET next_check_at = CAST(strftime('%s', 'now') AS INTEGER) * 1000
WHERE payment_id IS NULL AND created_at >= (CAST(strftime('%s', 'now') AS INTEGER) * 1000 - 604800000);

CREATE INDEX IF NOT EXISTS support_recovery_due ON support_orders(next_check_at)
  WHERE payment_id IS NULL AND next_check_at IS NOT NULL;

CREATE TABLE IF NOT EXISTS support_gateway_ready (
  slot INTEGER PRIMARY KEY CHECK (slot = 1),
  credential_hash TEXT NOT NULL CHECK (length(credential_hash) = 64),
  verified_at INTEGER NOT NULL
);
