import {
  Timestamp,
  collection,
  deleteDoc,
  doc,
  getDoc,
  limit,
  onSnapshot,
  query,
  runTransaction,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import {
  DEFAULT_BRAZILIAN_RAM_PRESETS,
  DEFAULT_DEMO_PRESETS,
  buildPresetId,
  normalizeDeviceName,
  validatePresetInput,
  validateRamPresetInput,
} from '../data/defaultPresets';
import {
  buildSmartphoneSlug,
  normalizeModelString,
} from '../data/smartphoneDatabase';
import {
  OperationType,
  auth,
  db,
  handleFirestoreError,
  isFirebaseConfigured,
} from '../lib/firebase';
import {
  DevicePreset,
  DevicePresetInput,
  FeedbackRating,
  MissingDeviceRequest,
  PAYMENT_CONSTANTS,
  PRESET_LIMITS,
  PaymentStatus,
  PremiumPaymentRequest,
  PremiumUserEntitlement,
  RAM_OPTIONS,
  RamOption,
  RamPreset,
  RamPresetInput,
  SensitivityFeedback,
  SmartphoneModel,
  SmartphoneModelInput,
} from '../types/preset';

const LOCAL_STORAGE_KEY = 'rehan_gmr_auto_sensi_presets_v1';
const LOCAL_RAM_PRESETS_KEY = 'rehan_gmr_ram_presets_v1';
const LOCAL_CUSTOM_PHONES_KEY = 'rehan_gmr_custom_smartphones_v1';
const LOCAL_MISSING_REQUESTS_KEY = 'rehan_gmr_missing_devices_v1';
const LOCAL_FEEDBACK_KEY = 'rehan_gmr_sensi_feedback_v1';
const LOCAL_PREMIUM_PAYMENTS_KEY = 'rehan_gmr_premium_payments_v1';
const LOCAL_PREMIUM_USERS_KEY = 'rehan_gmr_premium_users_v1';

const COLLECTION_NAME = 'devicePresets';
const RAM_COLLECTION = 'ramPresets';
const CATALOG_COLLECTION = 'smartphoneCatalog';
const MISSING_COLLECTION = 'missingDeviceRequests';
const FEEDBACK_COLLECTION = 'sensitivityFeedback';
const PREMIUM_PAYMENTS_COLLECTION = 'premiumPayments';
const PREMIUM_USERS_COLLECTION = 'premiumUsers';

function sanitizePresetPayload(input: DevicePresetInput) {
  const errors = validatePresetInput(input);
  if (errors.length > 0) {
    throw new Error(errors[0]);
  }

  const deviceName = input.deviceName.trim().replace(/\s+/g, ' ');
  const normalizedName = normalizeDeviceName(deviceName);
  const notes = input.notes?.trim().slice(0, PRESET_LIMITS.MAX_NOTES_LEN) || '';

  return {
    deviceName,
    normalizedName,
    ram: input.ram,
    general: Math.round(input.general),
    redDot: Math.round(input.redDot),
    scope2x: Math.round(input.scope2x),
    scope4x: Math.round(input.scope4x),
    sniperScope: Math.round(input.sniperScope),
    freeLook: Math.round(input.freeLook),
    dpi: Math.round(input.dpi),
    fireButton: Math.round(input.fireButton),
    notes,
  };
}

function sanitizeRamPresetPayload(input: RamPresetInput) {
  const errors = validateRamPresetInput(input);
  if (errors.length > 0) {
    throw new Error(errors[0]);
  }

  return {
    ram: input.ram,
    enabled: Boolean(input.enabled),
    general: Math.round(input.general),
    redDot: Math.round(input.redDot),
    scope2x: Math.round(input.scope2x),
    scope4x: Math.round(input.scope4x),
    sniperScope: Math.round(input.sniperScope),
    freeLook: Math.round(input.freeLook),
    dpi: Math.round(input.dpi),
    fireButton: Math.round(input.fireButton),
    label: (input.label?.trim() || `BRAZILIAN SENSITIVITY · ${input.ram} RAM`).slice(0, 80),
  };
}

function formatTimestamp(ts: unknown): string | undefined {
  if (ts instanceof Timestamp) {
    return ts.toDate().toISOString();
  }
  if (typeof ts === 'string') {
    return ts;
  }
  return undefined;
}

// ============================================================
// DEVICE PRESETS (Legacy / Per-device admin records)
// ============================================================

export function loadLocalPresets(): DevicePreset[] {
  if (typeof window === 'undefined') {
    return DEFAULT_DEMO_PRESETS;
  }
  try {
    const raw = window.localStorage.getItem(LOCAL_STORAGE_KEY);
    if (!raw) {
      window.localStorage.setItem(
        LOCAL_STORAGE_KEY,
        JSON.stringify(DEFAULT_DEMO_PRESETS)
      );
      return DEFAULT_DEMO_PRESETS.map((p) => ({ ...p, source: 'local' }));
    }
    const parsed = JSON.parse(raw) as DevicePreset[];
    if (!Array.isArray(parsed)) {
      return DEFAULT_DEMO_PRESETS.map((p) => ({ ...p, source: 'local' }));
    }
    return parsed.map((p) => ({
      ...p,
      normalizedName: normalizeDeviceName(p.deviceName),
      source: 'local',
    }));
  } catch {
    return DEFAULT_DEMO_PRESETS.map((p) => ({ ...p, source: 'local' }));
  }
}

export function saveLocalPresets(presets: DevicePreset[]): void {
  if (typeof window === 'undefined') {
    return;
  }
  window.localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(presets));
}

export function upsertLocalPreset(
  input: DevicePresetInput,
  editingId?: string
): DevicePreset[] {
  const clean = sanitizePresetPayload(input);
  const current = loadLocalPresets();
  const nextId = editingId || buildPresetId(clean.deviceName, clean.ram);
  const nowIso = new Date().toISOString();

  const existingIndex = current.findIndex((item) => item.id === nextId);
  const nextPreset: DevicePreset = {
    id: nextId,
    deviceName: clean.deviceName,
    normalizedName: clean.normalizedName,
    ram: clean.ram,
    general: clean.general,
    redDot: clean.redDot,
    scope2x: clean.scope2x,
    scope4x: clean.scope4x,
    sniperScope: clean.sniperScope,
    freeLook: clean.freeLook,
    dpi: clean.dpi,
    fireButton: clean.fireButton,
    ...(clean.notes ? { notes: clean.notes } : {}),
    createdAt:
      existingIndex >= 0 ? current[existingIndex].createdAt || nowIso : nowIso,
    updatedAt: nowIso,
    source: 'local',
  };

  let updated: DevicePreset[];
  if (existingIndex >= 0) {
    updated = [...current];
    updated[existingIndex] = nextPreset;
  } else {
    updated = [nextPreset, ...current];
  }

  saveLocalPresets(updated);
  return updated;
}

export function deleteLocalPreset(id: string): DevicePreset[] {
  const current = loadLocalPresets();
  const updated = current.filter((item) => item.id !== id);
  saveLocalPresets(updated);
  return updated;
}

export function resetLocalPresetsToDefaults(): DevicePreset[] {
  const seeded: DevicePreset[] = DEFAULT_DEMO_PRESETS.map((p) => ({
    ...p,
    source: 'local',
  }));
  saveLocalPresets(seeded);
  return seeded;
}

export function subscribeCloudPresets(
  onUpdate: (presets: DevicePreset[], isCloudSeeded: boolean) => void,
  onError: (err: Error) => void
): () => void {
  if (!db || !isFirebaseConfigured() || !auth?.currentUser) {
    onUpdate(loadLocalPresets(), false);
    return () => {};
  }

  const presetsQuery = query(collection(db, COLLECTION_NAME), limit(200));
  return onSnapshot(
    presetsQuery,
    (snapshot) => {
      const items: DevicePreset[] = snapshot.docs.map((docSnap) => {
        const data = docSnap.data();
        const ram: RamOption = RAM_OPTIONS.includes(data.ram as RamOption)
          ? (data.ram as RamOption)
          : '8GB';
        return {
          id: docSnap.id,
          deviceName: String(data.deviceName || ''),
          normalizedName: normalizeDeviceName(String(data.deviceName || '')),
          ram,
          general: Number(data.general ?? 0),
          redDot: Number(data.redDot ?? 0),
          scope2x: Number(data.scope2x ?? 0),
          scope4x: Number(data.scope4x ?? 0),
          sniperScope: Number(data.sniperScope ?? 0),
          freeLook: Number(data.freeLook ?? 0),
          dpi: Number(data.dpi ?? 400),
          fireButton: Number(data.fireButton ?? 45),
          notes: typeof data.notes === 'string' ? data.notes : undefined,
          updatedBy: typeof data.updatedBy === 'string' ? data.updatedBy : undefined,
          createdAt: formatTimestamp(data.createdAt),
          updatedAt: formatTimestamp(data.updatedAt),
          source: 'cloud',
        };
      });

      if (items.length === 0) {
        onUpdate(DEFAULT_DEMO_PRESETS, false);
      } else {
        items.sort((a, b) => a.deviceName.localeCompare(b.deviceName));
        onUpdate(items, true);
      }
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, COLLECTION_NAME);
      } catch (wrapped) {
        onError(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
      }
    }
  );
}

export async function saveCloudPreset(
  input: DevicePresetInput,
  editingId?: string
): Promise<string> {
  if (!db || !auth?.currentUser) {
    throw new Error('Sign in with an authorized admin account to save to Cloud Firestore.');
  }

  const clean = sanitizePresetPayload(input);
  const presetId = editingId || buildPresetId(clean.deviceName, clean.ram);

  if (!PRESET_LIMITS.ID_PATTERN.test(presetId)) {
    throw new Error('Generated preset ID contains invalid characters.');
  }

  const docRef = doc(db, COLLECTION_NAME, presetId);
  const basePayload: Record<string, unknown> = {
    deviceName: clean.deviceName,
    normalizedName: clean.normalizedName,
    ram: clean.ram,
    general: clean.general,
    redDot: clean.redDot,
    scope2x: clean.scope2x,
    scope4x: clean.scope4x,
    sniperScope: clean.sniperScope,
    freeLook: clean.freeLook,
    dpi: clean.dpi,
    fireButton: clean.fireButton,
    notes: clean.notes,
    updatedBy: auth.currentUser.uid,
    updatedAt: serverTimestamp(),
  };

  try {
    if (editingId) {
      await updateDoc(docRef, basePayload);
    } else {
      await setDoc(docRef, {
        ...basePayload,
        createdAt: serverTimestamp(),
      });
    }
    return presetId;
  } catch (error) {
    handleFirestoreError(
      error,
      editingId ? OperationType.UPDATE : OperationType.CREATE,
      `${COLLECTION_NAME}/${presetId}`
    );
  }
}

export async function deleteCloudPreset(presetId: string): Promise<void> {
  if (!db || !auth?.currentUser) {
    throw new Error('Sign in with an authorized admin account to delete from Cloud Firestore.');
  }
  const docRef = doc(db, COLLECTION_NAME, presetId);
  try {
    await deleteDoc(docRef);
  } catch (error) {
    handleFirestoreError(
      error,
      OperationType.DELETE,
      `${COLLECTION_NAME}/${presetId}`
    );
  }
}

export async function seedCloudDefaultPresets(): Promise<void> {
  for (const preset of DEFAULT_DEMO_PRESETS) {
    await saveCloudPreset({
      deviceName: preset.deviceName,
      ram: preset.ram,
      general: preset.general,
      redDot: preset.redDot,
      scope2x: preset.scope2x,
      scope4x: preset.scope4x,
      sniperScope: preset.sniperScope,
      freeLook: preset.freeLook,
      dpi: preset.dpi,
      fireButton: preset.fireButton,
      notes: preset.notes,
    });
  }
}

// ============================================================
// BRAZILIAN SENSITIVITY RAM PRESETS (RAM-ONLY ENGINE)
// ============================================================

export function loadLocalRamPresets(): RamPreset[] {
  if (typeof window === 'undefined') {
    return DEFAULT_BRAZILIAN_RAM_PRESETS;
  }
  try {
    const raw = window.localStorage.getItem(LOCAL_RAM_PRESETS_KEY);
    if (!raw) {
      window.localStorage.setItem(
        LOCAL_RAM_PRESETS_KEY,
        JSON.stringify(DEFAULT_BRAZILIAN_RAM_PRESETS)
      );
      return DEFAULT_BRAZILIAN_RAM_PRESETS.map((p) => ({ ...p, source: 'local' }));
    }
    const parsed = JSON.parse(raw) as RamPreset[];
    if (!Array.isArray(parsed) || parsed.length === 0) {
      return DEFAULT_BRAZILIAN_RAM_PRESETS.map((p) => ({ ...p, source: 'local' }));
    }
    return parsed.map((p) => ({ ...p, source: 'local' }));
  } catch {
    return DEFAULT_BRAZILIAN_RAM_PRESETS.map((p) => ({ ...p, source: 'local' }));
  }
}

export function upsertLocalRamPreset(input: RamPresetInput): RamPreset[] {
  const clean = sanitizeRamPresetPayload(input);
  const current = loadLocalRamPresets();
  const nowIso = new Date().toISOString();
  const idx = current.findIndex((p) => p.ram === clean.ram);

  const next: RamPreset = {
    id: clean.ram,
    ram: clean.ram,
    enabled: clean.enabled,
    general: clean.general,
    redDot: clean.redDot,
    scope2x: clean.scope2x,
    scope4x: clean.scope4x,
    sniperScope: clean.sniperScope,
    freeLook: clean.freeLook,
    dpi: clean.dpi,
    fireButton: clean.fireButton,
    label: clean.label,
    createdAt: idx >= 0 ? current[idx].createdAt || nowIso : nowIso,
    updatedAt: nowIso,
    source: 'local',
  };

  const updated =
    idx >= 0
      ? current.map((item, i) => (i === idx ? next : item))
      : [...current, next];

  if (typeof window !== 'undefined') {
    window.localStorage.setItem(LOCAL_RAM_PRESETS_KEY, JSON.stringify(updated));
  }
  return updated;
}

export function resetLocalRamPresets(): RamPreset[] {
  const seeded = DEFAULT_BRAZILIAN_RAM_PRESETS.map((p) => ({
    ...p,
    source: 'local' as const,
  }));
  if (typeof window !== 'undefined') {
    window.localStorage.setItem(LOCAL_RAM_PRESETS_KEY, JSON.stringify(seeded));
  }
  return seeded;
}

export function subscribeCloudRamPresets(
  onUpdate: (presets: RamPreset[], isCloudSeeded: boolean) => void,
  onError: (err: Error) => void
): () => void {
  if (!db || !isFirebaseConfigured() || !auth?.currentUser) {
    onUpdate(loadLocalRamPresets(), false);
    return () => {};
  }

  const q = query(collection(db, RAM_COLLECTION), limit(20));
  return onSnapshot(
    q,
    (snapshot) => {
      if (snapshot.empty) {
        onUpdate(DEFAULT_BRAZILIAN_RAM_PRESETS, false);
        return;
      }

      const items: RamPreset[] = snapshot.docs
        .map((docSnap) => {
          const data = docSnap.data();
          const ram = data.ram as RamOption;
          if (!RAM_OPTIONS.includes(ram)) {
            return null;
          }
          return {
            id: ram,
            ram,
            enabled: Boolean(data.enabled),
            general: Number(data.general ?? 0),
            redDot: Number(data.redDot ?? 0),
            scope2x: Number(data.scope2x ?? 0),
            scope4x: Number(data.scope4x ?? 0),
            sniperScope: Number(data.sniperScope ?? 0),
            freeLook: Number(data.freeLook ?? 0),
            dpi: Number(data.dpi ?? 440),
            fireButton: Number(data.fireButton ?? 43),
            label:
              typeof data.label === 'string'
                ? data.label
                : `BRAZILIAN SENSITIVITY · ${ram} RAM`,
            updatedBy: typeof data.updatedBy === 'string' ? data.updatedBy : undefined,
            createdAt: formatTimestamp(data.createdAt),
            updatedAt: formatTimestamp(data.updatedAt),
            source: 'cloud' as const,
          };
        })
        .filter((item): item is NonNullable<typeof item> => item !== null);

      onUpdate(
        items.length > 0 ? items : DEFAULT_BRAZILIAN_RAM_PRESETS,
        items.length > 0
      );
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, RAM_COLLECTION);
      } catch (wrapped) {
        onError(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
      }
    }
  );
}

export async function saveCloudRamPreset(
  input: RamPresetInput,
  existsInCloud: boolean
): Promise<void> {
  if (!db || !auth?.currentUser) {
    throw new Error('Sign in with an authorized admin account to save RAM presets.');
  }
  const clean = sanitizeRamPresetPayload(input);
  const docRef = doc(db, RAM_COLLECTION, clean.ram);

  const payload = {
    ram: clean.ram,
    enabled: clean.enabled,
    general: clean.general,
    redDot: clean.redDot,
    scope2x: clean.scope2x,
    scope4x: clean.scope4x,
    sniperScope: clean.sniperScope,
    freeLook: clean.freeLook,
    dpi: clean.dpi,
    fireButton: clean.fireButton,
    label: clean.label,
    updatedBy: auth.currentUser.uid,
    updatedAt: serverTimestamp(),
  };

  try {
    if (existsInCloud) {
      await updateDoc(docRef, payload);
    } else {
      await setDoc(docRef, {
        ...payload,
        createdAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(
      error,
      existsInCloud ? OperationType.UPDATE : OperationType.CREATE,
      `${RAM_COLLECTION}/${clean.ram}`
    );
  }
}

export async function seedCloudRamPresets(existingRams: RamOption[]): Promise<void> {
  for (const preset of DEFAULT_BRAZILIAN_RAM_PRESETS) {
    await saveCloudRamPreset(
      {
        ram: preset.ram,
        enabled: preset.enabled,
        general: preset.general,
        redDot: preset.redDot,
        scope2x: preset.scope2x,
        scope4x: preset.scope4x,
        sniperScope: preset.sniperScope,
        freeLook: preset.freeLook,
        dpi: preset.dpi,
        fireButton: preset.fireButton,
        label: preset.label,
      },
      existingRams.includes(preset.ram)
    );
  }
}

// ============================================================
// WORLDWIDE SMARTPHONE CATALOG EXTENSIONS
// ============================================================

export function loadLocalCustomPhones(): SmartphoneModel[] {
  if (typeof window === 'undefined') {
    return [];
  }
  try {
    const raw = window.localStorage.getItem(LOCAL_CUSTOM_PHONES_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as SmartphoneModel[];
    return Array.isArray(parsed)
      ? parsed.map((m) => ({
          ...m,
          normalizedModel: normalizeModelString(m.model),
          source: 'local',
        }))
      : [];
  } catch {
    return [];
  }
}

export function upsertLocalCustomPhone(input: SmartphoneModelInput): SmartphoneModel[] {
  const brand = input.brand.trim().slice(0, PRESET_LIMITS.MAX_BRAND_LEN);
  const model = input.model.trim().slice(0, PRESET_LIMITS.MAX_DEVICE_NAME_LEN);
  if (brand.length < 2 || model.length < 2 || input.ramOptions.length === 0) {
    throw new Error('Provide valid brand, model name, and at least one RAM tier.');
  }
  const id = buildSmartphoneSlug(model);
  const current = loadLocalCustomPhones();
  const nowIso = new Date().toISOString();
  const next: SmartphoneModel = {
    id,
    brand,
    model,
    normalizedModel: normalizeModelString(model),
    ramOptions: input.ramOptions,
    source: 'local',
    createdAt: nowIso,
    updatedAt: nowIso,
  };
  const updated = [next, ...current.filter((item) => item.id !== id)];
  if (typeof window !== 'undefined') {
    window.localStorage.setItem(LOCAL_CUSTOM_PHONES_KEY, JSON.stringify(updated));
  }
  return updated;
}

export function deleteLocalCustomPhone(id: string): SmartphoneModel[] {
  const updated = loadLocalCustomPhones().filter((item) => item.id !== id);
  if (typeof window !== 'undefined') {
    window.localStorage.setItem(LOCAL_CUSTOM_PHONES_KEY, JSON.stringify(updated));
  }
  return updated;
}

export function subscribeCloudCatalog(
  onUpdate: (models: SmartphoneModel[]) => void,
  onError: (err: Error) => void
): () => void {
  if (!db || !isFirebaseConfigured() || !auth?.currentUser) {
    onUpdate(loadLocalCustomPhones());
    return () => {};
  }

  const q = query(collection(db, CATALOG_COLLECTION), limit(200));
  return onSnapshot(
    q,
    (snapshot) => {
      const items: SmartphoneModel[] = snapshot.docs.map((docSnap) => {
        const data = docSnap.data();
        const ramOptions = Array.isArray(data.ramOptions)
          ? data.ramOptions.filter((r): r is RamOption =>
              RAM_OPTIONS.includes(r as RamOption)
            )
          : (['8GB'] as RamOption[]);
        return {
          id: docSnap.id,
          brand: String(data.brand || 'Other'),
          model: String(data.model || ''),
          normalizedModel: normalizeModelString(String(data.model || '')),
          ramOptions: ramOptions.length > 0 ? ramOptions : ['8GB'],
          source: 'cloud',
          createdAt: formatTimestamp(data.createdAt),
          updatedAt: formatTimestamp(data.updatedAt),
        };
      });
      onUpdate(items);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, CATALOG_COLLECTION);
      } catch (wrapped) {
        onError(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
      }
    }
  );
}

export async function saveCloudSmartphoneModel(
  input: SmartphoneModelInput
): Promise<string> {
  if (!db || !auth?.currentUser) {
    throw new Error('Sign in with an authorized admin account to update smartphone catalog.');
  }
  const brand = input.brand.trim().slice(0, PRESET_LIMITS.MAX_BRAND_LEN);
  const model = input.model.trim().slice(0, PRESET_LIMITS.MAX_DEVICE_NAME_LEN);
  if (brand.length < 2 || model.length < 2 || input.ramOptions.length === 0) {
    throw new Error('Provide valid brand, model name, and at least one RAM tier.');
  }

  const id = buildSmartphoneSlug(model);
  const docRef = doc(db, CATALOG_COLLECTION, id);

  try {
    await setDoc(docRef, {
      brand,
      model,
      normalizedModel: normalizeModelString(model),
      ramOptions: input.ramOptions,
      updatedBy: auth.currentUser.uid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `${CATALOG_COLLECTION}/${id}`);
  }
}

export async function deleteCloudSmartphoneModel(id: string): Promise<void> {
  if (!db || !auth?.currentUser) {
    throw new Error('Sign in with an authorized admin account to remove models.');
  }
  try {
    await deleteDoc(doc(db, CATALOG_COLLECTION, id));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `${CATALOG_COLLECTION}/${id}`);
  }
}

// ============================================================
// MISSING DEVICE SUBMISSIONS & SENSITIVITY FEEDBACK
// ============================================================

export function loadLocalMissingRequests(): MissingDeviceRequest[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(LOCAL_MISSING_REQUESTS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as MissingDeviceRequest[];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export async function submitMissingDeviceRequest(
  brand: string,
  model: string,
  ram: RamOption
): Promise<{ syncedToCloud: boolean; entry: MissingDeviceRequest }> {
  const cleanBrand = brand.trim().slice(0, PRESET_LIMITS.MAX_BRAND_LEN) || 'Other';
  const cleanModel = model.trim().slice(0, PRESET_LIMITS.MAX_DEVICE_NAME_LEN);
  if (cleanBrand.length < 2 || cleanModel.length < 2) {
    throw new Error('Brand and model name must be at least 2 characters.');
  }

  const id = `req-${buildSmartphoneSlug(cleanModel)}-${Date.now()}`.slice(0, 120);
  const nowIso = new Date().toISOString();
  const localEntry: MissingDeviceRequest = {
    id,
    brand: cleanBrand,
    model: cleanModel,
    ram,
    status: 'pending',
    createdAt: nowIso,
    source: 'local',
  };

  const existingLocal = loadLocalMissingRequests();
  if (typeof window !== 'undefined') {
    window.localStorage.setItem(
      LOCAL_MISSING_REQUESTS_KEY,
      JSON.stringify([localEntry, ...existingLocal].slice(0, 100))
    );
  }

  if (db && auth?.currentUser?.emailVerified) {
    try {
      await setDoc(doc(db, MISSING_COLLECTION, id), {
        brand: cleanBrand,
        model: cleanModel,
        ram,
        submittedBy: auth.currentUser.uid,
        status: 'pending',
        createdAt: serverTimestamp(),
      });
      return { syncedToCloud: true, entry: { ...localEntry, source: 'cloud' } };
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, `${MISSING_COLLECTION}/${id}`);
    }
  }

  return { syncedToCloud: false, entry: localEntry };
}

export function subscribeMissingDeviceRequests(
  isAdminUser: boolean,
  onUpdate: (items: MissingDeviceRequest[]) => void
): () => void {
  if (!db || !auth?.currentUser || !isAdminUser) {
    onUpdate(loadLocalMissingRequests());
    return () => {};
  }

  const q = query(collection(db, MISSING_COLLECTION), limit(100));
  return onSnapshot(
    q,
    (snapshot) => {
      const cloudItems: MissingDeviceRequest[] = snapshot.docs.map((docSnap) => {
        const data = docSnap.data();
        const ram = RAM_OPTIONS.includes(data.ram as RamOption)
          ? (data.ram as RamOption)
          : '8GB';
        return {
          id: docSnap.id,
          brand: String(data.brand || 'Other'),
          model: String(data.model || ''),
          ram,
          status: data.status === 'added' ? 'added' : 'pending',
          createdAt: formatTimestamp(data.createdAt),
          source: 'cloud',
        };
      });
      const localItems = loadLocalMissingRequests();
      const cloudIds = new Set(cloudItems.map((i) => i.id));
      onUpdate([...cloudItems, ...localItems.filter((l) => !cloudIds.has(l.id))]);
    },
    () => {
      onUpdate(loadLocalMissingRequests());
    }
  );
}

export function removeLocalMissingRequest(id: string): MissingDeviceRequest[] {
  const updated = loadLocalMissingRequests().filter((r) => r.id !== id);
  if (typeof window !== 'undefined') {
    window.localStorage.setItem(LOCAL_MISSING_REQUESTS_KEY, JSON.stringify(updated));
  }
  return updated;
}

export async function approveMissingDeviceRequest(
  req: MissingDeviceRequest,
  useCloud: boolean
): Promise<void> {
  if (useCloud && db && auth?.currentUser) {
    await saveCloudSmartphoneModel({
      brand: req.brand,
      model: req.model,
      ramOptions: [req.ram],
    });
    if (req.source === 'cloud') {
      try {
        await deleteDoc(doc(db, MISSING_COLLECTION, req.id));
      } catch (error) {
        handleFirestoreError(error, OperationType.DELETE, `${MISSING_COLLECTION}/${req.id}`);
      }
    }
  } else {
    upsertLocalCustomPhone({
      brand: req.brand,
      model: req.model,
      ramOptions: [req.ram],
    });
  }
  removeLocalMissingRequest(req.id);
}

export function loadLocalFeedback(): SensitivityFeedback[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(LOCAL_FEEDBACK_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as SensitivityFeedback[];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export async function submitSensitivityFeedback(
  deviceModel: string,
  ram: RamOption,
  rating: FeedbackRating,
  comment?: string
): Promise<{ syncedToCloud: boolean; entry: SensitivityFeedback }> {
  const cleanModel = (deviceModel.trim() || 'Manual RAM Selection').slice(
    0,
    PRESET_LIMITS.MAX_DEVICE_NAME_LEN
  );
  const cleanComment = comment?.trim().slice(0, PRESET_LIMITS.MAX_NOTES_LEN) || '';
  const id = `fb-${ram.toLowerCase()}-${Date.now()}`.slice(0, 120);
  const nowIso = new Date().toISOString();

  const localEntry: SensitivityFeedback = {
    id,
    deviceModel: cleanModel,
    ram,
    rating,
    ...(cleanComment ? { comment: cleanComment } : {}),
    createdAt: nowIso,
    source: 'local',
  };

  const existing = loadLocalFeedback();
  if (typeof window !== 'undefined') {
    window.localStorage.setItem(
      LOCAL_FEEDBACK_KEY,
      JSON.stringify([localEntry, ...existing].slice(0, 100))
    );
  }

  if (db && auth?.currentUser?.emailVerified) {
    try {
      await setDoc(doc(db, FEEDBACK_COLLECTION, id), {
        deviceModel: cleanModel,
        ram,
        rating,
        ...(cleanComment ? { comment: cleanComment } : {}),
        submittedBy: auth.currentUser.uid,
        createdAt: serverTimestamp(),
      });
      return { syncedToCloud: true, entry: { ...localEntry, source: 'cloud' } };
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, `${FEEDBACK_COLLECTION}/${id}`);
    }
  }

  return { syncedToCloud: false, entry: localEntry };
}

export function subscribeSensitivityFeedback(
  isAdminUser: boolean,
  onUpdate: (items: SensitivityFeedback[]) => void
): () => void {
  if (!db || !auth?.currentUser || !isAdminUser) {
    onUpdate(loadLocalFeedback());
    return () => {};
  }

  const q = query(collection(db, FEEDBACK_COLLECTION), limit(100));
  return onSnapshot(
    q,
    (snapshot) => {
      const cloudItems: SensitivityFeedback[] = snapshot.docs.map((docSnap) => {
        const data = docSnap.data();
        const ram = RAM_OPTIONS.includes(data.ram as RamOption)
          ? (data.ram as RamOption)
          : '8GB';
        return {
          id: docSnap.id,
          deviceModel: String(data.deviceModel || 'Unknown'),
          ram,
          rating: (data.rating as FeedbackRating) || 'great',
          comment: typeof data.comment === 'string' ? data.comment : undefined,
          createdAt: formatTimestamp(data.createdAt),
          source: 'cloud',
        };
      });
      const localItems = loadLocalFeedback();
      const cloudIds = new Set(cloudItems.map((i) => i.id));
      onUpdate([...cloudItems, ...localItems.filter((l) => !cloudIds.has(l.id))]);
    },
    () => {
      onUpdate(loadLocalFeedback());
    }
  );
}

// ============================================================
// PREMIUM QR PAYMENT & MANUAL ADMIN VERIFICATION SYSTEM
// ============================================================

export function normalizeUtrNumber(raw: string): string {
  return raw.trim().replace(/\s+/g, '').toUpperCase();
}

export function validateUtrNumber(raw: string): string {
  const normalized = normalizeUtrNumber(raw);
  if (!PAYMENT_CONSTANTS.UTR_PATTERN.test(normalized)) {
    throw new Error(
      `Enter a valid UTR / Reference number (${PAYMENT_CONSTANTS.MIN_UTR_LEN}-${PAYMENT_CONSTANTS.MAX_UTR_LEN} letters or digits, no spaces or symbols).`
    );
  }
  return normalized;
}

export function loadLocalPremiumPayments(): PremiumPaymentRequest[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(LOCAL_PREMIUM_PAYMENTS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as PremiumPaymentRequest[];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function saveLocalPremiumPayments(items: PremiumPaymentRequest[]): void {
  if (typeof window === 'undefined') return;
  window.localStorage.setItem(LOCAL_PREMIUM_PAYMENTS_KEY, JSON.stringify(items));
}

export function loadLocalPremiumUsers(): Record<string, PremiumUserEntitlement> {
  if (typeof window === 'undefined') return {};
  try {
    const raw = window.localStorage.getItem(LOCAL_PREMIUM_USERS_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as Record<string, PremiumUserEntitlement>;
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

function saveLocalPremiumUsers(map: Record<string, PremiumUserEntitlement>): void {
  if (typeof window === 'undefined') return;
  window.localStorage.setItem(LOCAL_PREMIUM_USERS_KEY, JSON.stringify(map));
}

export async function submitPremiumPaymentRequest(params: {
  uid: string;
  userEmail: string;
  userName: string;
  utr: string;
  amount?: number;
  useCloud: boolean;
}): Promise<{ syncedToCloud: boolean; entry: PremiumPaymentRequest }> {
  const cleanUtr = validateUtrNumber(params.utr);
  const cleanUid = params.uid.trim();
  if (!PRESET_LIMITS.ID_PATTERN.test(cleanUid)) {
    throw new Error('Invalid user account identifier.');
  }

  const cleanEmail = (params.userEmail.trim() || 'user@example.com').slice(0, 160);
  const cleanName = (params.userName.trim() || 'REHAN GMR Player').slice(0, 80);
  const cleanAmount = Math.max(
    1,
    Math.min(10000, Math.round(params.amount ?? PAYMENT_CONSTANTS.DEFAULT_AMOUNT))
  );
  const paymentId = `utr_${cleanUtr}`;
  const nowIso = new Date().toISOString();

  if (params.useCloud && db && auth?.currentUser) {
    if (!auth.currentUser.emailVerified) {
      throw new Error('Verify your Google account email before submitting payment.');
    }

    // Prevent duplicate payment submission if user already unlocked Premium
    const entitlementRef = doc(db, PREMIUM_USERS_COLLECTION, cleanUid);
    try {
      const entitlementSnap = await getDoc(entitlementRef);
      if (entitlementSnap.exists()) {
        throw new Error('Your account already has an approved Premium subscription.');
      }
    } catch (error) {
      if (error instanceof Error && error.message.includes('already has an approved')) {
        throw error;
      }
      handleFirestoreError(
        error,
        OperationType.GET,
        `${PREMIUM_USERS_COLLECTION}/${cleanUid}`
      );
    }

    // Prevent duplicate UTR submissions across all users
    const paymentRef = doc(db, PREMIUM_PAYMENTS_COLLECTION, paymentId);
    try {
      const existingSnap = await getDoc(paymentRef);
      if (existingSnap.exists()) {
        throw new Error(
          `UTR ${cleanUtr} has already been submitted. Duplicate payment submissions are blocked.`
        );
      }
    } catch (error) {
      if (error instanceof Error && error.message.includes('already been submitted')) {
        throw error;
      }
      // Non-owner reading another user's UTR doc gets permission-denied -> treat as already claimed
      const msg = error instanceof Error ? error.message : String(error);
      if (msg.toLowerCase().includes('permission')) {
        throw new Error(
          `UTR ${cleanUtr} is already registered to another payment request.`
        );
      }
      handleFirestoreError(
        error,
        OperationType.GET,
        `${PREMIUM_PAYMENTS_COLLECTION}/${paymentId}`
      );
    }

    try {
      await setDoc(paymentRef, {
        uid: auth.currentUser.uid,
        userEmail: cleanEmail,
        userName: cleanName,
        utr: cleanUtr,
        amount: cleanAmount,
        upiId: PAYMENT_CONSTANTS.UPI_ID,
        status: 'pending',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      const cloudEntry: PremiumPaymentRequest = {
        id: paymentId,
        uid: auth.currentUser.uid,
        userEmail: cleanEmail,
        userName: cleanName,
        utr: cleanUtr,
        amount: cleanAmount,
        upiId: PAYMENT_CONSTANTS.UPI_ID,
        status: 'pending',
        createdAt: nowIso,
        updatedAt: nowIso,
        source: 'cloud',
      };
      return { syncedToCloud: true, entry: cloudEntry };
    } catch (error) {
      handleFirestoreError(
        error,
        OperationType.CREATE,
        `${PREMIUM_PAYMENTS_COLLECTION}/${paymentId}`
      );
    }
  }

  // Local Demo Mode fallback
  const localUsers = loadLocalPremiumUsers();
  if (localUsers[cleanUid]?.status === 'active') {
    throw new Error('Your account already has an approved Premium subscription.');
  }

  const existingLocal = loadLocalPremiumPayments();
  if (existingLocal.some((item) => item.utr === cleanUtr)) {
    throw new Error(
      `UTR ${cleanUtr} has already been submitted. Duplicate payment submissions are blocked.`
    );
  }
  if (existingLocal.some((item) => item.uid === cleanUid && item.status === 'pending')) {
    throw new Error(
      'You already have a payment pending verification. Wait for Admin approval or rejection.'
    );
  }

  const localEntry: PremiumPaymentRequest = {
    id: paymentId,
    uid: cleanUid,
    userEmail: cleanEmail,
    userName: cleanName,
    utr: cleanUtr,
    amount: cleanAmount,
    upiId: PAYMENT_CONSTANTS.UPI_ID,
    status: 'pending',
    createdAt: nowIso,
    updatedAt: nowIso,
    source: 'local',
  };
  saveLocalPremiumPayments([localEntry, ...existingLocal].slice(0, 200));
  return { syncedToCloud: false, entry: localEntry };
}

function mapCloudPaymentDoc(
  id: string,
  data: Record<string, unknown>
): PremiumPaymentRequest {
  const statusRaw = String(data.status || 'pending');
  const status: PaymentStatus =
    statusRaw === 'approved' || statusRaw === 'rejected' ? statusRaw : 'pending';
  return {
    id,
    uid: String(data.uid || ''),
    userEmail: String(data.userEmail || ''),
    userName: String(data.userName || 'Player'),
    utr: String(data.utr || ''),
    amount: Number(data.amount ?? PAYMENT_CONSTANTS.DEFAULT_AMOUNT),
    upiId: String(data.upiId || PAYMENT_CONSTANTS.UPI_ID),
    status,
    reviewedBy: typeof data.reviewedBy === 'string' ? data.reviewedBy : undefined,
    reviewNote: typeof data.reviewNote === 'string' ? data.reviewNote : undefined,
    reviewedAt: formatTimestamp(data.reviewedAt),
    createdAt: formatTimestamp(data.createdAt),
    updatedAt: formatTimestamp(data.updatedAt),
    source: 'cloud',
  };
}

export function subscribeUserPremiumPayments(
  uid: string,
  useCloud: boolean,
  onUpdate: (items: PremiumPaymentRequest[]) => void,
  onError: (err: Error) => void
): () => void {
  if (!useCloud || !db || !auth?.currentUser || !uid) {
    onUpdate(loadLocalPremiumPayments().filter((p) => p.uid === uid));
    return () => {};
  }

  const q = query(
    collection(db, PREMIUM_PAYMENTS_COLLECTION),
    where('uid', '==', uid),
    limit(20)
  );
  return onSnapshot(
    q,
    (snapshot) => {
      const items = snapshot.docs
        .map((docSnap) => mapCloudPaymentDoc(docSnap.id, docSnap.data()))
        .sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''));
      onUpdate(items);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, PREMIUM_PAYMENTS_COLLECTION);
      } catch (wrapped) {
        onError(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
      }
    }
  );
}

export function subscribeUserPremiumEntitlement(
  uid: string,
  useCloud: boolean,
  onUpdate: (entitlement: PremiumUserEntitlement | null) => void,
  onError: (err: Error) => void
): () => void {
  if (!useCloud || !db || !auth?.currentUser || !uid) {
    const localMap = loadLocalPremiumUsers();
    onUpdate(localMap[uid] ?? null);
    return () => {};
  }

  const docRef = doc(db, PREMIUM_USERS_COLLECTION, uid);
  return onSnapshot(
    docRef,
    (docSnap) => {
      if (!docSnap.exists()) {
        onUpdate(null);
        return;
      }
      const data = docSnap.data();
      onUpdate({
        uid: String(data.uid || uid),
        userEmail: typeof data.userEmail === 'string' ? data.userEmail : undefined,
        status: 'active',
        approvedPaymentId: String(data.approvedPaymentId || ''),
        utr: String(data.utr || ''),
        approvedBy: String(data.approvedBy || ''),
        approvedAt: formatTimestamp(data.approvedAt),
        updatedAt: formatTimestamp(data.updatedAt),
        source: 'cloud',
      });
    },
    (error) => {
      try {
        handleFirestoreError(
          error,
          OperationType.GET,
          `${PREMIUM_USERS_COLLECTION}/${uid}`
        );
      } catch (wrapped) {
        onError(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
      }
    }
  );
}

export function subscribeAllPremiumPayments(
  isAdminUser: boolean,
  useCloud: boolean,
  onUpdate: (items: PremiumPaymentRequest[]) => void,
  onError: (err: Error) => void
): () => void {
  if (!useCloud) {
    const items = loadLocalPremiumPayments().sort((a, b) =>
      (b.createdAt || '').localeCompare(a.createdAt || '')
    );
    onUpdate(items);
    return () => {};
  }

  if (!db || !auth?.currentUser || !isAdminUser) {
    onUpdate([]);
    return () => {};
  }

  const q = query(collection(db, PREMIUM_PAYMENTS_COLLECTION), limit(100));
  return onSnapshot(
    q,
    (snapshot) => {
      const items = snapshot.docs
        .map((docSnap) => mapCloudPaymentDoc(docSnap.id, docSnap.data()))
        .sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''));
      onUpdate(items);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, PREMIUM_PAYMENTS_COLLECTION);
      } catch (wrapped) {
        onError(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
      }
    }
  );
}

export async function approvePremiumPayment(
  payment: PremiumPaymentRequest,
  useCloud: boolean,
  reviewNote?: string
): Promise<void> {
  if (payment.status !== 'pending') {
    throw new Error(
      `Duplicate approval blocked: payment ${payment.utr} is already ${payment.status}.`
    );
  }

  const cleanNote = reviewNote?.trim().slice(0, PAYMENT_CONSTANTS.MAX_REVIEW_NOTE_LEN) || '';

  if (useCloud && db && auth?.currentUser) {
    const adminUid = auth.currentUser.uid;
    const paymentRef = doc(db, PREMIUM_PAYMENTS_COLLECTION, payment.id);
    const entitlementRef = doc(db, PREMIUM_USERS_COLLECTION, payment.uid);

    try {
      await runTransaction(db, async (tx) => {
        const paySnap = await tx.get(paymentRef);
        if (!paySnap.exists()) {
          throw new Error('Payment request record no longer exists.');
        }
        const payData = paySnap.data();
        if (payData.status !== 'pending') {
          throw new Error(
            `Duplicate approval blocked: payment ${payment.utr} was already ${String(payData.status)}.`
          );
        }

        const userSnap = await tx.get(entitlementRef);
        if (userSnap.exists()) {
          throw new Error(
            `Duplicate approval blocked: user ${payment.userEmail} already has active Premium.`
          );
        }

        tx.update(paymentRef, {
          status: 'approved',
          reviewedBy: adminUid,
          ...(cleanNote ? { reviewNote: cleanNote } : {}),
          reviewedAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });

        tx.set(entitlementRef, {
          uid: payment.uid,
          userEmail: payment.userEmail,
          status: 'active',
          approvedPaymentId: payment.id,
          utr: payment.utr,
          approvedBy: adminUid,
          approvedAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      });
      return;
    } catch (error) {
      if (
        error instanceof Error &&
        (error.message.includes('Duplicate approval blocked') ||
          error.message.includes('no longer exists'))
      ) {
        throw error;
      }
      handleFirestoreError(
        error,
        OperationType.UPDATE,
        `${PREMIUM_PAYMENTS_COLLECTION}/${payment.id}`
      );
    }
  }

  // Local Demo Mode atomic check
  const localUsers = loadLocalPremiumUsers();
  if (localUsers[payment.uid]?.status === 'active') {
    throw new Error(
      `Duplicate approval blocked: user ${payment.userEmail} already has active Premium.`
    );
  }

  const all = loadLocalPremiumPayments();
  const target = all.find((p) => p.id === payment.id);
  if (!target || target.status !== 'pending') {
    throw new Error(
      `Duplicate approval blocked: payment ${payment.utr} has already been processed.`
    );
  }

  const nowIso = new Date().toISOString();
  const updated = all.map((item) =>
    item.id === payment.id
      ? {
          ...item,
          status: 'approved' as const,
          reviewedBy: 'local-admin',
          ...(cleanNote ? { reviewNote: cleanNote } : {}),
          reviewedAt: nowIso,
          updatedAt: nowIso,
        }
      : item
  );
  saveLocalPremiumPayments(updated);

  localUsers[payment.uid] = {
    uid: payment.uid,
    userEmail: payment.userEmail,
    status: 'active',
    approvedPaymentId: payment.id,
    utr: payment.utr,
    approvedBy: 'local-admin',
    approvedAt: nowIso,
    updatedAt: nowIso,
    source: 'local',
  };
  saveLocalPremiumUsers(localUsers);
}

export async function rejectPremiumPayment(
  payment: PremiumPaymentRequest,
  useCloud: boolean,
  reviewNote?: string
): Promise<void> {
  if (payment.status !== 'pending') {
    throw new Error(
      `Cannot reject: payment ${payment.utr} is already ${payment.status}.`
    );
  }

  const cleanNote =
    reviewNote?.trim().slice(0, PAYMENT_CONSTANTS.MAX_REVIEW_NOTE_LEN) ||
    'UTR could not be verified.';

  if (useCloud && db && auth?.currentUser) {
    const adminUid = auth.currentUser.uid;
    const paymentRef = doc(db, PREMIUM_PAYMENTS_COLLECTION, payment.id);

    try {
      await runTransaction(db, async (tx) => {
        const paySnap = await tx.get(paymentRef);
        if (!paySnap.exists()) {
          throw new Error('Payment request record no longer exists.');
        }
        const payData = paySnap.data();
        if (payData.status !== 'pending') {
          throw new Error(
            `Cannot reject: payment ${payment.utr} was already ${String(payData.status)}.`
          );
        }

        tx.update(paymentRef, {
          status: 'rejected',
          reviewedBy: adminUid,
          reviewNote: cleanNote,
          reviewedAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      });
      return;
    } catch (error) {
      if (
        error instanceof Error &&
        (error.message.includes('Cannot reject') ||
          error.message.includes('no longer exists'))
      ) {
        throw error;
      }
      handleFirestoreError(
        error,
        OperationType.UPDATE,
        `${PREMIUM_PAYMENTS_COLLECTION}/${payment.id}`
      );
    }
  }

  const all = loadLocalPremiumPayments();
  const target = all.find((p) => p.id === payment.id);
  if (!target || target.status !== 'pending') {
    throw new Error(`Cannot reject: payment ${payment.utr} has already been processed.`);
  }
  const nowIso = new Date().toISOString();
  const updated = all.map((item) =>
    item.id === payment.id
      ? {
          ...item,
          status: 'rejected' as const,
          reviewedBy: 'local-admin',
          reviewNote: cleanNote,
          reviewedAt: nowIso,
          updatedAt: nowIso,
        }
      : item
  );
  saveLocalPremiumPayments(updated);
}
