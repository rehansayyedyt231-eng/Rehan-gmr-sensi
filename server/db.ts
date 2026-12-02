import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';

const DATA_DIR = path.resolve(process.cwd(), 'data');
fs.mkdirSync(DATA_DIR, { recursive: true });

const DB_PATH = path.join(DATA_DIR, 'rehan_gmr.db');
export const db = new DatabaseSync(DB_PATH);

db.exec('PRAGMA journal_mode = WAL;');
db.exec('PRAGMA foreign_keys = ON;');

db.exec(`
  CREATE TABLE IF NOT EXISTS users (
    id TEXT PRIMARY KEY,
    email TEXT NOT NULL UNIQUE,
    display_name TEXT NOT NULL,
    password_hash TEXT NOT NULL,
    email_verified INTEGER NOT NULL DEFAULT 1,
    role TEXT NOT NULL DEFAULT 'user',
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    last_login_at TEXT
  );

  CREATE TABLE IF NOT EXISTS pending_registrations (
    email TEXT PRIMARY KEY,
    display_name TEXT NOT NULL,
    password_hash TEXT NOT NULL,
    otp_hash TEXT NOT NULL,
    attempts INTEGER NOT NULL DEFAULT 0,
    expires_at INTEGER NOT NULL,
    resend_available_at INTEGER NOT NULL,
    created_at INTEGER NOT NULL
  );

  CREATE TABLE IF NOT EXISTS password_reset_otps (
    email TEXT PRIMARY KEY,
    otp_hash TEXT NOT NULL,
    attempts INTEGER NOT NULL DEFAULT 0,
    expires_at INTEGER NOT NULL,
    resend_available_at INTEGER NOT NULL,
    created_at INTEGER NOT NULL
  );

  CREATE TABLE IF NOT EXISTS sessions (
    token_hash TEXT PRIMARY KEY,
    user_id TEXT NOT NULL,
    expires_at INTEGER NOT NULL,
    created_at INTEGER NOT NULL,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
  );

  CREATE INDEX IF NOT EXISTS idx_sessions_user_id ON sessions(user_id);

  CREATE TABLE IF NOT EXISTS ram_presets (
    ram TEXT PRIMARY KEY,
    enabled INTEGER NOT NULL,
    dpi INTEGER NOT NULL,
    fire_button INTEGER NOT NULL,
    general INTEGER NOT NULL,
    red_dot INTEGER NOT NULL,
    scope_2x INTEGER NOT NULL,
    scope_4x INTEGER NOT NULL,
    sniper_scope INTEGER NOT NULL,
    free_look INTEGER NOT NULL,
    label TEXT NOT NULL,
    updated_by TEXT,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS device_presets (
    id TEXT PRIMARY KEY,
    device_name TEXT NOT NULL,
    normalized_name TEXT NOT NULL,
    ram TEXT NOT NULL,
    general INTEGER NOT NULL,
    red_dot INTEGER NOT NULL,
    scope_2x INTEGER NOT NULL,
    scope_4x INTEGER NOT NULL,
    sniper_scope INTEGER NOT NULL,
    free_look INTEGER NOT NULL,
    dpi INTEGER NOT NULL,
    fire_button INTEGER NOT NULL,
    notes TEXT,
    updated_by TEXT,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS custom_phones (
    id TEXT PRIMARY KEY,
    brand TEXT NOT NULL,
    model TEXT NOT NULL,
    normalized_model TEXT NOT NULL,
    ram_options_json TEXT NOT NULL,
    updated_by TEXT,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS missing_device_requests (
    id TEXT PRIMARY KEY,
    brand TEXT NOT NULL,
    model TEXT NOT NULL,
    ram TEXT NOT NULL,
    submitted_by TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'pending',
    created_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS sensitivity_feedback (
    id TEXT PRIMARY KEY,
    device_model TEXT NOT NULL,
    ram TEXT NOT NULL,
    rating TEXT NOT NULL,
    comment TEXT,
    submitted_by TEXT NOT NULL,
    created_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS premium_payments (
    id TEXT PRIMARY KEY,
    uid TEXT NOT NULL,
    user_email TEXT NOT NULL,
    user_name TEXT NOT NULL,
    utr TEXT NOT NULL UNIQUE,
    amount INTEGER NOT NULL,
    upi_id TEXT NOT NULL,
    status TEXT NOT NULL,
    reviewed_by TEXT,
    review_note TEXT,
    reviewed_at TEXT,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  );

  CREATE INDEX IF NOT EXISTS idx_premium_payments_uid ON premium_payments(uid);

  CREATE TABLE IF NOT EXISTS premium_users (
    uid TEXT PRIMARY KEY,
    user_email TEXT NOT NULL,
    status TEXT NOT NULL,
    approved_payment_id TEXT NOT NULL,
    utr TEXT NOT NULL UNIQUE,
    approved_by TEXT NOT NULL,
    approved_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  );
`);

export const SEED_RAM_PRESETS = [
  {
    ram: '8GB',
    enabled: 1,
    dpi: 520,
    fireButton: 33,
    general: 183,
    redDot: 0,
    scope2x: 187,
    scope4x: 185,
    sniperScope: 195,
    freeLook: 192,
    label: 'BRAZILIAN SENSITIVITY · 8GB RAM',
  },
  {
    ram: '12GB',
    enabled: 1,
    dpi: 480,
    fireButton: 38,
    general: 166,
    redDot: 0,
    scope2x: 187,
    scope4x: 185,
    sniperScope: 195,
    freeLook: 192,
    label: 'BRAZILIAN SENSITIVITY · 12GB RAM',
  },
  {
    ram: '4GB',
    enabled: 1,
    dpi: 440,
    fireButton: 43,
    general: 195,
    redDot: 0,
    scope2x: 187,
    scope4x: 185,
    sniperScope: 195,
    freeLook: 192,
    label: 'BRAZILIAN SENSITIVITY · 4GB RAM',
  },
  {
    ram: '2GB',
    enabled: 1,
    dpi: 400,
    fireButton: 48,
    general: 200,
    redDot: 0,
    scope2x: 187,
    scope4x: 185,
    sniperScope: 195,
    freeLook: 192,
    label: 'BRAZILIAN SENSITIVITY · 2GB RAM',
  },
];

export const SEED_DEVICE_PRESETS = [
  {
    id: 'realme-c75-8gb',
    deviceName: 'Realme C75',
    normalizedName: 'realme c75',
    ram: '8GB',
    general: 183,
    redDot: 0,
    scope2x: 187,
    scope4x: 185,
    sniperScope: 195,
    freeLook: 192,
    dpi: 520,
    fireButton: 33,
    notes: 'Brazilian Sensitivity 8GB RAM preset.',
  },
  {
    id: 'realme-c67-6gb',
    deviceName: 'Realme C67',
    normalizedName: 'realme c67',
    ram: '6GB',
    general: 188,
    redDot: 0,
    scope2x: 187,
    scope4x: 185,
    sniperScope: 195,
    freeLook: 192,
    dpi: 430,
    fireButton: 33,
    notes: 'Balanced mid-range drag sensitivity.',
  },
  {
    id: 'samsung-galaxy-s24-ultra-12gb',
    deviceName: 'Samsung Galaxy S24 Ultra',
    normalizedName: 'samsung galaxy s24 ultra',
    ram: '12GB',
    general: 166,
    redDot: 0,
    scope2x: 187,
    scope4x: 185,
    sniperScope: 195,
    freeLook: 192,
    dpi: 480,
    fireButton: 38,
    notes: 'Brazilian Sensitivity 12GB RAM preset.',
  },
  {
    id: 'redmi-a3-4gb',
    deviceName: 'Redmi A3',
    normalizedName: 'redmi a3',
    ram: '4GB',
    general: 195,
    redDot: 0,
    scope2x: 187,
    scope4x: 185,
    sniperScope: 195,
    freeLook: 192,
    dpi: 440,
    fireButton: 43,
    notes: 'Brazilian Sensitivity 4GB RAM preset.',
  },
];

function seedInitialDefaults() {
  const nowIso = new Date().toISOString();
  const ramCount = db.prepare('SELECT COUNT(*) AS cnt FROM ram_presets').get() as {
    cnt: number;
  };
  if (ramCount.cnt === 0) {
    const insertRam = db.prepare(`
      INSERT INTO ram_presets (
        ram, enabled, dpi, fire_button, general, red_dot, scope_2x, scope_4x,
        sniper_scope, free_look, label, updated_by, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'system', ?, ?)
    `);
    for (const p of SEED_RAM_PRESETS) {
      insertRam.run(
        p.ram,
        p.enabled,
        p.dpi,
        p.fireButton,
        p.general,
        p.redDot,
        p.scope2x,
        p.scope4x,
        p.sniperScope,
        p.freeLook,
        p.label,
        nowIso,
        nowIso
      );
    }
  }

  const deviceCount = db.prepare('SELECT COUNT(*) AS cnt FROM device_presets').get() as {
    cnt: number;
  };
  if (deviceCount.cnt === 0) {
    const insertDevice = db.prepare(`
      INSERT INTO device_presets (
        id, device_name, normalized_name, ram, general, red_dot, scope_2x, scope_4x,
        sniper_scope, free_look, dpi, fire_button, notes, updated_by, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'system', ?, ?)
    `);
    for (const d of SEED_DEVICE_PRESETS) {
      insertDevice.run(
        d.id,
        d.deviceName,
        d.normalizedName,
        d.ram,
        d.general,
        d.redDot,
        d.scope2x,
        d.scope4x,
        d.sniperScope,
        d.freeLook,
        d.dpi,
        d.fireButton,
        d.notes,
        nowIso,
        nowIso
      );
    }
  }
}

seedInitialDefaults();
