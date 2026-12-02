import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';

export type UserRole = 'user' | 'admin';
export type OtpPurpose = 'register' | 'reset_password';

export interface PublicAuthUser {
  uid: string;
  email: string;
  displayName: string;
  emailVerified: boolean;
  role: UserRole;
  photoURL: string | null;
  createdAt: string;
}

interface UserRow {
  id: string;
  email: string;
  display_name: string;
  password_hash: string;
  password_salt: string;
  email_verified: number;
  role: string;
  failed_login_attempts: number;
  locked_until: number | null;
  created_at: number;
  updated_at: number;
}

interface OtpRow {
  id: string;
  user_id: string;
  email: string;
  purpose: string;
  code_hash: string;
  code_salt: string;
  attempts: number;
  expires_at: number;
  consumed_at: number | null;
  created_at: number;
}

interface SessionUserRow {
  session_id: string;
  expires_at: number;
  id: string;
  email: string;
  display_name: string;
  email_verified: number;
  role: string;
  created_at: number;
}

const ADMIN_EMAIL = (process.env.ADMIN_EMAIL || 'rehansayyedyt231@gmail.com')
  .trim()
  .toLowerCase();

export const OTP_TTL_MS = 10 * 60 * 1000; // 10 minutes
export const OTP_RESEND_COOLDOWN_MS = 30 * 1000; // 30 seconds
export const MAX_OTP_ATTEMPTS = 5;
export const MAX_LOGIN_ATTEMPTS = 5;
export const LOGIN_LOCKOUT_MS = 15 * 60 * 1000; // 15 minutes
export const SESSION_TTL_MS = 30 * 24 * 60 * 60 * 1000; // 30 days

const dataDir = path.resolve(process.cwd(), 'data');
fs.mkdirSync(dataDir, { recursive: true });
const dbPath = path.join(dataDir, 'auth.db');

const db = new DatabaseSync(dbPath);
db.exec(`
  PRAGMA journal_mode = WAL;
  PRAGMA foreign_keys = ON;

  CREATE TABLE IF NOT EXISTS users (
    id TEXT PRIMARY KEY,
    email TEXT NOT NULL UNIQUE,
    display_name TEXT NOT NULL,
    password_hash TEXT NOT NULL,
    password_salt TEXT NOT NULL,
    email_verified INTEGER NOT NULL DEFAULT 0,
    role TEXT NOT NULL DEFAULT 'user',
    failed_login_attempts INTEGER NOT NULL DEFAULT 0,
    locked_until INTEGER,
    created_at INTEGER NOT NULL,
    updated_at INTEGER NOT NULL
  );

  CREATE INDEX IF NOT EXISTS idx_users_email ON users(email);

  CREATE TABLE IF NOT EXISTS otp_tokens (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    email TEXT NOT NULL,
    purpose TEXT NOT NULL,
    code_hash TEXT NOT NULL,
    code_salt TEXT NOT NULL,
    attempts INTEGER NOT NULL DEFAULT 0,
    expires_at INTEGER NOT NULL,
    consumed_at INTEGER,
    created_at INTEGER NOT NULL
  );

  CREATE INDEX IF NOT EXISTS idx_otp_lookup
    ON otp_tokens(email, purpose, consumed_at, created_at DESC);

  CREATE TABLE IF NOT EXISTS sessions (
    id TEXT PRIMARY KEY,
    token_hash TEXT NOT NULL UNIQUE,
    user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    created_at INTEGER NOT NULL,
    last_seen_at INTEGER NOT NULL,
    expires_at INTEGER NOT NULL
  );

  CREATE INDEX IF NOT EXISTS idx_sessions_token_hash ON sessions(token_hash);
  CREATE INDEX IF NOT EXISTS idx_sessions_user_id ON sessions(user_id);
`);

export function normalizeEmail(raw: string): string {
  return raw.trim().toLowerCase();
}

export function hashPassword(password: string, salt?: string): {
  hash: string;
  salt: string;
} {
  const actualSalt = salt || crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, actualSalt, 64).toString('hex');
  return { hash: derived, salt: actualSalt };
}

export function verifyPassword(
  password: string,
  expectedHash: string,
  salt: string
): boolean {
  const derived = crypto.scryptSync(password, salt, 64);
  const expectedBuf = Buffer.from(expectedHash, 'hex');
  if (derived.length !== expectedBuf.length) {
    return false;
  }
  return crypto.timingSafeEqual(derived, expectedBuf);
}

function hashOtpCode(
  purpose: OtpPurpose,
  email: string,
  otp: string,
  salt: string
): string {
  return crypto
    .createHmac('sha256', salt)
    .update(`${purpose}:${email}:${otp}`)
    .digest('hex');
}

function verifyOtpHash(
  purpose: OtpPurpose,
  email: string,
  otp: string,
  expectedHash: string,
  salt: string
): boolean {
  const candidate = Buffer.from(hashOtpCode(purpose, email, otp, salt), 'hex');
  const expected = Buffer.from(expectedHash, 'hex');
  if (candidate.length !== expected.length) {
    return false;
  }
  return crypto.timingSafeEqual(candidate, expected);
}

function hashSessionToken(rawToken: string): string {
  return crypto.createHash('sha256').update(rawToken).digest('hex');
}

function toPublicUser(row: {
  id: string;
  email: string;
  display_name: string;
  email_verified: number;
  role: string;
  created_at: number;
}): PublicAuthUser {
  return {
    uid: row.id,
    email: row.email,
    displayName: row.display_name,
    emailVerified: row.email_verified === 1,
    role: row.role === 'admin' ? 'admin' : 'user',
    photoURL: null,
    createdAt: new Date(row.created_at).toISOString(),
  };
}

export function findUserByEmail(email: string): UserRow | null {
  const normalized = normalizeEmail(email);
  const stmt = db.prepare(
    `SELECT id, email, display_name, password_hash, password_salt, email_verified,
            role, failed_login_attempts, locked_until, created_at, updated_at
     FROM users
     WHERE email = ?`
  );
  const row = stmt.get(normalized) as UserRow | undefined;
  return row ?? null;
}

export function upsertPendingUser(params: {
  email: string;
  displayName: string;
  password: string;
}): UserRow {
  const normalized = normalizeEmail(params.email);
  const existing = findUserByEmail(normalized);
  const now = Date.now();
  const { hash, salt } = hashPassword(params.password);
  const role: UserRole = normalized === ADMIN_EMAIL ? 'admin' : 'user';

  if (existing) {
    if (existing.email_verified === 1) {
      throw new Error('ACCOUNT_ALREADY_EXISTS');
    }
    db.prepare(
      `UPDATE users
       SET display_name = ?, password_hash = ?, password_salt = ?, role = ?, updated_at = ?
       WHERE id = ?`
    ).run(params.displayName, hash, salt, role, now, existing.id);

    const updated = findUserByEmail(normalized);
    if (!updated) {
      throw new Error('Unable to load updated user record.');
    }
    return updated;
  }

  const userId = `usr_${crypto.randomBytes(12).toString('hex')}`;
  db.prepare(
    `INSERT INTO users (
       id, email, display_name, password_hash, password_salt,
       email_verified, role, failed_login_attempts, locked_until, created_at, updated_at
     ) VALUES (?, ?, ?, ?, ?, 0, ?, 0, NULL, ?, ?)`
  ).run(userId, normalized, params.displayName, hash, salt, role, now, now);

  const created = findUserByEmail(normalized);
  if (!created) {
    throw new Error('Unable to create user record.');
  }
  return created;
}

export function getLatestActiveOtp(
  email: string,
  purpose: OtpPurpose
): OtpRow | null {
  const normalized = normalizeEmail(email);
  const row = db
    .prepare(
      `SELECT id, user_id, email, purpose, code_hash, code_salt, attempts,
              expires_at, consumed_at, created_at
       FROM otp_tokens
       WHERE email = ? AND purpose = ? AND consumed_at IS NULL
       ORDER BY created_at DESC
       LIMIT 1`
    )
    .get(normalized, purpose) as OtpRow | undefined;
  return row ?? null;
}

export function createOtpToken(params: {
  userId: string;
  email: string;
  purpose: OtpPurpose;
}): { otp: string; expiresAt: number } {
  const normalized = normalizeEmail(params.email);
  const now = Date.now();
  const latest = getLatestActiveOtp(normalized, params.purpose);
  if (latest && now - latest.created_at < OTP_RESEND_COOLDOWN_MS) {
    const waitSeconds = Math.ceil(
      (OTP_RESEND_COOLDOWN_MS - (now - latest.created_at)) / 1000
    );
    const err = new Error(
      `Please wait ${waitSeconds}s before requesting another verification code.`
    ) as Error & { statusCode?: number; retryAfterSeconds?: number };
    err.statusCode = 429;
    err.retryAfterSeconds = waitSeconds;
    throw err;
  }

  // Invalidate any prior unconsumed OTPs for this email + purpose
  db.prepare(
    `UPDATE otp_tokens
     SET consumed_at = ?
     WHERE email = ? AND purpose = ? AND consumed_at IS NULL`
  ).run(now, normalized, params.purpose);

  const otp = crypto.randomInt(100000, 1000000).toString();
  const tokenId = `otp_${crypto.randomBytes(12).toString('hex')}`;
  const salt = crypto.randomBytes(16).toString('hex');
  const codeHash = hashOtpCode(params.purpose, normalized, otp, salt);
  const expiresAt = now + OTP_TTL_MS;

  db.prepare(
    `INSERT INTO otp_tokens (
       id, user_id, email, purpose, code_hash, code_salt,
       attempts, expires_at, consumed_at, created_at
     ) VALUES (?, ?, ?, ?, ?, ?, 0, ?, NULL, ?)`
  ).run(tokenId, params.userId, normalized, params.purpose, codeHash, salt, expiresAt, now);

  return { otp, expiresAt };
}

export function verifyOtpAndMarkConsumed(params: {
  email: string;
  purpose: OtpPurpose;
  otp: string;
}): UserRow {
  const normalized = normalizeEmail(params.email);
  const user = findUserByEmail(normalized);
  if (!user) {
    throw new Error('Invalid or expired verification code.');
  }

  const token = getLatestActiveOtp(normalized, params.purpose);
  if (!token) {
    throw new Error('No active verification code found. Please request a new OTP.');
  }

  const now = Date.now();
  if (now > token.expires_at) {
    db.prepare(`UPDATE otp_tokens SET consumed_at = ? WHERE id = ?`).run(now, token.id);
    throw new Error('Verification code has expired. Please request a new OTP.');
  }

  if (token.attempts >= MAX_OTP_ATTEMPTS) {
    db.prepare(`UPDATE otp_tokens SET consumed_at = ? WHERE id = ?`).run(now, token.id);
    throw new Error(
      'Too many invalid verification attempts. Please request a new OTP code.'
    );
  }

  const isMatch = verifyOtpHash(
    params.purpose,
    normalized,
    params.otp,
    token.code_hash,
    token.code_salt
  );

  if (!isMatch) {
    const nextAttempts = token.attempts + 1;
    db.prepare(`UPDATE otp_tokens SET attempts = ? WHERE id = ?`).run(
      nextAttempts,
      token.id
    );
    const remaining = MAX_OTP_ATTEMPTS - nextAttempts;
    if (remaining <= 0) {
      db.prepare(`UPDATE otp_tokens SET consumed_at = ? WHERE id = ?`).run(now, token.id);
      throw new Error(
        'Too many invalid verification attempts. Please request a new OTP code.'
      );
    }
    throw new Error(`Invalid verification code. ${remaining} attempt(s) remaining.`);
  }

  db.prepare(`UPDATE otp_tokens SET consumed_at = ? WHERE id = ?`).run(now, token.id);
  return user;
}

export function completeRegistrationVerification(userId: string): PublicAuthUser {
  const now = Date.now();
  db.prepare(
    `UPDATE users
     SET email_verified = 1, failed_login_attempts = 0, locked_until = NULL, updated_at = ?
     WHERE id = ?`
  ).run(now, userId);

  const row = db
    .prepare(
      `SELECT id, email, display_name, email_verified, role, created_at
       FROM users WHERE id = ?`
    )
    .get(userId) as
    | {
        id: string;
        email: string;
        display_name: string;
        email_verified: number;
        role: string;
        created_at: number;
      }
    | undefined;

  if (!row) {
    throw new Error('User account not found.');
  }
  return toPublicUser(row);
}

export function authenticateWithPassword(params: {
  email: string;
  password: string;
}):
  | { status: 'ok'; user: PublicAuthUser }
  | { status: 'unverified'; email: string; displayName: string; userId: string }
  | { status: 'locked'; minutesRemaining: number }
  | { status: 'invalid' } {
  const normalized = normalizeEmail(params.email);
  const user = findUserByEmail(normalized);
  const now = Date.now();

  if (!user) {
    // Constant-time dummy scrypt to reduce email enumeration timing leakage
    verifyPassword(params.password, '00'.repeat(64), '00'.repeat(16));
    return { status: 'invalid' };
  }

  if (user.locked_until && user.locked_until > now) {
    const minutesRemaining = Math.max(
      1,
      Math.ceil((user.locked_until - now) / 60000)
    );
    return { status: 'locked', minutesRemaining };
  }

  const passwordValid = verifyPassword(
    params.password,
    user.password_hash,
    user.password_salt
  );

  if (!passwordValid) {
    const nextFailed = user.failed_login_attempts + 1;
    const lockedUntil =
      nextFailed >= MAX_LOGIN_ATTEMPTS ? now + LOGIN_LOCKOUT_MS : null;
    db.prepare(
      `UPDATE users
       SET failed_login_attempts = ?, locked_until = ?, updated_at = ?
       WHERE id = ?`
    ).run(
      lockedUntil ? 0 : nextFailed,
      lockedUntil,
      now,
      user.id
    );
    return { status: 'invalid' };
  }

  db.prepare(
    `UPDATE users
     SET failed_login_attempts = 0, locked_until = NULL, updated_at = ?
     WHERE id = ?`
  ).run(now, user.id);

  if (user.email_verified !== 1) {
    return {
      status: 'unverified',
      email: user.email,
      displayName: user.display_name,
      userId: user.id,
    };
  }

  return { status: 'ok', user: toPublicUser(user) };
}

export function updateUserPasswordAndClearSessions(
  userId: string,
  newPassword: string
): void {
  const now = Date.now();
  const { hash, salt } = hashPassword(newPassword);
  db.prepare(
    `UPDATE users
     SET password_hash = ?, password_salt = ?, email_verified = 1,
         failed_login_attempts = 0, locked_until = NULL, updated_at = ?
     WHERE id = ?`
  ).run(hash, salt, now, userId);

  db.prepare(`DELETE FROM sessions WHERE user_id = ?`).run(userId);
}

export function createSession(userId: string): {
  rawToken: string;
  expiresAt: number;
} {
  const now = Date.now();
  const rawToken = crypto.randomBytes(32).toString('base64url');
  const tokenHash = hashSessionToken(rawToken);
  const sessionId = `ses_${crypto.randomBytes(12).toString('hex')}`;
  const expiresAt = now + SESSION_TTL_MS;

  // Opportunistic cleanup of expired sessions
  db.prepare(`DELETE FROM sessions WHERE expires_at < ?`).run(now);

  db.prepare(
    `INSERT INTO sessions (id, token_hash, user_id, created_at, last_seen_at, expires_at)
     VALUES (?, ?, ?, ?, ?, ?)`
  ).run(sessionId, tokenHash, userId, now, now, expiresAt);

  return { rawToken, expiresAt };
}

export function getUserFromSessionToken(rawToken: string): PublicAuthUser | null {
  if (!rawToken) {
    return null;
  }
  const now = Date.now();
  const tokenHash = hashSessionToken(rawToken);
  const row = db
    .prepare(
      `SELECT s.id AS session_id, s.expires_at,
              u.id, u.email, u.display_name, u.email_verified, u.role, u.created_at
       FROM sessions s
       JOIN users u ON u.id = s.user_id
       WHERE s.token_hash = ?`
    )
    .get(tokenHash) as SessionUserRow | undefined;

  if (!row) {
    return null;
  }

  if (row.expires_at < now || row.email_verified !== 1) {
    db.prepare(`DELETE FROM sessions WHERE id = ?`).run(row.session_id);
    return null;
  }

  // Sliding session refresh so users stay securely logged in until logout
  const nextExpires = now + SESSION_TTL_MS;
  db.prepare(
    `UPDATE sessions SET last_seen_at = ?, expires_at = ? WHERE id = ?`
  ).run(now, nextExpires, row.session_id);

  return toPublicUser(row);
}

export function deleteSessionByToken(rawToken: string): void {
  if (!rawToken) {
    return;
  }
  const tokenHash = hashSessionToken(rawToken);
  db.prepare(`DELETE FROM sessions WHERE token_hash = ?`).run(tokenHash);
}
