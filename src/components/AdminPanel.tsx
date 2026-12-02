import React, { useState } from 'react';
import { User } from 'firebase/auth';
import {
  AlertCircle,
  Check,
  CheckCircle2,
  Clock,
  Cloud,
  Copy,
  CreditCard,
  Database,
  HardDrive,
  Lock,
  LogIn,
  LogOut,
  Pencil,
  Plus,
  RotateCcw,
  ShieldCheck,
  Trash2,
  Upload,
  XCircle,
} from 'lucide-react';
import {
  DEFAULT_BRAZILIAN_RAM_PRESETS,
  validatePresetInput,
  validateRamPresetInput,
} from '../data/defaultPresets';
import {
  parseBulkSmartphoneImport,
  SMARTPHONE_BRANDS,
} from '../data/smartphoneDatabase';
import {
  isFirebaseConfigured,
  signInWithGoogleAccount,
  signOutUser,
} from '../lib/firebase';
import {
  approveMissingDeviceRequest,
  approvePremiumPayment,
  deleteCloudPreset,
  deleteCloudSmartphoneModel,
  deleteLocalCustomPhone,
  deleteLocalPreset,
  rejectPremiumPayment,
  removeLocalMissingRequest,
  resetLocalPresetsToDefaults,
  resetLocalRamPresets,
  saveCloudPreset,
  saveCloudRamPreset,
  saveCloudSmartphoneModel,
  seedCloudDefaultPresets,
  seedCloudRamPresets,
  upsertLocalCustomPhone,
  upsertLocalPreset,
  upsertLocalRamPreset,
} from '../services/presetStorage';
import {
  DevicePreset,
  DevicePresetInput,
  MissingDeviceRequest,
  PRESET_LIMITS,
  PaymentStatus,
  PremiumPaymentRequest,
  RAM_OPTIONS,
  RamOption,
  RamPreset,
  RamPresetInput,
  SensitivityFeedback,
  SmartphoneModel,
  StorageBackendMode,
} from '../types/preset';

interface AdminPanelProps {
  mode: StorageBackendMode;
  onModeChange: (mode: StorageBackendMode) => void;
  presets: DevicePreset[];
  isCloudSeeded: boolean;
  ramPresets: RamPreset[];
  isRamCloudSeeded: boolean;
  customPhones: SmartphoneModel[];
  missingRequests: MissingDeviceRequest[];
  feedbackList: SensitivityFeedback[];
  paymentRequests: PremiumPaymentRequest[];
  authReady: boolean;
  currentUser: User | null;
  isVerifiedAdmin: boolean;
  onLocalPresetsChange: (presets: DevicePreset[]) => void;
  onLocalRamPresetsChange: (ramPresets: RamPreset[]) => void;
  onLocalCustomPhonesChange: (models: SmartphoneModel[]) => void;
  onMissingRequestsRefresh: () => void;
  onPaymentRequestsRefresh: () => void;
}

type AdminTab = 'ram-presets' | 'premium-payments' | 'catalog-requests' | 'device-presets';

const EMPTY_FORM: DevicePresetInput = {
  deviceName: '',
  ram: '8GB',
  general: 183,
  redDot: 0,
  scope2x: 187,
  scope4x: 185,
  sniperScope: 195,
  freeLook: 192,
  dpi: 520,
  fireButton: 33,
  notes: '',
};

const EMPTY_RAM_FORM: RamPresetInput = {
  ram: '8GB',
  enabled: true,
  dpi: 520,
  fireButton: 33,
  general: 183,
  redDot: 0,
  scope2x: 187,
  scope4x: 185,
  sniperScope: 195,
  freeLook: 192,
  label: 'BRAZILIAN SENSITIVITY · 8GB RAM',
};

export function AdminPanel({
  mode,
  onModeChange,
  presets,
  isCloudSeeded,
  ramPresets,
  isRamCloudSeeded,
  customPhones,
  missingRequests,
  feedbackList,
  paymentRequests,
  authReady,
  currentUser,
  isVerifiedAdmin,
  onLocalPresetsChange,
  onLocalRamPresetsChange,
  onLocalCustomPhonesChange,
  onMissingRequestsRefresh,
  onPaymentRequestsRefresh,
}: AdminPanelProps) {
  const firebaseReady = isFirebaseConfigured();
  const [activeTab, setActiveTab] = useState<AdminTab>('ram-presets');
  const [paymentFilter, setPaymentFilter] = useState<'all' | PaymentStatus>('all');
  const [reviewNotes, setReviewNotes] = useState<Record<string, string>>({});
  const [copiedUtrId, setCopiedUtrId] = useState<string | null>(null);

  const [form, setForm] = useState<DevicePresetInput>(EMPTY_FORM);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const [ramForm, setRamForm] = useState<RamPresetInput>(EMPTY_RAM_FORM);

  const [newBrand, setNewBrand] = useState<string>('Realme');
  const [newModel, setNewModel] = useState<string>('');
  const [newRamOptions, setNewRamOptions] = useState<RamOption[]>(['8GB']);
  const [bulkImportText, setBulkImportText] = useState<string>('');

  const [busy, setBusy] = useState(false);
  const [authBusy, setAuthBusy] = useState(false);
  const [feedback, setFeedback] = useState<{
    type: 'success' | 'error';
    message: string;
  } | null>(null);

  const canWrite =
    mode === 'local' || (mode === 'firebase' && Boolean(currentUser) && isVerifiedAdmin);
  const pendingPaymentsCount = paymentRequests.filter((p) => p.status === 'pending').length;
  const filteredPayments =
    paymentFilter === 'all'
      ? paymentRequests
      : paymentRequests.filter((p) => p.status === paymentFilter);

  const handleNumberField = (
    field: keyof Omit<DevicePresetInput, 'deviceName' | 'ram' | 'notes'>,
    rawValue: string
  ) => {
    const parsed = rawValue === '' ? 0 : parseInt(rawValue, 10);
    setForm((prev) => ({
      ...prev,
      [field]: Number.isNaN(parsed) ? 0 : parsed,
    }));
  };

  const handleRamNumberField = (
    field: keyof Omit<RamPresetInput, 'ram' | 'enabled' | 'label'>,
    rawValue: string
  ) => {
    const parsed = rawValue === '' ? 0 : parseInt(rawValue, 10);
    setRamForm((prev) => ({
      ...prev,
      [field]: Number.isNaN(parsed) ? 0 : parsed,
    }));
  };

  const handleGoogleSignIn = async () => {
    setAuthBusy(true);
    setFeedback(null);
    try {
      await signInWithGoogleAccount();
    } catch (error) {
      setFeedback({
        type: 'error',
        message:
          error instanceof Error ? error.message : 'Unable to complete Google sign-in.',
      });
    } finally {
      setAuthBusy(false);
    }
  };

  const handleSignOut = async () => {
    setAuthBusy(true);
    setFeedback(null);
    try {
      await signOutUser();
    } finally {
      setAuthBusy(false);
    }
  };

  const handleSelectRamToEdit = (ram: RamOption) => {
    setFeedback(null);
    const existing =
      ramPresets.find((p) => p.ram === ram) ||
      DEFAULT_BRAZILIAN_RAM_PRESETS.find((p) => p.ram === ram);
    if (existing) {
      setRamForm({
        ram: existing.ram,
        enabled: existing.enabled,
        dpi: existing.dpi,
        fireButton: existing.fireButton,
        general: existing.general,
        redDot: existing.redDot,
        scope2x: existing.scope2x,
        scope4x: existing.scope4x,
        sniperScope: existing.sniperScope,
        freeLook: existing.freeLook,
        label: existing.label || `BRAZILIAN SENSITIVITY · ${ram} RAM`,
      });
    } else {
      setRamForm({
        ram,
        enabled: true,
        dpi: 440,
        fireButton: 43,
        general: 190,
        redDot: 0,
        scope2x: 187,
        scope4x: 185,
        sniperScope: 195,
        freeLook: 192,
        label: `BRAZILIAN SENSITIVITY · ${ram} RAM`,
      });
    }
  };

  const handleSaveRamPreset = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    if (!canWrite) {
      setFeedback({
        type: 'error',
        message:
          'Sign in as verified Admin or switch to Local Demo Mode to edit RAM presets.',
      });
      return;
    }

    const errors = validateRamPresetInput(ramForm);
    if (errors.length > 0) {
      setFeedback({ type: 'error', message: errors[0] });
      return;
    }

    setBusy(true);
    try {
      if (mode === 'local') {
        const updated = upsertLocalRamPreset(ramForm);
        onLocalRamPresetsChange(updated);
        setFeedback({
          type: 'success',
          message: `Saved ${ramForm.ram} Brazilian Sensitivity preset to Local Demo Storage.`,
        });
      } else {
        const existsInCloud =
          isRamCloudSeeded && ramPresets.some((p) => p.ram === ramForm.ram);
        await saveCloudRamPreset(ramForm, existsInCloud);
        setFeedback({
          type: 'success',
          message: `Saved ${ramForm.ram} Brazilian Sensitivity preset to Firebase Firestore.`,
        });
      }
    } catch (error) {
      setFeedback({
        type: 'error',
        message: error instanceof Error ? error.message : 'Failed to save RAM preset.',
      });
    } finally {
      setBusy(false);
    }
  };

  const handleSeedCloudRamDefaults = async () => {
    setBusy(true);
    setFeedback(null);
    try {
      const existingCloudRams = isRamCloudSeeded ? ramPresets.map((p) => p.ram) : [];
      await seedCloudRamPresets(existingCloudRams);
      setFeedback({
        type: 'success',
        message: 'Saved all 4 Brazilian RAM presets (2GB, 4GB, 8GB, 12GB) to Firebase Firestore.',
      });
    } catch (error) {
      setFeedback({
        type: 'error',
        message: error instanceof Error ? error.message : 'Failed to seed RAM presets.',
      });
    } finally {
      setBusy(false);
    }
  };

  const handleResetLocalRam = () => {
    const seeded = resetLocalRamPresets();
    onLocalRamPresetsChange(seeded);
    setRamForm(EMPTY_RAM_FORM);
    setFeedback({
      type: 'success',
      message: 'Reset Local RAM presets to default Brazilian Sensitivity values.',
    });
  };

  const toggleNewModelRam = (ram: RamOption) => {
    setNewRamOptions((prev) =>
      prev.includes(ram)
        ? prev.length > 1
          ? prev.filter((r) => r !== ram)
          : prev
        : [...prev, ram]
    );
  };

  const handleAddSmartphoneModel = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    if (!canWrite) {
      setFeedback({
        type: 'error',
        message: 'Sign in as verified Admin or switch to Local Demo Mode to add phones.',
      });
      return;
    }
    if (newModel.trim().length < 2) {
      setFeedback({ type: 'error', message: 'Enter at least 2 characters for the phone model.' });
      return;
    }

    setBusy(true);
    try {
      if (mode === 'local') {
        const updated = upsertLocalCustomPhone({
          brand: newBrand,
          model: newModel.trim(),
          ramOptions: newRamOptions,
        });
        onLocalCustomPhonesChange(updated);
      } else {
        await saveCloudSmartphoneModel({
          brand: newBrand,
          model: newModel.trim(),
          ramOptions: newRamOptions,
        });
      }
      setFeedback({
        type: 'success',
        message: `Added "${newModel.trim()}" (${newBrand}) to the smartphone catalog.`,
      });
      setNewModel('');
    } catch (error) {
      setFeedback({
        type: 'error',
        message: error instanceof Error ? error.message : 'Failed to add smartphone model.',
      });
    } finally {
      setBusy(false);
    }
  };

  const handleBulkImport = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    if (!canWrite) {
      setFeedback({
        type: 'error',
        message: 'Sign in as verified Admin or switch to Local Demo Mode to import models.',
      });
      return;
    }

    setBusy(true);
    try {
      const items = parseBulkSmartphoneImport(bulkImportText);
      if (mode === 'local') {
        let updated = customPhones;
        for (const item of items) {
          updated = upsertLocalCustomPhone(item);
        }
        onLocalCustomPhonesChange(updated);
      } else {
        for (const item of items) {
          await saveCloudSmartphoneModel(item);
        }
      }
      setBulkImportText('');
      setFeedback({
        type: 'success',
        message: `Imported ${items.length} smartphone model(s) into the database.`,
      });
    } catch (error) {
      setFeedback({
        type: 'error',
        message: error instanceof Error ? error.message : 'Failed to import devices.',
      });
    } finally {
      setBusy(false);
    }
  };

  const handleDeleteCustomPhone = async (model: SmartphoneModel) => {
    if (!canWrite) return;
    setBusy(true);
    try {
      if (mode === 'local') {
        onLocalCustomPhonesChange(deleteLocalCustomPhone(model.id));
      } else {
        await deleteCloudSmartphoneModel(model.id);
      }
      setFeedback({
        type: 'success',
        message: `Removed "${model.model}" from custom smartphone catalog.`,
      });
    } catch (error) {
      setFeedback({
        type: 'error',
        message: error instanceof Error ? error.message : 'Failed to delete model.',
      });
    } finally {
      setBusy(false);
    }
  };

  const handleApproveRequest = async (req: MissingDeviceRequest) => {
    if (!canWrite) return;
    setBusy(true);
    setFeedback(null);
    try {
      await approveMissingDeviceRequest(req, mode === 'firebase');
      if (mode === 'local') {
        onLocalCustomPhonesChange(
          upsertLocalCustomPhone({
            brand: req.brand,
            model: req.model,
            ramOptions: [req.ram],
          })
        );
      }
      onMissingRequestsRefresh();
      setFeedback({
        type: 'success',
        message: `Added "${req.model}" (${req.brand} · ${req.ram}) to the smartphone catalog.`,
      });
    } catch (error) {
      setFeedback({
        type: 'error',
        message: error instanceof Error ? error.message : 'Failed to approve request.',
      });
    } finally {
      setBusy(false);
    }
  };

  const handleEditClick = (preset: DevicePreset) => {
    setEditingId(preset.id);
    setConfirmDeleteId(null);
    setFeedback(null);
    setForm({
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
      notes: preset.notes || '',
    });
  };

  const handleCancelEdit = () => {
    setEditingId(null);
    setForm(EMPTY_FORM);
    setFeedback(null);
  };

  const handleSubmitLegacyDevice = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);

    if (!canWrite) {
      setFeedback({
        type: 'error',
        message:
          'Sign in with an authorized admin Google account or switch to Local Demo Mode to test edits.',
      });
      return;
    }

    const errors = validatePresetInput(form);
    if (errors.length > 0) {
      setFeedback({ type: 'error', message: errors[0] });
      return;
    }

    setBusy(true);
    try {
      if (mode === 'local') {
        const updated = upsertLocalPreset(form, editingId || undefined);
        onLocalPresetsChange(updated);
        setFeedback({
          type: 'success',
          message: editingId
            ? `Updated "${form.deviceName.trim()}" in Local Demo Storage.`
            : `Added "${form.deviceName.trim()}" to Local Demo Storage.`,
        });
      } else {
        await saveCloudPreset(form, editingId || undefined);
        setFeedback({
          type: 'success',
          message: editingId
            ? `Updated "${form.deviceName.trim()}" in Firebase Firestore.`
            : `Saved "${form.deviceName.trim()}" to Firebase Firestore.`,
        });
      }
      setEditingId(null);
      setForm(EMPTY_FORM);
    } catch (error) {
      setFeedback({
        type: 'error',
        message: error instanceof Error ? error.message : 'Failed to save preset.',
      });
    } finally {
      setBusy(false);
    }
  };

  const handleDeleteLegacy = async (preset: DevicePreset) => {
    setFeedback(null);
    if (!canWrite) {
      setFeedback({
        type: 'error',
        message: 'Authorization required to delete presets.',
      });
      return;
    }

    setBusy(true);
    try {
      if (mode === 'local') {
        const updated = deleteLocalPreset(preset.id);
        onLocalPresetsChange(updated);
        setFeedback({
          type: 'success',
          message: `Deleted "${preset.deviceName} (${preset.ram})" from Local Demo Storage.`,
        });
      } else {
        await deleteCloudPreset(preset.id);
        setFeedback({
          type: 'success',
          message: `Deleted "${preset.deviceName} (${preset.ram})" from Firebase Firestore.`,
        });
      }
      if (editingId === preset.id) {
        setEditingId(null);
        setForm(EMPTY_FORM);
      }
      setConfirmDeleteId(null);
    } catch (error) {
      setFeedback({
        type: 'error',
        message: error instanceof Error ? error.message : 'Failed to delete preset.',
      });
    } finally {
      setBusy(false);
    }
  };

  const handleSeedCloudDefaults = async () => {
    setBusy(true);
    setFeedback(null);
    try {
      await seedCloudDefaultPresets();
      setFeedback({
        type: 'success',
        message: 'Seeded default Realme C75 and Realme C67 presets into Firebase Firestore.',
      });
    } catch (error) {
      setFeedback({
        type: 'error',
        message: error instanceof Error ? error.message : 'Failed to seed cloud defaults.',
      });
    } finally {
      setBusy(false);
    }
  };

  const handleResetLocal = () => {
    const seeded = resetLocalPresetsToDefaults();
    onLocalPresetsChange(seeded);
    setEditingId(null);
    setForm(EMPTY_FORM);
    setFeedback({
      type: 'success',
      message: 'Local Demo Storage reset to default presets.',
    });
  };

  const handleApprovePayment = async (payment: PremiumPaymentRequest) => {
    if (!canWrite || busy) return;
    setBusy(true);
    setFeedback(null);
    try {
      await approvePremiumPayment(
        payment,
        mode === 'firebase',
        reviewNotes[payment.id]
      );
      onPaymentRequestsRefresh();
      setFeedback({
        type: 'success',
        message: `Approved UTR ${payment.utr} for ${payment.userEmail}. Premium access unlocked.`,
      });
    } catch (error) {
      setFeedback({
        type: 'error',
        message:
          error instanceof Error ? error.message : 'Failed to approve payment request.',
      });
    } finally {
      setBusy(false);
    }
  };

  const handleRejectPayment = async (payment: PremiumPaymentRequest) => {
    if (!canWrite || busy) return;
    setBusy(true);
    setFeedback(null);
    try {
      await rejectPremiumPayment(
        payment,
        mode === 'firebase',
        reviewNotes[payment.id]
      );
      onPaymentRequestsRefresh();
      setFeedback({
        type: 'success',
        message: `Rejected UTR ${payment.utr} for ${payment.userEmail}. Premium remains locked.`,
      });
    } catch (error) {
      setFeedback({
        type: 'error',
        message:
          error instanceof Error ? error.message : 'Failed to reject payment request.',
      });
    } finally {
      setBusy(false);
    }
  };

  const handleCopyUtr = async (payment: PremiumPaymentRequest) => {
    try {
      await navigator.clipboard.writeText(payment.utr);
      setCopiedUtrId(payment.id);
      window.setTimeout(() => setCopiedUtrId(null), 1800);
    } catch {
      setCopiedUtrId(null);
    }
  };

  return (
    <section id="admin" className="relative py-14 lg:py-20 bg-[#03050c] overflow-hidden">
      <div className="relative max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-10">
        {/* Section Header + Storage Mode Switch */}
        <div className="relative flex flex-col lg:flex-row lg:items-center justify-between gap-6 pb-6 border-b border-indigo-400/20">
          <div className="space-y-2">
            <h2 className="font-display text-3xl sm:text-4xl font-bold tracking-wide silver-text-gradient">
              Admin Preset &amp; Payment Manager
            </h2>
            <p className="text-sm text-slate-300 max-w-2xl">
              Approve or reject QR UPI payments, edit the 4 Brazilian Sensitivity RAM
              presets, import or manage smartphone catalog additions, and review player
              feedback.
            </p>
          </div>

          <div
            role="group"
            aria-label="Database storage mode"
            className="inline-flex items-center p-1 rounded-xl bg-[#091026] border border-indigo-400/25 self-start lg:self-auto"
          >
            <button
              type="button"
              disabled={!firebaseReady}
              onClick={() => {
                onModeChange('firebase');
                setFeedback(null);
              }}
              className={`min-h-[40px] px-3.5 py-2 rounded-lg text-xs font-semibold inline-flex items-center gap-2 transition-colors cursor-pointer whitespace-nowrap shrink-0 disabled:opacity-40 disabled:cursor-not-allowed ${
                mode === 'firebase'
                  ? 'bg-gradient-to-r from-violet-600 to-indigo-600 text-white'
                  : 'text-slate-300 hover:text-white'
              }`}
            >
              <Cloud className="w-4 h-4" />
              <span>Firebase Cloud</span>
            </button>
            <button
              type="button"
              onClick={() => {
                onModeChange('local');
                setFeedback(null);
              }}
              className={`min-h-[40px] px-3.5 py-2 rounded-lg text-xs font-semibold inline-flex items-center gap-2 transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                mode === 'local'
                  ? 'bg-gradient-to-r from-violet-600 to-indigo-600 text-white'
                  : 'text-slate-300 hover:text-white'
              }`}
            >
              <HardDrive className="w-4 h-4" />
              <span>Local Demo (localStorage)</span>
            </button>
          </div>
        </div>

        {/* Auth & Backend Status Banner */}
        {mode === 'firebase' ? (
          <div className="relative glass-card rounded-2xl p-5 sm:p-6 flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div className="flex items-start gap-3.5">
              <div className="w-10 h-10 rounded-xl bg-violet-600/20 border border-cyan-400/35 flex items-center justify-center text-cyan-300 shrink-0">
                {isVerifiedAdmin ? (
                  <ShieldCheck className="w-5 h-5 text-cyan-300" />
                ) : (
                  <Lock className="w-5 h-5 text-violet-300" />
                )}
              </div>
              <div className="space-y-1">
                {!authReady ? (
                  <p className="text-sm text-slate-300">Checking Firebase authentication state...</p>
                ) : !currentUser ? (
                  <>
                    <h3 className="text-sm font-semibold text-white">
                      Admin Sign-In Required for Cloud Database Writes
                    </h3>
                    <p className="text-xs sm:text-sm text-slate-300">
                      Sign in with the project&apos;s authorized Google account to manage
                      cloud presets, or use Local Demo Mode.
                    </p>
                  </>
                ) : isVerifiedAdmin ? (
                  <>
                    <h3 className="text-sm font-semibold text-cyan-300">
                      Verified Admin Session Active
                    </h3>
                    <p className="text-xs sm:text-sm text-slate-300">
                      Signed in as {currentUser.email || currentUser.displayName}. Cloud
                      Firestore writes are enabled.
                    </p>
                  </>
                ) : (
                  <>
                    <h3 className="text-sm font-semibold text-amber-300">
                      Signed In as Standard User (Read-Only in Cloud Mode)
                    </h3>
                    <p className="text-xs sm:text-sm text-slate-300">
                      Account {currentUser.email} is not in the Firestore admin allowlist.
                      Use{' '}
                      <button
                        type="button"
                        onClick={() => onModeChange('local')}
                        className="text-cyan-300 hover:text-cyan-200 underline cursor-pointer"
                      >
                        Local Demo Mode
                      </button>{' '}
                      to test CRUD locally.
                    </p>
                  </>
                )}
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-3 shrink-0">
              {currentUser && isVerifiedAdmin && !isRamCloudSeeded && (
                <button
                  type="button"
                  disabled={busy}
                  onClick={handleSeedCloudRamDefaults}
                  className="min-h-[44px] px-4 py-2 rounded-xl bg-[#050918] hover:bg-violet-600/25 border border-cyan-400/40 text-xs font-semibold text-cyan-300 cursor-pointer whitespace-nowrap shrink-0"
                >
                  Save 4 RAM Presets to Cloud
                </button>
              )}
              {currentUser ? (
                <button
                  type="button"
                  disabled={authBusy}
                  onClick={handleSignOut}
                  className="min-h-[44px] px-4 py-2 rounded-xl bg-[#050918] hover:bg-indigo-950/70 border border-indigo-400/30 text-xs sm:text-sm font-semibold text-slate-200 inline-flex items-center gap-2 cursor-pointer whitespace-nowrap shrink-0"
                >
                  <LogOut className="w-4 h-4" />
                  <span>Sign Out</span>
                </button>
              ) : (
                <button
                  type="button"
                  disabled={authBusy || !firebaseReady}
                  onClick={handleGoogleSignIn}
                  className="min-h-[44px] px-4 py-2.5 rounded-xl text-white text-xs sm:text-sm font-semibold glow-purple-btn inline-flex items-center gap-2 cursor-pointer whitespace-nowrap shrink-0"
                >
                  <LogIn className="w-4 h-4" />
                  <span>{authBusy ? 'Signing In...' : 'Sign In with Google'}</span>
                </button>
              )}
            </div>
          </div>
        ) : (
          <div className="relative glass-card rounded-2xl p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-start gap-3.5">
              <div className="w-10 h-10 rounded-xl bg-violet-600/20 border border-cyan-400/35 flex items-center justify-center text-cyan-300 shrink-0">
                <Database className="w-5 h-5" />
              </div>
              <div className="space-y-1">
                <h3 className="text-sm font-semibold text-white">
                  Local Demo Mode Active (Browser localStorage)
                </h3>
                <p className="text-xs sm:text-sm text-slate-300">
                  Changes persist locally in your browser&apos;s{' '}
                  <code className="font-mono text-cyan-200">localStorage</code> without
                  modifying the live Firestore database.
                </p>
              </div>
            </div>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={handleResetLocalRam}
                className="min-h-[40px] px-3.5 py-2 rounded-xl bg-[#050918] hover:bg-indigo-950/70 border border-indigo-400/30 text-xs font-semibold text-slate-200 inline-flex items-center gap-2 cursor-pointer whitespace-nowrap shrink-0"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Reset RAM Presets</span>
              </button>
              <button
                type="button"
                onClick={handleResetLocal}
                className="min-h-[40px] px-3.5 py-2 rounded-xl bg-[#050918] hover:bg-indigo-950/70 border border-indigo-400/30 text-xs font-semibold text-slate-200 inline-flex items-center gap-2 cursor-pointer whitespace-nowrap shrink-0"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Reset Legacy Presets</span>
              </button>
            </div>
          </div>
        )}

        {/* Admin Section Tabs */}
        <div
          role="tablist"
          aria-label="Admin management sections"
          className="flex flex-wrap items-center gap-2"
        >
          {(
            [
              ['ram-presets', 'Brazilian RAM Presets (2/4/8/12GB)'],
              ['premium-payments', `Premium QR Payments (${pendingPaymentsCount} pending)`],
              ['catalog-requests', `Smartphone Catalog & Import (${missingRequests.length})`],
              ['device-presets', 'Saved Device Records'],
            ] as const
          ).map(([tabKey, label]) => (
            <button
              key={tabKey}
              type="button"
              role="tab"
              aria-selected={activeTab === tabKey}
              onClick={() => {
                setActiveTab(tabKey);
                setFeedback(null);
              }}
              className={`min-h-[42px] px-4 py-2 rounded-xl text-xs sm:text-sm font-semibold border transition-colors cursor-pointer whitespace-nowrap shrink-0 inline-flex items-center gap-2 ${
                activeTab === tabKey
                  ? 'bg-gradient-to-r from-violet-600 to-indigo-600 border-cyan-400/50 text-white'
                  : 'bg-[#091026] border-indigo-400/20 text-slate-300 hover:border-cyan-400/45 hover:text-white'
              }`}
            >
              <span>{label}</span>
            </button>
          ))}
        </div>

        {/* Feedback Alert */}
        {feedback && (
          <div
            role="status"
            className={`rounded-xl px-4 py-3 border flex items-center gap-3 text-sm ${
              feedback.type === 'success'
                ? 'bg-cyan-950/35 border-cyan-400/45 text-cyan-100'
                : 'bg-amber-950/40 border-amber-500/50 text-amber-200'
            }`}
          >
            {feedback.type === 'success' ? (
              <CheckCircle2 className="w-5 h-5 text-cyan-300 shrink-0" />
            ) : (
              <AlertCircle className="w-5 h-5 text-amber-300 shrink-0" />
            )}
            <span>{feedback.message}</span>
          </div>
        )}

        {/* TAB 0: PREMIUM QR PAYMENTS VERIFICATION QUEUE */}
        {activeTab === 'premium-payments' && (
          <div className="relative glass-card rounded-2xl overflow-hidden">
            <div className="px-6 py-4 border-b border-indigo-400/15 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="space-y-1">
                <h3 className="font-display text-2xl font-bold text-white flex items-center gap-2">
                  <CreditCard className="w-5 h-5 text-cyan-300" />
                  <span>Premium QR Payment Verification Queue</span>
                </h3>
                <p className="text-xs text-slate-300">
                  Manually verify UTR references received on{' '}
                  <code className="font-mono text-cyan-300">9657828565@fam</code>. Approved
                  payments unlock VIP Premium once and cannot be duplicated.
                </p>
              </div>

              <div
                role="group"
                aria-label="Filter payment requests"
                className="flex flex-wrap items-center gap-1.5"
              >
                {(['all', 'pending', 'approved', 'rejected'] as const).map((statusKey) => (
                  <button
                    key={statusKey}
                    type="button"
                    onClick={() => setPaymentFilter(statusKey)}
                    className={`min-h-[36px] px-3 py-1 rounded-lg text-xs font-semibold capitalize border cursor-pointer whitespace-nowrap shrink-0 ${
                      paymentFilter === statusKey
                        ? 'bg-gradient-to-r from-violet-600 to-indigo-600 border-cyan-400/60 text-white'
                        : 'bg-[#050918] border-indigo-400/20 text-slate-300 hover:text-white'
                    }`}
                  >
                    {statusKey}
                  </button>
                ))}
              </div>
            </div>

            {!canWrite && mode === 'firebase' ? (
              <div className="p-8 text-center text-sm text-amber-200">
                Sign in with the verified Admin Google account to inspect and approve
                Premium QR payment requests.
              </div>
            ) : filteredPayments.length === 0 ? (
              <div className="p-8 text-center text-sm text-slate-400">
                No {paymentFilter === 'all' ? '' : `${paymentFilter} `}QR payment requests
                found.
              </div>
            ) : (
              <div className="divide-y divide-indigo-950/60">
                {filteredPayments.map((payment) => (
                  <div
                    key={payment.id}
                    className="relative p-5 sm:p-6 flex flex-col lg:flex-row lg:items-center justify-between gap-4 hover:bg-violet-600/5 transition-colors"
                  >
                    <div className="space-y-1.5 min-w-0">
                      <div className="flex flex-wrap items-center gap-2.5">
                        <span className="font-mono text-base font-bold text-white tracking-wide">
                          UTR: {payment.utr}
                        </span>
                        <button
                          type="button"
                          onClick={() => handleCopyUtr(payment)}
                          className="min-h-[28px] px-2 py-0.5 rounded-md bg-[#050918] border border-indigo-400/25 text-[11px] font-medium text-cyan-300 hover:text-white inline-flex items-center gap-1 cursor-pointer"
                        >
                          {copiedUtrId === payment.id ? (
                            <Check className="w-3 h-3" />
                          ) : (
                            <Copy className="w-3 h-3" />
                          )}
                          <span>{copiedUtrId === payment.id ? 'Copied' : 'Copy UTR'}</span>
                        </button>
                        <span
                          className={`text-xs font-bold inline-flex items-center gap-1 ${
                            payment.status === 'pending'
                              ? 'text-amber-300'
                              : payment.status === 'approved'
                                ? 'text-cyan-300'
                                : 'text-rose-300'
                          }`}
                        >
                          {payment.status === 'pending' ? (
                            <>
                              <Clock className="w-3.5 h-3.5" />
                              <span>Pending Verification</span>
                            </>
                          ) : payment.status === 'approved' ? (
                            <>
                              <CheckCircle2 className="w-3.5 h-3.5" />
                              <span>Approved · Premium Unlocked</span>
                            </>
                          ) : (
                            <>
                              <XCircle className="w-3.5 h-3.5" />
                              <span>Rejected</span>
                            </>
                          )}
                        </span>
                      </div>

                      <p className="text-xs sm:text-sm text-slate-300 truncate">
                        {payment.userName} ·{' '}
                        <span className="text-cyan-200">{payment.userEmail}</span>
                      </p>
                      <p className="text-[11px] font-mono text-slate-400">
                        UPI: {payment.upiId}
                        {payment.createdAt
                          ? ` · Submitted ${new Date(payment.createdAt).toLocaleString()}`
                          : ''}
                      </p>
                      {payment.reviewNote && (
                        <p className="text-xs text-slate-300">
                          Admin Note: {payment.reviewNote}
                        </p>
                      )}
                    </div>

                    {payment.status === 'pending' ? (
                      <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5 shrink-0">
                        <input
                          type="text"
                          maxLength={200}
                          aria-label={`Review note for UTR ${payment.utr}`}
                          value={reviewNotes[payment.id] || ''}
                          onChange={(e) =>
                            setReviewNotes((prev) => ({
                              ...prev,
                              [payment.id]: e.target.value,
                            }))
                          }
                          placeholder="Optional note (e.g. Verified in Fam)"
                          className="min-h-[40px] px-3 py-1.5 rounded-lg bg-[#050918] border border-indigo-400/25 text-xs text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-cyan-400"
                        />
                        <button
                          type="button"
                          disabled={busy || !canWrite}
                          onClick={() => handleApprovePayment(payment)}
                          className="min-h-[40px] px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-40 text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
                        >
                          <CheckCircle2 className="w-4 h-4" />
                          <span>Approve</span>
                        </button>
                        <button
                          type="button"
                          disabled={busy || !canWrite}
                          onClick={() => handleRejectPayment(payment)}
                          className="min-h-[40px] px-4 py-2 rounded-xl bg-rose-700/80 hover:bg-rose-600 disabled:opacity-40 text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
                        >
                          <XCircle className="w-4 h-4" />
                          <span>Reject</span>
                        </button>
                      </div>
                    ) : (
                      <div className="text-xs font-mono text-slate-400 shrink-0">
                        {payment.status === 'approved'
                          ? 'Locked (Approved Once)'
                          : 'Locked (Rejected)'}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* TAB 1: BRAZILIAN RAM PRESETS EDITOR */}
        {activeTab === 'ram-presets' && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
            <form
              onSubmit={handleSaveRamPreset}
              className="relative lg:col-span-5 glass-card rounded-2xl p-6 space-y-5"
            >
              <div className="flex items-center justify-between gap-3 pb-3 border-b border-indigo-400/15">
                <h3 className="font-display text-2xl font-bold text-white">
                  Edit Brazilian RAM Preset
                </h3>
                <span className="text-xs font-mono text-cyan-300">{ramForm.ram}</span>
              </div>

              <div className="grid grid-cols-2 gap-4 items-end">
                <div>
                  <label
                    htmlFor="ram-tier-select"
                    className="block text-xs font-medium text-slate-300 mb-1.5"
                  >
                    RAM Tier
                  </label>
                  <select
                    id="ram-tier-select"
                    value={ramForm.ram}
                    onChange={(e) => handleSelectRamToEdit(e.target.value as RamOption)}
                    className="w-full min-h-[44px] px-3 py-2 rounded-xl bg-[#050918] border border-indigo-400/25 text-sm font-mono text-slate-100 focus:outline-none focus:border-cyan-400"
                  >
                    {RAM_OPTIONS.map((ram) => (
                      <option key={ram} value={ram}>
                        {ram}
                      </option>
                    ))}
                  </select>
                </div>

                <label className="min-h-[44px] px-3.5 py-2 rounded-xl bg-[#050918] border border-indigo-400/25 flex items-center justify-between cursor-pointer">
                  <span className="text-xs font-medium text-slate-200">Preset Active</span>
                  <input
                    type="checkbox"
                    checked={ramForm.enabled}
                    onChange={(e) =>
                      setRamForm((prev) => ({ ...prev, enabled: e.target.checked }))
                    }
                    className="w-4 h-4 accent-violet-500"
                  />
                </label>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                {(
                  [
                    ['dpi', 'DPI', 200, 1440],
                    ['fireButton', 'Fire Btn %', 10, 100],
                    ['general', 'General', 0, 200],
                    ['redDot', 'Red Dot', 0, 200],
                    ['scope2x', '2X Scope', 0, 200],
                    ['scope4x', '4X Scope', 0, 200],
                    ['sniperScope', 'Sniper', 0, 200],
                    ['freeLook', 'Free Look', 0, 200],
                  ] as const
                ).map(([field, label, min, max]) => (
                  <div key={field}>
                    <label
                      htmlFor={`ram-form-${field}`}
                      className="block text-xs font-medium text-slate-400 mb-1.5"
                    >
                      {label}
                    </label>
                    <input
                      id={`ram-form-${field}`}
                      type="number"
                      min={min}
                      max={max}
                      required
                      value={ramForm[field]}
                      onChange={(e) => handleRamNumberField(field, e.target.value)}
                      className="w-full min-h-[44px] px-3 py-2 rounded-xl bg-[#050918] border border-indigo-400/25 text-sm font-mono tabular-nums text-slate-100 focus:outline-none focus:border-cyan-400"
                    />
                  </div>
                ))}
              </div>

              <button
                type="submit"
                disabled={busy || !canWrite}
                className="w-full min-h-[48px] px-5 py-3 rounded-xl disabled:opacity-40 text-white font-semibold text-sm glow-purple-btn inline-flex items-center justify-center gap-2 cursor-pointer disabled:cursor-not-allowed whitespace-nowrap shrink-0"
              >
                <Check className="w-4 h-4" />
                <span>{busy ? 'Saving...' : `Save ${ramForm.ram} RAM Preset`}</span>
              </button>
            </form>

            <div className="relative lg:col-span-7 glass-card rounded-2xl overflow-hidden">
              <div className="px-6 py-4 border-b border-indigo-400/15 flex items-center justify-between gap-4">
                <h3 className="font-display text-2xl font-bold text-white">
                  Brazilian Sensitivity RAM Table
                </h3>
                <span className="text-xs text-slate-400 font-mono">
                  Applied to all matching devices
                </span>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-indigo-400/15 text-xs text-slate-400">
                      <th className="py-3 px-4 font-medium">RAM</th>
                      <th className="py-3 px-3 font-medium">Status</th>
                      <th className="py-3 px-3 font-medium text-right">DPI</th>
                      <th className="py-3 px-3 font-medium text-right">Fire</th>
                      <th className="py-3 px-3 font-medium text-right">Gen</th>
                      <th className="py-3 px-3 font-medium text-right">Red</th>
                      <th className="py-3 px-3 font-medium text-right">2X</th>
                      <th className="py-3 px-3 font-medium text-right">4X</th>
                      <th className="py-3 px-4 font-medium text-right">Edit</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-indigo-950/60 text-sm">
                    {ramPresets.map((preset) => (
                      <tr
                        key={preset.ram}
                        className="hover:bg-violet-600/10 transition-colors"
                      >
                        <td className="py-3 px-4 font-mono font-bold text-cyan-300">
                          {preset.ram}
                        </td>
                        <td className="py-3 px-3 text-xs">
                          <span
                            className={
                              preset.enabled ? 'text-emerald-400' : 'text-slate-500'
                            }
                          >
                            {preset.enabled ? 'Active' : 'Disabled'}
                          </span>
                        </td>
                        <td className="py-3 px-3 font-mono tabular-nums text-slate-100 text-right">
                          {preset.dpi}
                        </td>
                        <td className="py-3 px-3 font-mono tabular-nums text-slate-100 text-right">
                          {preset.fireButton}%
                        </td>
                        <td className="py-3 px-3 font-mono tabular-nums text-slate-200 text-right">
                          {preset.general}
                        </td>
                        <td className="py-3 px-3 font-mono tabular-nums text-slate-200 text-right">
                          {preset.redDot}
                        </td>
                        <td className="py-3 px-3 font-mono tabular-nums text-slate-200 text-right">
                          {preset.scope2x}
                        </td>
                        <td className="py-3 px-3 font-mono tabular-nums text-slate-200 text-right">
                          {preset.scope4x}
                        </td>
                        <td className="py-3 px-4 text-right">
                          <button
                            type="button"
                            onClick={() => handleSelectRamToEdit(preset.ram)}
                            className="min-h-[36px] px-3 py-1 rounded-lg bg-[#050918] hover:bg-violet-600/25 border border-indigo-400/25 text-xs font-semibold text-slate-200 cursor-pointer"
                          >
                            Edit
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}

        {/* TAB 2: SMARTPHONE CATALOG UPDATES, BULK IMPORT, MISSING REQUESTS & FEEDBACK */}
        {activeTab === 'catalog-requests' && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
            <div className="lg:col-span-5 space-y-6">
              {/* Single Model Add Form */}
              <form
                onSubmit={handleAddSmartphoneModel}
                className="relative glass-card rounded-2xl p-6 space-y-5"
              >
                <h3 className="font-display text-2xl font-bold text-white pb-3 border-b border-indigo-400/15">
                  Add Smartphone to Catalog
                </h3>

                <div>
                  <label
                    htmlFor="catalog-brand"
                    className="block text-xs font-medium text-slate-300 mb-1.5"
                  >
                    Brand
                  </label>
                  <select
                    id="catalog-brand"
                    value={newBrand}
                    onChange={(e) => setNewBrand(e.target.value)}
                    className="w-full min-h-[44px] px-3 py-2 rounded-xl bg-[#050918] border border-indigo-400/25 text-sm text-slate-100"
                  >
                    {SMARTPHONE_BRANDS.map((b) => (
                      <option key={b} value={b}>
                        {b}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label
                    htmlFor="catalog-model"
                    className="block text-xs font-medium text-slate-300 mb-1.5"
                  >
                    Exact Model Name
                  </label>
                  <input
                    id="catalog-model"
                    type="text"
                    required
                    maxLength={80}
                    value={newModel}
                    onChange={(e) => setNewModel(e.target.value)}
                    placeholder="e.g. POCO X7 Pro"
                    className="w-full min-h-[44px] px-3.5 py-2 rounded-xl bg-[#050918] border border-indigo-400/25 text-sm text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-cyan-400"
                  />
                </div>

                <div>
                  <span className="block text-xs font-medium text-slate-300 mb-2">
                    Available RAM Variants
                  </span>
                  <div className="flex flex-wrap gap-2">
                    {RAM_OPTIONS.map((ram) => {
                      const selected = newRamOptions.includes(ram);
                      return (
                        <button
                          key={ram}
                          type="button"
                          onClick={() => toggleNewModelRam(ram)}
                          className={`min-h-[38px] px-3 py-1.5 rounded-lg text-xs font-mono font-semibold border cursor-pointer ${
                            selected
                              ? 'bg-gradient-to-r from-violet-600 to-indigo-600 border-cyan-300 text-white'
                              : 'bg-[#050918] border-indigo-400/20 text-slate-400'
                          }`}
                        >
                          {ram}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={busy || !canWrite}
                  className="w-full min-h-[48px] px-5 py-3 rounded-xl disabled:opacity-40 text-white font-semibold text-sm glow-purple-btn inline-flex items-center justify-center gap-2 cursor-pointer disabled:cursor-not-allowed"
                >
                  <Plus className="w-4 h-4" />
                  <span>{busy ? 'Adding...' : 'Add Model to Worldwide Database'}</span>
                </button>

                {customPhones.length > 0 && (
                  <div className="pt-4 border-t border-indigo-400/15 space-y-2">
                    <p className="text-xs font-semibold text-slate-400">
                      Admin-Added Models ({customPhones.length})
                    </p>
                    <div className="max-h-40 overflow-y-auto divide-y divide-indigo-950/60">
                      {customPhones.map((m) => (
                        <div
                          key={m.id}
                          className="py-2 flex items-center justify-between gap-2 text-xs"
                        >
                          <span className="text-slate-200 truncate">
                            {m.model} ({m.brand}) · {m.ramOptions.join('/')}
                          </span>
                          <button
                            type="button"
                            disabled={!canWrite}
                            onClick={() => handleDeleteCustomPhone(m)}
                            aria-label={`Remove ${m.model}`}
                            className="text-cyan-300 hover:text-white cursor-pointer shrink-0"
                          >
                            Remove
                          </button>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </form>

              {/* Bulk JSON / CSV Database Import */}
              <form
                onSubmit={handleBulkImport}
                className="relative glass-card rounded-2xl p-6 space-y-4"
              >
                <div className="space-y-1">
                  <h3 className="font-display text-xl font-bold text-white">
                    Bulk Database Import (JSON or CSV)
                  </h3>
                  <p className="text-xs text-slate-400">
                    Paste lines as <code className="font-mono text-cyan-300">Brand, Model, 8GB/12GB</code> or a JSON array.
                  </p>
                </div>

                <textarea
                  rows={4}
                  value={bulkImportText}
                  onChange={(e) => setBulkImportText(e.target.value)}
                  placeholder={'POCO, POCO X7 Pro, 8GB/12GB\nVivo, Vivo X200 Pro, 12GB/16GB'}
                  className="w-full p-3 rounded-xl bg-[#050918] border border-indigo-400/25 text-xs font-mono text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-cyan-400"
                />

                <button
                  type="submit"
                  disabled={busy || !canWrite || !bulkImportText.trim()}
                  className="w-full min-h-[44px] px-4 py-2.5 rounded-xl bg-[#050918] hover:bg-violet-600/25 border border-cyan-400/40 disabled:opacity-40 text-cyan-200 text-xs sm:text-sm font-semibold inline-flex items-center justify-center gap-2 cursor-pointer disabled:cursor-not-allowed"
                >
                  <Upload className="w-4 h-4" />
                  <span>Import Smartphone Models</span>
                </button>
              </form>
            </div>

            {/* Missing Device Requests + Player Feedback */}
            <div className="lg:col-span-7 space-y-6">
              <div className="relative glass-card rounded-2xl overflow-hidden">
                <div className="px-6 py-4 border-b border-indigo-400/15 flex items-center justify-between">
                  <h3 className="font-display text-2xl font-bold text-white">
                    Missing Device Submissions ({missingRequests.length})
                  </h3>
                </div>
                {missingRequests.length === 0 ? (
                  <p className="p-6 text-sm text-slate-400">
                    No missing device requests submitted yet.
                  </p>
                ) : (
                  <div className="divide-y divide-indigo-950/60">
                    {missingRequests.map((req) => (
                      <div
                        key={req.id}
                        className="px-6 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                      >
                        <div>
                          <p className="text-sm font-semibold text-white">{req.model}</p>
                          <p className="text-xs text-slate-400 font-mono">
                            {req.brand} · {req.ram}
                          </p>
                        </div>
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            disabled={busy || !canWrite}
                            onClick={() => handleApproveRequest(req)}
                            className="min-h-[36px] px-3 py-1.5 rounded-lg bg-cyan-500/20 hover:bg-cyan-500/30 border border-cyan-400/50 text-cyan-200 text-xs font-semibold cursor-pointer disabled:opacity-40"
                          >
                            Approve &amp; Add
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              removeLocalMissingRequest(req.id);
                              onMissingRequestsRefresh();
                            }}
                            className="min-h-[36px] px-3 py-1.5 rounded-lg bg-[#050918] hover:bg-indigo-950/70 border border-indigo-400/25 text-slate-300 text-xs font-semibold cursor-pointer"
                          >
                            Dismiss
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="relative glass-card rounded-2xl overflow-hidden">
                <div className="px-6 py-4 border-b border-indigo-400/15">
                  <h3 className="font-display text-2xl font-bold text-white">
                    Player Sensitivity Feedback ({feedbackList.length})
                  </h3>
                </div>
                {feedbackList.length === 0 ? (
                  <p className="p-6 text-sm text-slate-400">
                    No player feedback submitted yet.
                  </p>
                ) : (
                  <div className="divide-y divide-indigo-950/60 max-h-72 overflow-y-auto">
                    {feedbackList.map((fb) => (
                      <div key={fb.id} className="px-6 py-3.5 space-y-1">
                        <div className="flex items-center justify-between gap-2 text-xs">
                          <span className="font-semibold text-white">
                            {fb.deviceModel} ({fb.ram})
                          </span>
                          <span className="font-mono text-cyan-300">{fb.rating}</span>
                        </div>
                        {fb.comment && (
                          <p className="text-xs text-slate-400">{fb.comment}</p>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>
        )}

        {/* TAB 3: LEGACY DEVICE PRESETS */}
        {activeTab === 'device-presets' && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
            <form
              onSubmit={handleSubmitLegacyDevice}
              className="relative lg:col-span-5 glass-card rounded-2xl p-6 space-y-5"
            >
              <div className="flex items-center justify-between gap-3 pb-3 border-b border-indigo-400/15">
                <h3 className="font-display text-2xl font-bold text-white">
                  {editingId ? 'Edit Device Record' : 'Add Device Record'}
                </h3>
                {editingId && (
                  <button
                    type="button"
                    onClick={handleCancelEdit}
                    className="text-xs font-semibold text-slate-400 hover:text-white cursor-pointer"
                  >
                    Cancel Edit
                  </button>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div className="sm:col-span-2">
                  <label
                    htmlFor="admin-device-name"
                    className="block text-xs font-medium text-slate-300 mb-1.5"
                  >
                    Device Name
                  </label>
                  <input
                    id="admin-device-name"
                    type="text"
                    required
                    maxLength={PRESET_LIMITS.MAX_DEVICE_NAME_LEN}
                    value={form.deviceName}
                    onChange={(e) =>
                      setForm((prev) => ({ ...prev, deviceName: e.target.value }))
                    }
                    placeholder="e.g. Realme C75"
                    className="w-full min-h-[44px] px-3.5 py-2 rounded-xl bg-[#050918] border border-indigo-400/25 text-sm text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-cyan-400"
                  />
                </div>

                <div>
                  <label
                    htmlFor="admin-ram"
                    className="block text-xs font-medium text-slate-300 mb-1.5"
                  >
                    RAM
                  </label>
                  <select
                    id="admin-ram"
                    value={form.ram}
                    onChange={(e) =>
                      setForm((prev) => ({ ...prev, ram: e.target.value as RamOption }))
                    }
                    className="w-full min-h-[44px] px-3 py-2 rounded-xl bg-[#050918] border border-indigo-400/25 text-sm font-mono text-slate-100 focus:outline-none focus:border-cyan-400"
                  >
                    {RAM_OPTIONS.map((ram) => (
                      <option key={ram} value={ram}>
                        {ram}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                {(
                  [
                    ['general', 'General', 0, 200],
                    ['redDot', 'Red Dot', 0, 200],
                    ['scope2x', '2X Scope', 0, 200],
                    ['scope4x', '4X Scope', 0, 200],
                    ['sniperScope', 'Sniper', 0, 200],
                    ['freeLook', 'Free Look', 0, 200],
                    ['dpi', 'DPI', 200, 1440],
                    ['fireButton', 'Fire Btn %', 10, 100],
                  ] as const
                ).map(([field, label, min, max]) => (
                  <div key={field}>
                    <label
                      htmlFor={`admin-${field}`}
                      className="block text-xs font-medium text-slate-400 mb-1.5"
                    >
                      {label}
                    </label>
                    <input
                      id={`admin-${field}`}
                      type="number"
                      min={min}
                      max={max}
                      required
                      value={form[field]}
                      onChange={(e) => handleNumberField(field, e.target.value)}
                      className="w-full min-h-[44px] px-3 py-2 rounded-xl bg-[#050918] border border-indigo-400/25 text-sm font-mono tabular-nums text-slate-100 focus:outline-none focus:border-cyan-400"
                    />
                  </div>
                ))}
              </div>

              <div>
                <label
                  htmlFor="admin-notes"
                  className="block text-xs font-medium text-slate-400 mb-1.5"
                >
                  Optional Tuning Note
                </label>
                <input
                  id="admin-notes"
                  type="text"
                  maxLength={PRESET_LIMITS.MAX_NOTES_LEN}
                  value={form.notes || ''}
                  onChange={(e) => setForm((prev) => ({ ...prev, notes: e.target.value }))}
                  placeholder="e.g. Smooth drag calibration"
                  className="w-full min-h-[44px] px-3.5 py-2 rounded-xl bg-[#050918] border border-indigo-400/25 text-sm text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-cyan-400"
                />
              </div>

              <button
                type="submit"
                disabled={busy || !canWrite}
                className="w-full min-h-[48px] px-5 py-3 rounded-xl disabled:opacity-40 text-white font-semibold text-sm glow-purple-btn inline-flex items-center justify-center gap-2 cursor-pointer disabled:cursor-not-allowed whitespace-nowrap shrink-0"
              >
                <Plus className="w-4 h-4" />
                <span>
                  {busy
                    ? 'Saving...'
                    : editingId
                      ? 'Update Device Record'
                      : 'Save Device Record'}
                </span>
              </button>

              {mode === 'firebase' && currentUser && isVerifiedAdmin && !isCloudSeeded && (
                <button
                  type="button"
                  disabled={busy}
                  onClick={handleSeedCloudDefaults}
                  className="w-full min-h-[40px] px-4 py-2 rounded-xl bg-[#050918] hover:bg-indigo-950/70 border border-indigo-400/25 text-xs font-semibold text-slate-200 cursor-pointer"
                >
                  Seed Default Device Records to Cloud
                </button>
              )}
            </form>

            <div className="relative lg:col-span-7 glass-card rounded-2xl overflow-hidden">
              <div className="px-6 py-4 border-b border-indigo-400/15 flex items-center justify-between gap-4">
                <h3 className="font-display text-2xl font-bold text-white">
                  Stored Device Records ({presets.length})
                </h3>
                <span className="text-xs text-slate-400 font-mono">
                  {mode === 'firebase' ? 'Cloud Sync' : 'Local Storage'}
                </span>
              </div>

              {presets.length === 0 ? (
                <div className="p-8 text-center text-sm text-slate-400">
                  No device records stored yet.
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="border-b border-indigo-400/15 text-xs text-slate-400">
                        <th className="py-3 px-4 font-medium">Device</th>
                        <th className="py-3 px-3 font-medium">RAM</th>
                        <th className="py-3 px-3 font-medium text-right">Gen</th>
                        <th className="py-3 px-3 font-medium text-right">Red</th>
                        <th className="py-3 px-3 font-medium text-right">2X</th>
                        <th className="py-3 px-3 font-medium text-right">4X</th>
                        <th className="py-3 px-3 font-medium text-right">DPI</th>
                        <th className="py-3 px-3 font-medium text-right">Fire</th>
                        <th className="py-3 px-4 font-medium text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-indigo-950/60 text-sm">
                      {presets.map((preset) => (
                        <tr
                          key={preset.id}
                          className="hover:bg-violet-600/10 transition-colors"
                        >
                          <td className="py-3 px-4 font-medium text-slate-100 whitespace-nowrap">
                            {preset.deviceName}
                          </td>
                          <td className="py-3 px-3 font-mono tabular-nums text-cyan-300 text-xs whitespace-nowrap">
                            {preset.ram}
                          </td>
                          <td className="py-3 px-3 font-mono tabular-nums text-slate-200 text-right">
                            {preset.general}
                          </td>
                          <td className="py-3 px-3 font-mono tabular-nums text-slate-200 text-right">
                            {preset.redDot}
                          </td>
                          <td className="py-3 px-3 font-mono tabular-nums text-slate-200 text-right">
                            {preset.scope2x}
                          </td>
                          <td className="py-3 px-3 font-mono tabular-nums text-slate-200 text-right">
                            {preset.scope4x}
                          </td>
                          <td className="py-3 px-3 font-mono tabular-nums text-slate-200 text-right">
                            {preset.dpi}
                          </td>
                          <td className="py-3 px-3 font-mono tabular-nums text-slate-200 text-right">
                            {preset.fireButton}%
                          </td>
                          <td className="py-3 px-4 text-right whitespace-nowrap">
                            {confirmDeleteId === preset.id ? (
                              <div className="inline-flex items-center gap-1.5">
                                <button
                                  type="button"
                                  disabled={busy || !canWrite}
                                  onClick={() => handleDeleteLegacy(preset)}
                                  className="min-h-[34px] px-2.5 py-1 rounded-lg bg-amber-600 hover:bg-amber-500 text-white text-xs font-semibold cursor-pointer"
                                >
                                  Confirm
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setConfirmDeleteId(null)}
                                  className="min-h-[34px] px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-semibold cursor-pointer"
                                >
                                  Cancel
                                </button>
                              </div>
                            ) : (
                              <div className="inline-flex items-center gap-1.5">
                                <button
                                  type="button"
                                  disabled={!canWrite}
                                  onClick={() => handleEditClick(preset)}
                                  aria-label={`Edit ${preset.deviceName}`}
                                  className="min-h-[36px] min-w-[36px] inline-flex items-center justify-center rounded-lg bg-[#050918] hover:bg-violet-600/25 border border-indigo-400/25 text-slate-300 hover:text-white disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
                                >
                                  <Pencil className="w-3.5 h-3.5" />
                                </button>
                                <button
                                  type="button"
                                  disabled={!canWrite}
                                  onClick={() => setConfirmDeleteId(preset.id)}
                                  aria-label={`Delete ${preset.deviceName}`}
                                  className="min-h-[36px] min-w-[36px] inline-flex items-center justify-center rounded-lg bg-[#050918] hover:bg-amber-950/60 border border-indigo-400/25 hover:border-amber-500/60 text-slate-300 hover:text-amber-300 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>
        )}

        {/* Firebase & Local Setup Guide */}
        <div
          id="setup"
          className="relative glass-card rounded-2xl p-6 sm:p-8 space-y-6"
        >
          <div className="space-y-1.5">
            <h3 className="font-display text-2xl sm:text-3xl font-bold text-white">
              Firebase &amp; Local Demo Setup Guide
            </h3>
            <p className="text-sm text-slate-300">
              How Google Authentication, RAM presets, smartphone catalog imports, and local
              fallback persistence work in REHAN GMR AUTO SENSI.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-6 pt-2">
            <div className="space-y-2">
              <h4 className="text-sm font-semibold text-cyan-300">
                1. Mandatory Google Auth Gate
              </h4>
              <p className="text-xs sm:text-sm text-slate-300 leading-relaxed">
                Users sign in with Google via Firebase Authentication with persistent local
                sessions before accessing the generator, phone catalog, or admin tools.
              </p>
            </div>

            <div className="space-y-2">
              <h4 className="text-sm font-semibold text-cyan-300">
                2. Expandable Device Catalog
              </h4>
              <p className="text-xs sm:text-sm text-slate-300 leading-relaxed">
                Admins can add individual smartphones, import batches via JSON/CSV, and
                approve missing device requests stored in{' '}
                <code className="font-mono text-slate-100">smartphoneCatalog</code>.
              </p>
            </div>

            <div className="space-y-2">
              <h4 className="text-sm font-semibold text-cyan-300">
                3. Hardened Rules &amp; Local Fallback
              </h4>
              <p className="text-xs sm:text-sm text-slate-300 leading-relaxed">
                <code className="font-mono text-slate-100">firestore.rules</code> enforces
                verified Google Auth reads and admin-only writes with strict bounds, while
                Local Demo Mode supports offline testing in{' '}
                <code className="font-mono text-slate-100">localStorage</code>.
              </p>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
