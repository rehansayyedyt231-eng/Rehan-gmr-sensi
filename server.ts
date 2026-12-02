import fs from 'node:fs';
import path from 'node:path';
import dotenv from 'dotenv';
import express from 'express';
import type { NextFunction, Request, Response } from 'express';
import { createAppRouter, type AuthedRequest, type AuthenticatedUserRow } from './server/appRoutes.ts';
import { db } from './server/db.ts';
import {
  EmailNotConfiguredError,
  getEmailProviderStatus,
  sendOtpEmail,
} from './server/email.ts';
import {
  ADMIN_BOOTSTRAP_EMAIL,
  OTP_MAX_ATTEMPTS,
  OTP_RESEND_COOLDOWN_MS,
  OTP_TTL_MS,
  SESSION_COOKIE_NAME,
  SESSION_TTL_MS,
  checkRateLimit,
  generateOtpCode,
  generateSessionToken,
  generateUserId,
  getClientIp,
  hashOtp,
  hashPassword,
  hashSessionToken,
  isValidEmail,
  normalizeEmail,
  parseCookies,
  validateDisplayName,
  validatePassword,
  verifyOtpHash,
  verifyPassword,
} from './server/security.ts';

dotenv.config();

const PORT = Number(process.env.PORT) || 3000;
const DUMMY_PASSWORD_HASH =
  '00000000000000000000000000000000:' +
  '0'.repeat(128);

function setSessionCookie(res: Response, rawToken: string): void {
  res.cookie(SESSION_COOKIE_NAME, rawToken, {
    httpOnly: true,
    secure: true,
    sameSite: 'none',
    partitioned: true,
    path: '/',
    maxAge: SESSION_TTL_MS,
  });
}

function clearSessionCookie(res: Response): void {
  res.clearCookie(SESSION_COOKIE_NAME, {
    httpOnly: true,
    secure: true,
    sameSite: 'none',
    partitioned: true,
    path: '/',
  });
}

function toPublicUser(row: AuthenticatedUserRow) {
  return {
    uid: row.uid,
    email: row.email,
    displayName: row.displayName,
    photoURL: null,
    emailVerified: row.emailVerified,
    role: row.role,
    authProvider: 'email' as const,
    createdAt: row.createdAt,
  };
}

function resolveUserFromSession(req: Request): AuthenticatedUserRow | undefined {
  const cookies = parseCookies(req.headers.cookie);
  const rawToken = cookies[SESSION_COOKIE_NAME];
  if (!rawToken || rawToken.length < 32 || rawToken.length > 256) {
    return undefined;
  }
  const tokenHash = hashSessionToken(rawToken);
  const now = Date.now();

  const row = db
    .prepare(`
      SELECT
        u.id AS uid,
        u.email AS email,
        u.display_name AS displayName,
        u.role AS role,
        u.email_verified AS emailVerified,
        u.created_at AS createdAt,
        s.expires_at AS expiresAt
      FROM sessions s
      INNER JOIN users u ON u.id = s.user_id
      WHERE s.token_hash = ?
    `)
    .get(tokenHash) as
    | {
        uid: string;
        email: string;
        displayName: string;
        role: string;
        emailVerified: number;
        createdAt: string;
        expiresAt: number;
      }
    | undefined;

  if (!row) {
    return undefined;
  }

  if (row.expiresAt <= now) {
    db.prepare('DELETE FROM sessions WHERE token_hash = ?').run(tokenHash);
    return undefined;
  }

  return {
    uid: row.uid,
    email: row.email,
    displayName: row.displayName,
    role: row.role === 'admin' ? 'admin' : 'user',
    emailVerified: row.emailVerified === 1,
    createdAt: row.createdAt,
  };
}

function csrfGuard(req: Request, res: Response, next: NextFunction): void {
  if (req.method === 'GET' || req.method === 'HEAD' || req.method === 'OPTIONS') {
    next();
    return;
  }
  const requestedWith = req.headers['x-requested-with'];
  if (requestedWith === 'XMLHttpRequest') {
    next();
    return;
  }
  const origin = req.headers.origin;
  const host = (req.headers['x-forwarded-host'] || req.headers.host || '') as string;
  if (origin && host) {
    try {
      const originHost = new URL(origin).host;
      if (originHost === host.split(',')[0].trim()) {
        next();
        return;
      }
    } catch {
      // Invalid origin
    }
  }
  res.status(403).json({ error: 'Invalid request origin.' });
}

async function startServer() {
  const app = express();
  app.set('trust proxy', 1);
  app.disable('x-powered-by');
  app.use(express.json({ limit: '512kb' }));

  app.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    next();
  });

  app.use('/api', csrfGuard);

  app.use((req: AuthedRequest, _res, next) => {
    req.authUser = resolveUserFromSession(req);
    next();
  });

  // Email delivery configuration status (does not leak secrets)
  app.get('/api/auth/email-status', (_req, res) => {
    res.json(getEmailProviderStatus());
  });

  // Current authenticated session user
  app.get('/api/auth/me', (req: AuthedRequest, res: Response) => {
    if (!req.authUser) {
      res.json({ authenticated: false, user: null });
      return;
    }
    res.json({
      authenticated: true,
      user: toPublicUser(req.authUser),
    });
  });

  // Step 1 of Registration: Validate inputs, store hashed password + OTP, send Email OTP
  app.post('/api/auth/register/request-otp', async (req: Request, res: Response) => {
    try {
      const body = req.body as Record<string, unknown>;
      const email = normalizeEmail(body.email);
      if (!isValidEmail(email)) {
        res.status(400).json({ error: 'Enter a valid email address.' });
        return;
      }
      const displayName = validateDisplayName(body.displayName);
      const password = validatePassword(body.password);

      const ip = getClientIp(req);
      const ipLimit = checkRateLimit(`reg_ip:${ip}`, 10, 15 * 60 * 1000);
      if (!ipLimit.allowed) {
        res.status(429).json({
          error: `Too many requests. Wait ${ipLimit.retryAfterSec}s before trying again.`,
        });
        return;
      }

      const existingUser = db
        .prepare('SELECT id FROM users WHERE email = ?')
        .get(email);
      if (existingUser) {
        res.status(409).json({
          error: 'An account with this email already exists. Please Sign In instead.',
        });
        return;
      }

      const now = Date.now();
      const existingPending = db
        .prepare('SELECT resend_available_at FROM pending_registrations WHERE email = ?')
        .get(email) as { resend_available_at: number } | undefined;
      if (existingPending && existingPending.resend_available_at > now) {
        const waitSec = Math.ceil((existingPending.resend_available_at - now) / 1000);
        res.status(429).json({
          error: `Please wait ${waitSec}s before requesting another verification OTP.`,
          retryAfterSec: waitSec,
        });
        return;
      }

      const passwordHash = await hashPassword(password);
      const otp = generateOtpCode();
      const otpHash = hashOtp(otp);

      // Send email first before persisting pending state if provider fails
      await sendOtpEmail({
        to: email,
        otp,
        purpose: 'register',
        displayName,
      });

      db.prepare(`
        INSERT INTO pending_registrations (
          email, display_name, password_hash, otp_hash, attempts, expires_at, resend_available_at, created_at
        ) VALUES (?, ?, ?, ?, 0, ?, ?, ?)
        ON CONFLICT(email) DO UPDATE SET
          display_name = excluded.display_name,
          password_hash = excluded.password_hash,
          otp_hash = excluded.otp_hash,
          attempts = 0,
          expires_at = excluded.expires_at,
          resend_available_at = excluded.resend_available_at,
          created_at = excluded.created_at
      `).run(
        email,
        displayName,
        passwordHash,
        otpHash,
        now + OTP_TTL_MS,
        now + OTP_RESEND_COOLDOWN_MS,
        now
      );

      res.json({
        ok: true,
        email,
        cooldownSeconds: Math.floor(OTP_RESEND_COOLDOWN_MS / 1000),
      });
    } catch (err) {
      if (err instanceof EmailNotConfiguredError) {
        res.status(503).json({ code: err.code, error: err.message });
        return;
      }
      res.status(400).json({
        error: err instanceof Error ? err.message : 'Unable to send registration OTP.',
      });
    }
  });

  // Step 2 of Registration: Verify Email OTP, create verified user & persistent session
  app.post('/api/auth/register/verify-otp', (req: Request, res: Response) => {
    const body = req.body as Record<string, unknown>;
    const email = normalizeEmail(body.email);
    const otp = typeof body.otp === 'string' ? body.otp.trim() : '';

    if (!isValidEmail(email) || !/^\d{6}$/.test(otp)) {
      res.status(400).json({ error: 'Enter a valid email and 6-digit verification OTP.' });
      return;
    }

    const now = Date.now();
    const pending = db
      .prepare('SELECT * FROM pending_registrations WHERE email = ?')
      .get(email) as
      | {
          email: string;
          display_name: string;
          password_hash: string;
          otp_hash: string;
          attempts: number;
          expires_at: number;
        }
      | undefined;

    if (!pending) {
      res.status(400).json({
        error: 'No active verification request found. Please request a new OTP.',
      });
      return;
    }

    if (pending.expires_at <= now) {
      db.prepare('DELETE FROM pending_registrations WHERE email = ?').run(email);
      res.status(400).json({ error: 'OTP expired. Please request a new verification OTP.' });
      return;
    }

    if (pending.attempts >= OTP_MAX_ATTEMPTS) {
      db.prepare('DELETE FROM pending_registrations WHERE email = ?').run(email);
      res.status(429).json({
        error: 'Too many invalid OTP attempts. Please request a new verification OTP.',
      });
      return;
    }

    if (!verifyOtpHash(otp, pending.otp_hash)) {
      const nextAttempts = pending.attempts + 1;
      if (nextAttempts >= OTP_MAX_ATTEMPTS) {
        db.prepare('DELETE FROM pending_registrations WHERE email = ?').run(email);
        res.status(429).json({
          error: 'Too many invalid OTP attempts. Request a new verification OTP.',
        });
        return;
      }
      db.prepare('UPDATE pending_registrations SET attempts = ? WHERE email = ?').run(
        nextAttempts,
        email
      );
      res.status(400).json({
        error: `Invalid OTP code. ${OTP_MAX_ATTEMPTS - nextAttempts} attempt(s) remaining.`,
      });
      return;
    }

    const uid = generateUserId();
    const role = email === ADMIN_BOOTSTRAP_EMAIL ? 'admin' : 'user';
    const nowIso = new Date().toISOString();
    const rawSessionToken = generateSessionToken();
    const sessionTokenHash = hashSessionToken(rawSessionToken);

    db.exec('BEGIN IMMEDIATE;');
    try {
      const duplicate = db.prepare('SELECT id FROM users WHERE email = ?').get(email);
      if (duplicate) {
        db.exec('ROLLBACK;');
        res.status(409).json({ error: 'This email is already registered. Please Sign In.' });
        return;
      }

      db.prepare(`
        INSERT INTO users (
          id, email, display_name, password_hash, email_verified, role, created_at, updated_at, last_login_at
        ) VALUES (?, ?, ?, ?, 1, ?, ?, ?, ?)
      `).run(
        uid,
        email,
        pending.display_name,
        pending.password_hash,
        role,
        nowIso,
        nowIso,
        nowIso
      );

      db.prepare('DELETE FROM pending_registrations WHERE email = ?').run(email);

      db.prepare(`
        INSERT INTO sessions (token_hash, user_id, expires_at, created_at)
        VALUES (?, ?, ?, ?)
      `).run(sessionTokenHash, uid, now + SESSION_TTL_MS, now);

      db.exec('COMMIT;');
    } catch (err) {
      db.exec('ROLLBACK;');
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Unable to finalize account creation.',
      });
      return;
    }

    setSessionCookie(res, rawSessionToken);
    res.status(201).json({
      user: toPublicUser({
        uid,
        email,
        displayName: pending.display_name,
        role,
        emailVerified: true,
        createdAt: nowIso,
      }),
    });
  });

  // Returning User Login
  app.post('/api/auth/login', async (req: Request, res: Response) => {
    try {
      const body = req.body as Record<string, unknown>;
      const email = normalizeEmail(body.email);
      const password = typeof body.password === 'string' ? body.password : '';

      if (!isValidEmail(email) || password.length === 0 || password.length > 128) {
        res.status(400).json({ error: 'Enter a valid email address and password.' });
        return;
      }

      const ip = getClientIp(req);
      const loginLimit = checkRateLimit(`login:${ip}:${email}`, 12, 15 * 60 * 1000);
      if (!loginLimit.allowed) {
        res.status(429).json({
          error: `Too many login attempts. Try again in ${loginLimit.retryAfterSec}s.`,
        });
        return;
      }

      const row = db
        .prepare('SELECT * FROM users WHERE email = ?')
        .get(email) as
        | {
            id: string;
            email: string;
            display_name: string;
            password_hash: string;
            email_verified: number;
            role: string;
            created_at: string;
          }
        | undefined;

      if (!row) {
        await verifyPassword(password, DUMMY_PASSWORD_HASH);
        res.status(401).json({ error: 'Invalid email address or password.' });
        return;
      }

      const matches = await verifyPassword(password, row.password_hash);
      if (!matches) {
        res.status(401).json({ error: 'Invalid email address or password.' });
        return;
      }

      if (row.email_verified !== 1) {
        res.status(403).json({
          error: 'Please complete email OTP verification before signing in.',
        });
        return;
      }

      const now = Date.now();
      const nowIso = new Date().toISOString();
      const rawSessionToken = generateSessionToken();
      const sessionTokenHash = hashSessionToken(rawSessionToken);

      db.prepare(`
        INSERT INTO sessions (token_hash, user_id, expires_at, created_at)
        VALUES (?, ?, ?, ?)
      `).run(sessionTokenHash, row.id, now + SESSION_TTL_MS, now);

      db.prepare('UPDATE users SET last_login_at = ? WHERE id = ?').run(nowIso, row.id);

      setSessionCookie(res, rawSessionToken);
      res.json({
        user: toPublicUser({
          uid: row.id,
          email: row.email,
          displayName: row.display_name,
          role: row.role === 'admin' ? 'admin' : 'user',
          emailVerified: true,
          createdAt: row.created_at,
        }),
      });
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Unable to sign in right now.',
      });
    }
  });

  // Sign Out (revoke current session + clear cookie)
  app.post('/api/auth/logout', (req: Request, res: Response) => {
    const cookies = parseCookies(req.headers.cookie);
    const rawToken = cookies[SESSION_COOKIE_NAME];
    if (rawToken) {
      db.prepare('DELETE FROM sessions WHERE token_hash = ?').run(hashSessionToken(rawToken));
    }
    clearSessionCookie(res);
    res.json({ ok: true });
  });

  // Forgot Password Step 1: Request Password Reset OTP via Email
  app.post(
    '/api/auth/forgot-password/request-otp',
    async (req: Request, res: Response) => {
      try {
        const body = req.body as Record<string, unknown>;
        const email = normalizeEmail(body.email);
        if (!isValidEmail(email)) {
          res.status(400).json({ error: 'Enter a valid registered email address.' });
          return;
        }

        const status = getEmailProviderStatus();
        if (!status.configured) {
          throw new EmailNotConfiguredError();
        }

        const ip = getClientIp(req);
        const limitCheck = checkRateLimit(`reset_ip:${ip}`, 8, 15 * 60 * 1000);
        if (!limitCheck.allowed) {
          res.status(429).json({
            error: `Too many reset requests. Wait ${limitCheck.retryAfterSec}s.`,
          });
          return;
        }

        const now = Date.now();
        const existingOtp = db
          .prepare('SELECT resend_available_at FROM password_reset_otps WHERE email = ?')
          .get(email) as { resend_available_at: number } | undefined;
        if (existingOtp && existingOtp.resend_available_at > now) {
          const waitSec = Math.ceil((existingOtp.resend_available_at - now) / 1000);
          res.status(429).json({
            error: `Please wait ${waitSec}s before requesting another reset OTP.`,
            retryAfterSec: waitSec,
          });
          return;
        }

        const userRow = db
          .prepare('SELECT id, display_name FROM users WHERE email = ? AND email_verified = 1')
          .get(email) as { id: string; display_name: string } | undefined;

        if (userRow) {
          const otp = generateOtpCode();
          const otpHash = hashOtp(otp);
          await sendOtpEmail({
            to: email,
            otp,
            purpose: 'reset_password',
            displayName: userRow.display_name,
          });

          db.prepare(`
            INSERT INTO password_reset_otps (
              email, otp_hash, attempts, expires_at, resend_available_at, created_at
            ) VALUES (?, ?, 0, ?, ?, ?)
            ON CONFLICT(email) DO UPDATE SET
              otp_hash = excluded.otp_hash,
              attempts = 0,
              expires_at = excluded.expires_at,
              resend_available_at = excluded.resend_available_at,
              created_at = excluded.created_at
          `).run(
            email,
            otpHash,
            now + OTP_TTL_MS,
            now + OTP_RESEND_COOLDOWN_MS,
            now
          );
        }

        // Generic response prevents email enumeration while real accounts receive the OTP
        res.json({
          ok: true,
          message:
            'If an account exists for this email, a 6-digit password reset OTP has been sent.',
          cooldownSeconds: Math.floor(OTP_RESEND_COOLDOWN_MS / 1000),
        });
      } catch (err) {
        if (err instanceof EmailNotConfiguredError) {
          res.status(503).json({ code: err.code, error: err.message });
          return;
        }
        res.status(400).json({
          error: err instanceof Error ? err.message : 'Unable to send reset OTP.',
        });
      }
    }
  );

  // Forgot Password Step 2: Verify Reset OTP & Set New Password
  app.post('/api/auth/forgot-password/reset', async (req: Request, res: Response) => {
    try {
      const body = req.body as Record<string, unknown>;
      const email = normalizeEmail(body.email);
      const otp = typeof body.otp === 'string' ? body.otp.trim() : '';

      if (!isValidEmail(email) || !/^\d{6}$/.test(otp)) {
        res.status(400).json({ error: 'Enter a valid email and 6-digit reset OTP.' });
        return;
      }

      const newPassword = validatePassword(body.newPassword);
      const now = Date.now();

      const resetRow = db
        .prepare('SELECT * FROM password_reset_otps WHERE email = ?')
        .get(email) as
        | {
            email: string;
            otp_hash: string;
            attempts: number;
            expires_at: number;
          }
        | undefined;

      if (!resetRow) {
        res.status(400).json({
          error: 'No active reset request found for this email. Request a new OTP.',
        });
        return;
      }

      if (resetRow.expires_at <= now) {
        db.prepare('DELETE FROM password_reset_otps WHERE email = ?').run(email);
        res.status(400).json({ error: 'Reset OTP expired. Request a new OTP.' });
        return;
      }

      if (resetRow.attempts >= OTP_MAX_ATTEMPTS) {
        db.prepare('DELETE FROM password_reset_otps WHERE email = ?').run(email);
        res.status(429).json({
          error: 'Too many invalid reset OTP attempts. Request a new OTP.',
        });
        return;
      }

      if (!verifyOtpHash(otp, resetRow.otp_hash)) {
        const nextAttempts = resetRow.attempts + 1;
        if (nextAttempts >= OTP_MAX_ATTEMPTS) {
          db.prepare('DELETE FROM password_reset_otps WHERE email = ?').run(email);
          res.status(429).json({
            error: 'Too many invalid reset OTP attempts. Request a new OTP.',
          });
          return;
        }
        db.prepare('UPDATE password_reset_otps SET attempts = ? WHERE email = ?').run(
          nextAttempts,
          email
        );
        res.status(400).json({
          error: `Invalid reset OTP. ${OTP_MAX_ATTEMPTS - nextAttempts} attempt(s) remaining.`,
        });
        return;
      }

      const nextHash = await hashPassword(newPassword);
      const nowIso = new Date().toISOString();

      db.exec('BEGIN IMMEDIATE;');
      try {
        const userRow = db
          .prepare('SELECT id FROM users WHERE email = ?')
          .get(email) as { id: string } | undefined;
        if (!userRow) {
          db.exec('ROLLBACK;');
          res.status(400).json({ error: 'Account not found.' });
          return;
        }

        db.prepare('UPDATE users SET password_hash = ?, updated_at = ? WHERE id = ?').run(
          nextHash,
          nowIso,
          userRow.id
        );
        db.prepare('DELETE FROM password_reset_otps WHERE email = ?').run(email);
        // Revoke existing sessions on password reset
        db.prepare('DELETE FROM sessions WHERE user_id = ?').run(userRow.id);
        db.exec('COMMIT;');
      } catch (err) {
        db.exec('ROLLBACK;');
        throw err;
      }

      clearSessionCookie(res);
      res.json({
        ok: true,
        message: 'Password updated successfully. Sign in with your new password.',
      });
    } catch (err) {
      res.status(400).json({
        error: err instanceof Error ? err.message : 'Unable to reset password.',
      });
    }
  });

  app.use('/api/app', createAppRouter());

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`REHAN GMR AUTO SENSI server running on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
