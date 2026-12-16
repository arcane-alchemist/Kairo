CREATE TABLE IF NOT EXISTS attendance_sessions (
  id TEXT PRIMARY KEY,
  event_id INTEGER NOT NULL,
  kind TEXT NOT NULL CHECK(kind IN ('QR', 'NFC')),
  rotation_seconds INTEGER NOT NULL DEFAULT 15,
  nonce TEXT NOT NULL,
  active INTEGER NOT NULL DEFAULT 1,
  expires_at INTEGER NOT NULL,
  created_by TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  stopped_at INTEGER
);
CREATE INDEX IF NOT EXISTS idx_attendance_sessions_event ON attendance_sessions(event_id, kind, active);

CREATE TABLE IF NOT EXISTS used_attendance_nonces (
  nonce_hash TEXT PRIMARY KEY,
  event_id INTEGER NOT NULL,
  wallet TEXT NOT NULL,
  expires_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_used_attendance_nonces_exp ON used_attendance_nonces(expires_at);
