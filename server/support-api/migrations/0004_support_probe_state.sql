CREATE TABLE IF NOT EXISTS support_gateway_probe (
  slot INTEGER PRIMARY KEY CHECK (slot=1),
  attempted_at INTEGER NOT NULL,
  result TEXT NOT NULL CHECK (result IN ('checking','ok','credential_format','gateway_auth','unavailable'))
);
