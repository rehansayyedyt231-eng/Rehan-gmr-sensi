import { Router } from 'express';
import type { NextFunction, Request, Response } from 'express';
import { SEED_DEVICE_PRESETS, SEED_RAM_PRESETS, db } from './db.ts';

export interface AuthenticatedUserRow {
  uid: string;
  email: string;
  displayName: string;
  role: 'user' | 'admin';
  emailVerified: boolean;
  createdAt: string;
}

export interface AuthedRequest extends Request {
  authUser?: AuthenticatedUserRow;
}

const VALID_RAMS = new Set(['2GB', '3GB', '4GB', '6GB', '8GB', '12GB', '16GB']);
const VALID_RATINGS = new Set(['great', 'too_fast', 'too_slow', 'headshot_boost']);
const UTR_REGEX = /^[A-Z0-9]{6,32}$/;
const ID_REGEX = /^[a-zA-Z0-9_-]{1,128}$/;

function clampInt(val: unknown, min: number, max: number, label: string): number {
  const num = typeof val === 'number' ? val : Number(val);
  if (!Number.isFinite(num) || num < min || num > max) {
    throw new Error(`${label} must be between ${min} and ${max}.`);
  }
  return Math.round(num);
}

function buildSlug(input: string): string {
  const slug = input
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 90);
  return slug || 'item';
}

export function requireAuth(req: AuthedRequest, res: Response, next: NextFunction): void {
  if (!req.authUser) {
    res.status(401).json({ error: 'Authentication required. Please sign in with your email.' });
    return;
  }
  next();
}

export function requireAdmin(req: AuthedRequest, res: Response, next: NextFunction): void {
  if (!req.authUser) {
    res.status(401).json({ error: 'Authentication required.' });
    return;
  }
  if (req.authUser.role !== 'admin' || !req.authUser.emailVerified) {
    res.status(403).json({ error: 'Admin access required.' });
    return;
  }
  next();
}

export function createAppRouter(): Router {
  const router = Router();

  router.get('/bootstrap', requireAuth, (req: AuthedRequest, res: Response) => {
    const user = req.authUser!;
    const isAdmin = user.role === 'admin' && user.emailVerified;

    const ramRows = db.prepare('SELECT * FROM ram_presets').all() as Array<Record<string, unknown>>;
    const ramPresets = ramRows.map((r) => ({
      id: String(r.ram),
      ram: String(r.ram),
      enabled: Boolean(r.enabled),
      dpi: Number(r.dpi),
      fireButton: Number(r.fire_button),
      general: Number(r.general),
      redDot: Number(r.red_dot),
      scope2x: Number(r.scope_2x),
      scope4x: Number(r.scope_4x),
      sniperScope: Number(r.sniper_scope),
      freeLook: Number(r.free_look),
      label: String(r.label),
      updatedBy: typeof r.updated_by === 'string' ? r.updated_by : undefined,
      createdAt: String(r.created_at),
      updatedAt: String(r.updated_at),
      source: 'local' as const,
    }));

    const deviceRows = db
      .prepare('SELECT * FROM device_presets ORDER BY device_name ASC')
      .all() as Array<Record<string, unknown>>;
    const devicePresets = deviceRows.map((d) => ({
      id: String(d.id),
      deviceName: String(d.device_name),
      normalizedName: String(d.normalized_name),
      ram: String(d.ram),
      general: Number(d.general),
      redDot: Number(d.red_dot),
      scope2x: Number(d.scope_2x),
      scope4x: Number(d.scope_4x),
      sniperScope: Number(d.sniper_scope),
      freeLook: Number(d.free_look),
      dpi: Number(d.dpi),
      fireButton: Number(d.fire_button),
      notes: typeof d.notes === 'string' && d.notes ? d.notes : undefined,
      updatedBy: typeof d.updated_by === 'string' ? d.updated_by : undefined,
      createdAt: String(d.created_at),
      updatedAt: String(d.updated_at),
      source: 'local' as const,
    }));

    const phoneRows = db
      .prepare('SELECT * FROM custom_phones ORDER BY created_at DESC')
      .all() as Array<Record<string, unknown>>;
    const customPhones = phoneRows.map((p) => {
      let ramOptions: string[] = ['8GB'];
      try {
        const parsed = JSON.parse(String(p.ram_options_json));
        if (Array.isArray(parsed) && parsed.length > 0) {
          ramOptions = parsed.filter((x) => typeof x === 'string' && VALID_RAMS.has(x));
        }
      } catch {
        ramOptions = ['8GB'];
      }
      return {
        id: String(p.id),
        brand: String(p.brand),
        model: String(p.model),
        normalizedModel: String(p.normalized_model),
        ramOptions: ramOptions.length > 0 ? ramOptions : ['8GB'],
        createdAt: String(p.created_at),
        updatedAt: String(p.updated_at),
        source: 'local' as const,
      };
    });

    const userPaymentRows = db
      .prepare('SELECT * FROM premium_payments WHERE uid = ? ORDER BY created_at DESC LIMIT 20')
      .all(user.uid) as Array<Record<string, unknown>>;

    const mapPayment = (p: Record<string, unknown>) => ({
      id: String(p.id),
      uid: String(p.uid),
      userEmail: String(p.user_email),
      userName: String(p.user_name),
      utr: String(p.utr),
      amount: Number(p.amount),
      upiId: String(p.upi_id),
      status: String(p.status) as 'pending' | 'approved' | 'rejected',
      reviewedBy: typeof p.reviewed_by === 'string' ? p.reviewed_by : undefined,
      reviewNote: typeof p.review_note === 'string' ? p.review_note : undefined,
      reviewedAt: typeof p.reviewed_at === 'string' ? p.reviewed_at : undefined,
      createdAt: String(p.created_at),
      updatedAt: String(p.updated_at),
      source: 'local' as const,
    });

    const userPayments = userPaymentRows.map(mapPayment);

    const entitlementRow = db
      .prepare('SELECT * FROM premium_users WHERE uid = ?')
      .get(user.uid) as Record<string, unknown> | undefined;
    const userEntitlement = entitlementRow
      ? {
          uid: String(entitlementRow.uid),
          userEmail: String(entitlementRow.user_email),
          status: 'active' as const,
          approvedPaymentId: String(entitlementRow.approved_payment_id),
          utr: String(entitlementRow.utr),
          approvedBy: String(entitlementRow.approved_by),
          approvedAt: String(entitlementRow.approved_at),
          updatedAt: String(entitlementRow.updated_at),
          source: 'local' as const,
        }
      : null;

    let missingRequests: Array<Record<string, unknown>> = [];
    let feedbackList: Array<Record<string, unknown>> = [];
    let adminPayments: ReturnType<typeof mapPayment>[] = [];

    if (isAdmin) {
      const mRows = db
        .prepare('SELECT * FROM missing_device_requests ORDER BY created_at DESC LIMIT 100')
        .all() as Array<Record<string, unknown>>;
      missingRequests = mRows.map((m) => ({
        id: String(m.id),
        brand: String(m.brand),
        model: String(m.model),
        ram: String(m.ram),
        status: String(m.status),
        createdAt: String(m.created_at),
        source: 'local' as const,
      }));

      const fRows = db
        .prepare('SELECT * FROM sensitivity_feedback ORDER BY created_at DESC LIMIT 100')
        .all() as Array<Record<string, unknown>>;
      feedbackList = fRows.map((f) => ({
        id: String(f.id),
        deviceModel: String(f.device_model),
        ram: String(f.ram),
        rating: String(f.rating),
        comment: typeof f.comment === 'string' && f.comment ? f.comment : undefined,
        createdAt: String(f.created_at),
        source: 'local' as const,
      }));

      const pRows = db
        .prepare('SELECT * FROM premium_payments ORDER BY created_at DESC LIMIT 100')
        .all() as Array<Record<string, unknown>>;
      adminPayments = pRows.map(mapPayment);
    }

    res.json({
      ramPresets,
      devicePresets,
      customPhones,
      userPayments,
      userEntitlement,
      missingRequests,
      feedbackList,
      adminPayments,
    });
  });

  router.post('/ram-presets', requireAdmin, (req: AuthedRequest, res: Response) => {
    try {
      const body = req.body as Record<string, unknown>;
      const ram = String(body.ram || '');
      if (!VALID_RAMS.has(ram)) {
        res.status(400).json({ error: 'Invalid RAM tier.' });
        return;
      }
      const enabled = body.enabled ? 1 : 0;
      const dpi = clampInt(body.dpi, 200, 1440, 'DPI');
      const fireButton = clampInt(body.fireButton, 10, 100, 'Fire Button');
      const general = clampInt(body.general, 0, 200, 'General');
      const redDot = clampInt(body.redDot, 0, 200, 'Red Dot');
      const scope2x = clampInt(body.scope2x, 0, 200, '2X Scope');
      const scope4x = clampInt(body.scope4x, 0, 200, '4X Scope');
      const sniperScope = clampInt(body.sniperScope, 0, 200, 'Sniper Scope');
      const freeLook = clampInt(body.freeLook, 0, 200, 'Free Look');
      const label =
        (typeof body.label === 'string' ? body.label.trim() : '').slice(0, 80) ||
        `BRAZILIAN SENSITIVITY · ${ram} RAM`;
      const nowIso = new Date().toISOString();

      db.prepare(`
        INSERT INTO ram_presets (
          ram, enabled, dpi, fire_button, general, red_dot, scope_2x, scope_4x,
          sniper_scope, free_look, label, updated_by, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        ON CONFLICT(ram) DO UPDATE SET
          enabled = excluded.enabled,
          dpi = excluded.dpi,
          fire_button = excluded.fire_button,
          general = excluded.general,
          red_dot = excluded.red_dot,
          scope_2x = excluded.scope_2x,
          scope_4x = excluded.scope_4x,
          sniper_scope = excluded.sniper_scope,
          free_look = excluded.free_look,
          label = excluded.label,
          updated_by = excluded.updated_by,
          updated_at = excluded.updated_at
      `).run(
        ram,
        enabled,
        dpi,
        fireButton,
        general,
        redDot,
        scope2x,
        scope4x,
        sniperScope,
        freeLook,
        label,
        req.authUser!.uid,
        nowIso,
        nowIso
      );

      res.json({ ok: true });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Invalid preset.' });
    }
  });

  router.post('/ram-presets/reset', requireAdmin, (req: AuthedRequest, res: Response) => {
    const nowIso = new Date().toISOString();
    db.exec('BEGIN IMMEDIATE;');
    try {
      db.prepare('DELETE FROM ram_presets').run();
      const stmt = db.prepare(`
        INSERT INTO ram_presets (
          ram, enabled, dpi, fire_button, general, red_dot, scope_2x, scope_4x,
          sniper_scope, free_look, label, updated_by, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `);
      for (const p of SEED_RAM_PRESETS) {
        stmt.run(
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
          req.authUser!.uid,
          nowIso,
          nowIso
        );
      }
      db.exec('COMMIT;');
      res.json({ ok: true });
    } catch (err) {
      db.exec('ROLLBACK;');
      res.status(500).json({ error: err instanceof Error ? err.message : 'Reset failed.' });
    }
  });

  router.post('/device-presets', requireAdmin, (req: AuthedRequest, res: Response) => {
    try {
      const body = req.body as Record<string, unknown>;
      const deviceName = String(body.deviceName || '')
        .trim()
        .replace(/\s+/g, ' ');
      if (deviceName.length < 2 || deviceName.length > 80) {
        res.status(400).json({ error: 'Device name must be between 2 and 80 characters.' });
        return;
      }
      const ram = String(body.ram || '');
      if (!VALID_RAMS.has(ram)) {
        res.status(400).json({ error: 'Invalid RAM tier.' });
        return;
      }
      const editingId =
        typeof body.editingId === 'string' && ID_REGEX.test(body.editingId)
          ? body.editingId
          : `${buildSlug(deviceName)}-${ram.toLowerCase()}`;
      const general = clampInt(body.general, 0, 200, 'General');
      const redDot = clampInt(body.redDot, 0, 200, 'Red Dot');
      const scope2x = clampInt(body.scope2x, 0, 200, '2X Scope');
      const scope4x = clampInt(body.scope4x, 0, 200, '4X Scope');
      const sniperScope = clampInt(body.sniperScope, 0, 200, 'Sniper Scope');
      const freeLook = clampInt(body.freeLook, 0, 200, 'Free Look');
      const dpi = clampInt(body.dpi, 200, 1440, 'DPI');
      const fireButton = clampInt(body.fireButton, 10, 100, 'Fire Button');
      const notes =
        typeof body.notes === 'string' ? body.notes.trim().slice(0, 240) : '';
      const nowIso = new Date().toISOString();

      db.prepare(`
        INSERT INTO device_presets (
          id, device_name, normalized_name, ram, general, red_dot, scope_2x, scope_4x,
          sniper_scope, free_look, dpi, fire_button, notes, updated_by, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        ON CONFLICT(id) DO UPDATE SET
          device_name = excluded.device_name,
          normalized_name = excluded.normalized_name,
          ram = excluded.ram,
          general = excluded.general,
          red_dot = excluded.red_dot,
          scope_2x = excluded.scope_2x,
          scope_4x = excluded.scope_4x,
          sniper_scope = excluded.sniper_scope,
          free_look = excluded.free_look,
          dpi = excluded.dpi,
          fire_button = excluded.fire_button,
          notes = excluded.notes,
          updated_by = excluded.updated_by,
          updated_at = excluded.updated_at
      `).run(
        editingId,
        deviceName,
        deviceName.toLowerCase(),
        ram,
        general,
        redDot,
        scope2x,
        scope4x,
        sniperScope,
        freeLook,
        dpi,
        fireButton,
        notes,
        req.authUser!.uid,
        nowIso,
        nowIso
      );
      res.json({ ok: true, id: editingId });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Invalid device preset.' });
    }
  });

  router.delete('/device-presets/:id', requireAdmin, (req: AuthedRequest, res: Response) => {
    const id = String(req.params.id || '');
    if (!ID_REGEX.test(id)) {
      res.status(400).json({ error: 'Invalid preset ID.' });
      return;
    }
    db.prepare('DELETE FROM device_presets WHERE id = ?').run(id);
    res.json({ ok: true });
  });

  router.post('/device-presets/reset', requireAdmin, (req: AuthedRequest, res: Response) => {
    const nowIso = new Date().toISOString();
    db.exec('BEGIN IMMEDIATE;');
    try {
      db.prepare('DELETE FROM device_presets').run();
      const stmt = db.prepare(`
        INSERT INTO device_presets (
          id, device_name, normalized_name, ram, general, red_dot, scope_2x, scope_4x,
          sniper_scope, free_look, dpi, fire_button, notes, updated_by, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `);
      for (const d of SEED_DEVICE_PRESETS) {
        stmt.run(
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
          req.authUser!.uid,
          nowIso,
          nowIso
        );
      }
      db.exec('COMMIT;');
      res.json({ ok: true });
    } catch (err) {
      db.exec('ROLLBACK;');
      res.status(500).json({ error: err instanceof Error ? err.message : 'Reset failed.' });
    }
  });

  router.post('/catalog', requireAdmin, (req: AuthedRequest, res: Response) => {
    const body = req.body as Record<string, unknown>;
    const brand = String(body.brand || '').trim().slice(0, 40);
    const model = String(body.model || '').trim().slice(0, 80);
    const ramOptions = Array.isArray(body.ramOptions)
      ? body.ramOptions.filter((r): r is string => typeof r === 'string' && VALID_RAMS.has(r))
      : [];
    if (brand.length < 2 || model.length < 2 || ramOptions.length === 0) {
      res.status(400).json({ error: 'Provide valid brand, model, and at least one RAM tier.' });
      return;
    }
    const id = buildSlug(model);
    const nowIso = new Date().toISOString();
    db.prepare(`
      INSERT INTO custom_phones (
        id, brand, model, normalized_model, ram_options_json, updated_by, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(id) DO UPDATE SET
        brand = excluded.brand,
        model = excluded.model,
        normalized_model = excluded.normalized_model,
        ram_options_json = excluded.ram_options_json,
        updated_by = excluded.updated_by,
        updated_at = excluded.updated_at
    `).run(
      id,
      brand,
      model,
      model.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim(),
      JSON.stringify(ramOptions),
      req.authUser!.uid,
      nowIso,
      nowIso
    );
    res.json({ ok: true, id });
  });

  router.delete('/catalog/:id', requireAdmin, (req: AuthedRequest, res: Response) => {
    const id = String(req.params.id || '');
    if (!ID_REGEX.test(id)) {
      res.status(400).json({ error: 'Invalid model ID.' });
      return;
    }
    db.prepare('DELETE FROM custom_phones WHERE id = ?').run(id);
    res.json({ ok: true });
  });

  router.post('/missing-requests', requireAuth, (req: AuthedRequest, res: Response) => {
    const body = req.body as Record<string, unknown>;
    const brand = String(body.brand || 'Other').trim().slice(0, 40);
    const model = String(body.model || '').trim().slice(0, 80);
    const ram = String(body.ram || '');
    if (brand.length < 2 || model.length < 2 || !VALID_RAMS.has(ram)) {
      res.status(400).json({ error: 'Provide a valid brand, model name, and RAM tier.' });
      return;
    }
    const id = `req-${buildSlug(model)}-${Date.now()}`.slice(0, 120);
    const nowIso = new Date().toISOString();
    db.prepare(`
      INSERT INTO missing_device_requests (id, brand, model, ram, submitted_by, status, created_at)
      VALUES (?, ?, ?, ?, ?, 'pending', ?)
    `).run(id, brand, model, ram, req.authUser!.uid, nowIso);

    res.status(201).json({
      entry: { id, brand, model, ram, status: 'pending', createdAt: nowIso, source: 'local' },
    });
  });

  router.post(
    '/missing-requests/:id/approve',
    requireAdmin,
    (req: AuthedRequest, res: Response) => {
      const id = String(req.params.id || '');
      if (!ID_REGEX.test(id)) {
        res.status(400).json({ error: 'Invalid request ID.' });
        return;
      }
      const row = db
        .prepare('SELECT * FROM missing_device_requests WHERE id = ?')
        .get(id) as Record<string, unknown> | undefined;
      if (!row) {
        res.status(404).json({ error: 'Missing device request not found.' });
        return;
      }
      const brand = String(row.brand);
      const model = String(row.model);
      const ram = String(row.ram);
      const modelId = buildSlug(model);
      const nowIso = new Date().toISOString();

      db.exec('BEGIN IMMEDIATE;');
      try {
        db.prepare(`
          INSERT INTO custom_phones (
            id, brand, model, normalized_model, ram_options_json, updated_by, created_at, updated_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
          ON CONFLICT(id) DO UPDATE SET
            brand = excluded.brand,
            model = excluded.model,
            normalized_model = excluded.normalized_model,
            ram_options_json = excluded.ram_options_json,
            updated_by = excluded.updated_by,
            updated_at = excluded.updated_at
        `).run(
          modelId,
          brand,
          model,
          model.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim(),
          JSON.stringify([ram]),
          req.authUser!.uid,
          nowIso,
          nowIso
        );
        db.prepare('DELETE FROM missing_device_requests WHERE id = ?').run(id);
        db.exec('COMMIT;');
        res.json({ ok: true });
      } catch (err) {
        db.exec('ROLLBACK;');
        res.status(500).json({ error: err instanceof Error ? err.message : 'Approval failed.' });
      }
    }
  );

  router.delete(
    '/missing-requests/:id',
    requireAdmin,
    (req: AuthedRequest, res: Response) => {
      const id = String(req.params.id || '');
      if (!ID_REGEX.test(id)) {
        res.status(400).json({ error: 'Invalid request ID.' });
        return;
      }
      db.prepare('DELETE FROM missing_device_requests WHERE id = ?').run(id);
      res.json({ ok: true });
    }
  );

  router.post('/feedback', requireAuth, (req: AuthedRequest, res: Response) => {
    const body = req.body as Record<string, unknown>;
    const deviceModel = (String(body.deviceModel || '').trim() || 'Manual RAM Selection').slice(
      0,
      80
    );
    const ram = String(body.ram || '');
    const rating = String(body.rating || '');
    const comment = typeof body.comment === 'string' ? body.comment.trim().slice(0, 240) : '';
    if (!VALID_RAMS.has(ram) || !VALID_RATINGS.has(rating)) {
      res.status(400).json({ error: 'Invalid sensitivity feedback payload.' });
      return;
    }
    const id = `fb-${ram.toLowerCase()}-${Date.now()}`.slice(0, 120);
    const nowIso = new Date().toISOString();
    db.prepare(`
      INSERT INTO sensitivity_feedback (id, device_model, ram, rating, comment, submitted_by, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `).run(id, deviceModel, ram, rating, comment, req.authUser!.uid, nowIso);
    res.status(201).json({ ok: true });
  });

  router.post('/premium/submit', requireAuth, (req: AuthedRequest, res: Response) => {
    const user = req.authUser!;
    const body = req.body as Record<string, unknown>;
    const cleanUtr = String(body.utr || '')
      .trim()
      .replace(/\s+/g, '')
      .toUpperCase();
    if (!UTR_REGEX.test(cleanUtr)) {
      res.status(400).json({
        error:
          'Enter a valid UTR / Reference number (6-32 letters or digits, no spaces or symbols).',
      });
      return;
    }
    const amount = clampInt(body.amount ?? 99, 1, 10000, 'Amount');
    const paymentId = `utr_${cleanUtr}`;
    const nowIso = new Date().toISOString();

    const activeUser = db
      .prepare('SELECT uid FROM premium_users WHERE uid = ?')
      .get(user.uid);
    if (activeUser) {
      res.status(409).json({
        error: 'Your account already has an approved Premium subscription.',
      });
      return;
    }

    const pendingSelf = db
      .prepare("SELECT id FROM premium_payments WHERE uid = ? AND status = 'pending'")
      .get(user.uid);
    if (pendingSelf) {
      res.status(409).json({
        error:
          'You already have a payment Pending Verification. Duplicate submissions are disabled.',
      });
      return;
    }

    const existingUtr = db
      .prepare('SELECT id FROM premium_payments WHERE utr = ? OR id = ?')
      .get(cleanUtr, paymentId);
    if (existingUtr) {
      res.status(409).json({
        error: `UTR ${cleanUtr} has already been submitted. Duplicate payment submissions are blocked.`,
      });
      return;
    }

    db.prepare(`
      INSERT INTO premium_payments (
        id, uid, user_email, user_name, utr, amount, upi_id, status, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, '9657828565@fam', 'pending', ?, ?)
    `).run(
      paymentId,
      user.uid,
      user.email,
      user.displayName,
      cleanUtr,
      amount,
      nowIso,
      nowIso
    );

    res.status(201).json({
      entry: {
        id: paymentId,
        uid: user.uid,
        userEmail: user.email,
        userName: user.displayName,
        utr: cleanUtr,
        amount,
        upiId: '9657828565@fam',
        status: 'pending',
        createdAt: nowIso,
        updatedAt: nowIso,
        source: 'local',
      },
    });
  });

  router.post(
    '/admin/premium/:paymentId/approve',
    requireAdmin,
    (req: AuthedRequest, res: Response) => {
      const paymentId = String(req.params.paymentId || '');
      if (!ID_REGEX.test(paymentId)) {
        res.status(400).json({ error: 'Invalid payment ID.' });
        return;
      }
      const reviewNote =
        typeof (req.body as Record<string, unknown>)?.reviewNote === 'string'
          ? String((req.body as Record<string, unknown>).reviewNote)
              .trim()
              .slice(0, 200)
          : '';
      const nowIso = new Date().toISOString();

      db.exec('BEGIN IMMEDIATE;');
      try {
        const payRow = db
          .prepare('SELECT * FROM premium_payments WHERE id = ?')
          .get(paymentId) as Record<string, unknown> | undefined;
        if (!payRow) {
          db.exec('ROLLBACK;');
          res.status(404).json({ error: 'Payment request record no longer exists.' });
          return;
        }
        if (payRow.status !== 'pending') {
          db.exec('ROLLBACK;');
          res.status(409).json({
            error: `Duplicate approval blocked: payment ${String(payRow.utr)} is already ${String(payRow.status)}.`,
          });
          return;
        }

        const existingEnt = db
          .prepare('SELECT uid FROM premium_users WHERE uid = ?')
          .get(String(payRow.uid));
        if (existingEnt) {
          db.exec('ROLLBACK;');
          res.status(409).json({
            error: `Duplicate approval blocked: user ${String(payRow.user_email)} already has active Premium.`,
          });
          return;
        }

        db.prepare(`
          UPDATE premium_payments
          SET status = 'approved',
              reviewed_by = ?,
              review_note = ?,
              reviewed_at = ?,
              updated_at = ?
          WHERE id = ?
        `).run(req.authUser!.uid, reviewNote || null, nowIso, nowIso, paymentId);

        db.prepare(`
          INSERT INTO premium_users (
            uid, user_email, status, approved_payment_id, utr, approved_by, approved_at, updated_at
          ) VALUES (?, ?, 'active', ?, ?, ?, ?, ?)
        `).run(
          String(payRow.uid),
          String(payRow.user_email),
          paymentId,
          String(payRow.utr),
          req.authUser!.uid,
          nowIso,
          nowIso
        );

        db.exec('COMMIT;');
        res.json({ ok: true });
      } catch (err) {
        db.exec('ROLLBACK;');
        res.status(500).json({ error: err instanceof Error ? err.message : 'Approval failed.' });
      }
    }
  );

  router.post(
    '/admin/premium/:paymentId/reject',
    requireAdmin,
    (req: AuthedRequest, res: Response) => {
      const paymentId = String(req.params.paymentId || '');
      if (!ID_REGEX.test(paymentId)) {
        res.status(400).json({ error: 'Invalid payment ID.' });
        return;
      }
      const rawNote =
        typeof (req.body as Record<string, unknown>)?.reviewNote === 'string'
          ? String((req.body as Record<string, unknown>).reviewNote)
              .trim()
              .slice(0, 200)
          : '';
      const reviewNote = rawNote || 'UTR could not be verified.';
      const nowIso = new Date().toISOString();

      db.exec('BEGIN IMMEDIATE;');
      try {
        const payRow = db
          .prepare('SELECT * FROM premium_payments WHERE id = ?')
          .get(paymentId) as Record<string, unknown> | undefined;
        if (!payRow) {
          db.exec('ROLLBACK;');
          res.status(404).json({ error: 'Payment request record no longer exists.' });
          return;
        }
        if (payRow.status !== 'pending') {
          db.exec('ROLLBACK;');
          res.status(409).json({
            error: `Cannot reject: payment ${String(payRow.utr)} is already ${String(payRow.status)}.`,
          });
          return;
        }

        db.prepare(`
          UPDATE premium_payments
          SET status = 'rejected',
              reviewed_by = ?,
              review_note = ?,
              reviewed_at = ?,
              updated_at = ?
          WHERE id = ?
        `).run(req.authUser!.uid, reviewNote, nowIso, nowIso, paymentId);

        db.exec('COMMIT;');
        res.json({ ok: true });
      } catch (err) {
        db.exec('ROLLBACK;');
        res.status(500).json({ error: err instanceof Error ? err.message : 'Rejection failed.' });
      }
    }
  );

  return router;
}
