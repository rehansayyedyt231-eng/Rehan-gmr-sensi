import { useEffect, useMemo, useState } from 'react';
import { User, onAuthStateChanged } from 'firebase/auth';
import { Loader2 } from 'lucide-react';
import { AdminPanel } from './components/AdminPanel';
import { CreatorAvatar } from './components/CreatorAvatar';
import { DeviceDirectory } from './components/DeviceDirectory';
import { ErrorBoundary } from './components/ErrorBoundary';
import { Footer } from './components/Footer';
import { Header } from './components/Header';
import { InstagramFollowGate } from './components/InstagramFollowGate';
import { LoginGate } from './components/LoginGate';
import { OfflineIndicator } from './components/PWAInstallButton';
import { PremiumSensiSection } from './components/PremiumSensiSection';
import { SensiGenerator } from './components/SensiGenerator';
import { UserProfileSection } from './components/UserProfileSection';
import {
  DEFAULT_BRAZILIAN_RAM_PRESETS,
  DEFAULT_DEMO_PRESETS,
} from './data/defaultPresets';
import { BUILT_IN_SMARTPHONE_DATABASE } from './data/smartphoneDatabase';
import {
  auth,
  checkAdminAccess,
  isFirebaseConfigured,
  signOutUser,
} from './lib/firebase';
import { fetchCurrentUser, logoutEmailSession } from './services/authApi';
import {
  loadLocalCustomPhones,
  loadLocalFeedback,
  loadLocalMissingRequests,
  loadLocalPresets,
  loadLocalRamPresets,
  subscribeAllPremiumPayments,
  subscribeCloudCatalog,
  subscribeCloudPresets,
  subscribeCloudRamPresets,
  subscribeMissingDeviceRequests,
  subscribeSensitivityFeedback,
  subscribeUserPremiumEntitlement,
  subscribeUserPremiumPayments,
} from './services/presetStorage';
import { AuthUser } from './types/auth';
import {
  DevicePreset,
  MissingDeviceRequest,
  PremiumPaymentRequest,
  PremiumUserEntitlement,
  RamOption,
  RamPreset,
  SensitivityFeedback,
  SmartphoneModel,
  StorageBackendMode,
} from './types/preset';

function readInstagramUnlockFlag(uid: string): boolean {
  try {
    return (
      window.localStorage.getItem(
        `rehan_gmr_ig_follow_rehangmr_91_v2_${uid}`
      ) === 'true'
    );
  } catch {
    return false;
  }
}

export default function App() {
  const firebaseAvailable = isFirebaseConfigured();
  const [mode, setMode] = useState<StorageBackendMode>('local');

  const [cloudPresets, setCloudPresets] = useState<DevicePreset[]>(DEFAULT_DEMO_PRESETS);
  const [localPresets, setLocalPresets] = useState<DevicePreset[]>(() => loadLocalPresets());
  const [isCloudSeeded, setIsCloudSeeded] = useState(false);

  const [cloudRamPresets, setCloudRamPresets] = useState<RamPreset[]>(
    DEFAULT_BRAZILIAN_RAM_PRESETS
  );
  const [localRamPresets, setLocalRamPresets] = useState<RamPreset[]>(() =>
    loadLocalRamPresets()
  );
  const [isRamCloudSeeded, setIsRamCloudSeeded] = useState(false);

  const [cloudCustomPhones, setCloudCustomPhones] = useState<SmartphoneModel[]>([]);
  const [localCustomPhones, setLocalCustomPhones] = useState<SmartphoneModel[]>(() =>
    loadLocalCustomPhones()
  );

  const [missingRequests, setMissingRequests] = useState<MissingDeviceRequest[]>(() =>
    loadLocalMissingRequests()
  );
  const [feedbackList, setFeedbackList] = useState<SensitivityFeedback[]>(() =>
    loadLocalFeedback()
  );
  const [userPayments, setUserPayments] = useState<PremiumPaymentRequest[]>([]);
  const [userEntitlement, setUserEntitlement] = useState<PremiumUserEntitlement | null>(
    null
  );
  const [adminPaymentRequests, setAdminPaymentRequests] = useState<
    PremiumPaymentRequest[]
  >([]);
  const [refreshTick, setRefreshTick] = useState(0);
  const [paymentRefreshTick, setPaymentRefreshTick] = useState(0);

  const [cloudError, setCloudError] = useState<string | null>(null);

  // Mandatory Email Authentication State
  const [emailAuthReady, setEmailAuthReady] = useState(false);
  const [emailUser, setEmailUser] = useState<AuthUser | null>(null);
  const [instagramUnlocked, setInstagramUnlocked] = useState(false);

  // Optional Firebase Cloud Sync State (for Admin Cloud Firestore writes)
  const [firebaseAuthReady, setFirebaseAuthReady] = useState(false);
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [isFirebaseAdmin, setIsFirebaseAdmin] = useState(false);

  const [selectedModelRequest, setSelectedModelRequest] = useState<{
    modelName: string;
    ram: RamOption;
    nonce: number;
  } | null>(null);

  // Verify persistent email session on startup
  useEffect(() => {
    let active = true;
    fetchCurrentUser().then((user) => {
      if (!active) return;
      setEmailUser(user);
      setInstagramUnlocked(user ? readInstagramUnlockFlag(user.uid) : false);
      setEmailAuthReady(true);
    });
    return () => {
      active = false;
    };
  }, []);

  // Optional Firebase Google session listener for Cloud Firestore sync
  useEffect(() => {
    if (!firebaseAvailable || !auth) {
      setFirebaseAuthReady(true);
      return;
    }

    const unsubscribeAuth = onAuthStateChanged(auth, async (user) => {
      setFirebaseUser(user);
      if (user) {
        const adminOk = await checkAdminAccess(user.uid);
        setIsFirebaseAdmin(adminOk);
        setMode('firebase');
      } else {
        setIsFirebaseAdmin(false);
        setMode('local');
      }
      setFirebaseAuthReady(true);
    });

    return () => unsubscribeAuth();
  }, [firebaseAvailable]);

  // Only subscribe to Firestore once both email login and Firebase Auth are active
  useEffect(() => {
    if (!firebaseAvailable || !firebaseAuthReady || !firebaseUser || !emailUser) {
      return;
    }

    const unsubPresets = subscribeCloudPresets(
      (items, seeded) => {
        setCloudPresets(items);
        setIsCloudSeeded(seeded);
        setCloudError(null);
      },
      (err) => setCloudError(err.message)
    );

    const unsubRam = subscribeCloudRamPresets(
      (items, seeded) => {
        setCloudRamPresets(items);
        setIsRamCloudSeeded(seeded);
      },
      (err) => setCloudError(err.message)
    );

    const unsubCatalog = subscribeCloudCatalog(
      (items) => setCloudCustomPhones(items),
      (err) => setCloudError(err.message)
    );

    return () => {
      unsubPresets();
      unsubRam();
      unsubCatalog();
    };
  }, [firebaseAvailable, firebaseAuthReady, firebaseUser, emailUser]);

  useEffect(() => {
    if (!emailAuthReady || !emailUser) {
      return;
    }
    const cloudAdminActive = mode === 'firebase' && Boolean(firebaseUser) && isFirebaseAdmin;
    const unsubMissing = subscribeMissingDeviceRequests(cloudAdminActive, (items) =>
      setMissingRequests(items)
    );
    const unsubFeedback = subscribeSensitivityFeedback(cloudAdminActive, (items) =>
      setFeedbackList(items)
    );
    return () => {
      unsubMissing();
      unsubFeedback();
    };
  }, [emailAuthReady, emailUser, mode, firebaseUser, isFirebaseAdmin, refreshTick]);

  useEffect(() => {
    if (!emailAuthReady || !emailUser) {
      return;
    }
    const useCloud = mode === 'firebase' && Boolean(firebaseUser);
    const effectiveUid = useCloud && firebaseUser ? firebaseUser.uid : emailUser.uid;
    const effectiveAdmin = useCloud ? isFirebaseAdmin : emailUser.role === 'admin';

    const unsubUserPayments = subscribeUserPremiumPayments(
      effectiveUid,
      useCloud,
      (items) => setUserPayments(items),
      (err) => setCloudError(err.message)
    );
    const unsubEntitlement = subscribeUserPremiumEntitlement(
      effectiveUid,
      useCloud,
      (ent) => setUserEntitlement(ent),
      (err) => setCloudError(err.message)
    );
    const unsubAdminPayments = subscribeAllPremiumPayments(
      effectiveAdmin,
      useCloud,
      (items) => setAdminPaymentRequests(items),
      (err) => setCloudError(err.message)
    );
    return () => {
      unsubUserPayments();
      unsubEntitlement();
      unsubAdminPayments();
    };
  }, [
    emailAuthReady,
    emailUser,
    firebaseUser,
    isFirebaseAdmin,
    mode,
    paymentRefreshTick,
  ]);

  const activePresets = mode === 'firebase' ? cloudPresets : localPresets;
  const activeRamPresets = mode === 'firebase' ? cloudRamPresets : localRamPresets;
  const activeCustomPhones = mode === 'firebase' ? cloudCustomPhones : localCustomPhones;

  const combinedCatalog = useMemo(() => {
    const customMap = new Map(activeCustomPhones.map((m) => [m.id, m]));
    const baseFiltered = BUILT_IN_SMARTPHONE_DATABASE.filter(
      (m) => !customMap.has(m.id)
    );
    return [...activeCustomPhones, ...baseFiltered];
  }, [activeCustomPhones]);

  const scrollToSection = (sectionId: string) => {
    const el = document.getElementById(sectionId);
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  const handleLoadModelFromDirectory = (modelName: string, ram: RamOption) => {
    setSelectedModelRequest({
      modelName,
      ram,
      nonce: Date.now(),
    });
    scrollToSection('generator');
  };

  const handleEmailAuthenticated = (user: AuthUser) => {
    setEmailUser(user);
    setInstagramUnlocked(readInstagramUnlockFlag(user.uid));
  };

  const handleSignOut = async () => {
    try {
      await logoutEmailSession();
    } catch {
      // Clear client state even if network request had a transient failure
    }
    if (firebaseUser) {
      await signOutUser().catch(() => {});
    }
    setEmailUser(null);
    setInstagramUnlocked(false);
    setUserPayments([]);
    setUserEntitlement(null);
    setAdminPaymentRequests([]);
  };

  const handleUnlockInstagram = () => {
    if (emailUser) {
      try {
        window.localStorage.setItem(
          `rehan_gmr_ig_follow_rehangmr_91_v2_${emailUser.uid}`,
          'true'
        );
      } catch {
        // Ignore storage restrictions
      }
    }
    setInstagramUnlocked(true);
  };

  // Loading state while verifying persistent email session
  if (!emailAuthReady) {
    return (
      <div className="min-h-screen bg-[#03050b] text-slate-100 flex flex-col items-center justify-center gap-4 px-4">
        <CreatorAvatar size="lg" />
        <div className="flex items-center gap-2.5">
          <Loader2 className="w-5 h-5 animate-spin text-cyan-400" />
          <p className="text-sm font-medium text-slate-300 tracking-wide">
            Loading REHAN GMR AUTO SENSI...
          </p>
        </div>
      </div>
    );
  }

  // Mandatory Email Login / Sign Up Gate — protects the entire application
  if (!emailUser) {
    return (
      <ErrorBoundary>
        <LoginGate onAuthenticated={handleEmailAuthenticated} />
      </ErrorBoundary>
    );
  }

  // Mandatory Instagram Follow Gate (@rehangmr.91)
  if (!instagramUnlocked) {
    return (
      <ErrorBoundary>
        <InstagramFollowGate
          user={emailUser}
          onUnlock={handleUnlockInstagram}
          onSignOut={handleSignOut}
        />
      </ErrorBoundary>
    );
  }

  const effectiveAdminProfile = emailUser.role === 'admin' || isFirebaseAdmin;

  return (
    <ErrorBoundary>
      <div className="min-h-screen flex flex-col bg-[#03050b] text-slate-100">
        <Header onNavigate={scrollToSection} onSignOut={handleSignOut} />

        {cloudError && mode === 'firebase' && firebaseUser && (
          <div className="bg-indigo-950/75 border-b border-cyan-400/35 px-4 py-2.5 text-center text-xs text-cyan-100">
            Unable to sync Cloud Firestore right now. You can switch to Local Demo Mode in
            the Admin Panel below.
          </div>
        )}

        <main className="flex-1">
          <SensiGenerator
            currentUser={emailUser}
            ramPresets={activeRamPresets}
            catalog={combinedCatalog}
            selectedModelRequest={selectedModelRequest}
            onNavigate={scrollToSection}
            onCatalogRequestSubmitted={() => setRefreshTick((t) => t + 1)}
            onFeedbackSubmitted={() => setRefreshTick((t) => t + 1)}
          />
          <PremiumSensiSection
            currentUser={emailUser}
            mode={mode === 'firebase' && firebaseUser ? 'firebase' : 'local'}
            userPayments={userPayments}
            entitlement={userEntitlement}
            onPaymentSubmitted={() => setPaymentRefreshTick((t) => t + 1)}
          />
          <DeviceDirectory
            catalog={combinedCatalog}
            onLoadModel={handleLoadModelFromDirectory}
            onCatalogRequestSubmitted={() => setRefreshTick((t) => t + 1)}
          />
          <AdminPanel
            mode={mode}
            onModeChange={setMode}
            presets={activePresets}
            isCloudSeeded={isCloudSeeded}
            ramPresets={activeRamPresets}
            isRamCloudSeeded={isRamCloudSeeded}
            customPhones={activeCustomPhones}
            missingRequests={missingRequests}
            feedbackList={feedbackList}
            paymentRequests={adminPaymentRequests}
            authReady={firebaseAuthReady}
            currentUser={firebaseUser}
            isVerifiedAdmin={isFirebaseAdmin}
            onLocalPresetsChange={setLocalPresets}
            onLocalRamPresetsChange={setLocalRamPresets}
            onLocalCustomPhonesChange={setLocalCustomPhones}
            onMissingRequestsRefresh={() => setRefreshTick((t) => t + 1)}
            onPaymentRequestsRefresh={() => setPaymentRefreshTick((t) => t + 1)}
          />
          <UserProfileSection
            user={emailUser}
            isVerifiedAdmin={effectiveAdminProfile}
            entitlement={userEntitlement}
            latestPayment={userPayments[0] ?? null}
            onSignOut={handleSignOut}
          />
        </main>

        <Footer onNavigate={scrollToSection} />
        <OfflineIndicator />
      </div>
    </ErrorBoundary>
  );
}
