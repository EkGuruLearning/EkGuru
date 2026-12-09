CREATE TABLE IF NOT EXISTS support_orders (
  order_id TEXT PRIMARY KEY NOT NULL,
  amount_minor INTEGER NOT NULL CHECK (amount_minor BETWEEN 100 AND 2500000),
  token_hash TEXT NOT NULL CHECK (length(token_hash) = 64),
  show_name INTEGER NOT NULL DEFAULT 0 CHECK (show_name IN (0,1)),
  display_name TEXT,
  created_at INTEGER NOT NULL,
  payment_id TEXT UNIQUE,
  captured_at INTEGER,
  CHECK ((show_name = 0 AND display_name IS NULL) OR (show_name = 1 AND display_name IS NOT NULL AND length(display_name) BETWEEN 1 AND 50)),
  CHECK ((payment_id IS NULL) = (captured_at IS NULL))
);
CREATE INDEX IF NOT EXISTS support_public_names ON support_orders(captured_at DESC)
  WHERE show_name = 1 AND captured_at IS NOT NULL;
