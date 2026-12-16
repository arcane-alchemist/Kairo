CREATE TABLE mobile_sessions (
  refresh_hash TEXT PRIMARY KEY,
  wallet TEXT NOT NULL,
  access_hash TEXT UNIQUE,
  access_expires_at INTEGER NOT NULL DEFAULT 0
);
