ALTER TABLE support_orders ADD COLUMN support_note TEXT CHECK (support_note IS NULL OR length(support_note) BETWEEN 1 AND 160);

CREATE TABLE IF NOT EXISTS support_checkout_attempt (
  slot INTEGER PRIMARY KEY CHECK (slot = 1),
  at_ms INTEGER NOT NULL,
  phase TEXT NOT NULL,
  result TEXT NOT NULL
);
