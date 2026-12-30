-- Pre-existing refresh credentials without an issuance date must reauthenticate.
ALTER TABLE mobile_sessions ADD COLUMN refresh_expires_at INTEGER NOT NULL DEFAULT 0;
ALTER TABLE mobile_sessions ADD COLUMN absolute_expires_at INTEGER NOT NULL DEFAULT 0;
