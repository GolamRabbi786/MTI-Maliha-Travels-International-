import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import {
  createUserWithEmailAndPassword,
  GoogleAuthProvider,
  onAuthStateChanged,
  sendEmailVerification,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut as firebaseSignOut,
  updateProfile,
  type User,
} from 'firebase/auth';
import { auth, isBootstrapAdminEmail } from '../lib/firebase.ts';
import {
  checkIsAdmin,
  deleteSavedItemDoc,
  ensureUserProfile,
  fetchActiveManualFlights,
  fetchActivePackages,
  fetchActivePromotions,
  fetchActiveVisaCountries,
  fetchGlobalSettings,
  fetchSavedItems,
  saveItemDoc,
} from '../lib/firestoreService.ts';
import {
  canAccessAdminConsole,
  canAccessManagerPortal,
  canAccessStaffDesk,
  DEFAULT_BUSINESS_SETTINGS,
  formatMoneyDisplay,
} from '../lib/businessLogic.ts';
import {
  STARTER_MANUAL_FLIGHTS,
  STARTER_PACKAGES,
  STARTER_PROMOTIONS,
  STARTER_VISA_COUNTRIES,
} from '../lib/travelNormalizers.ts';
import type {
  BusinessSettings,
  ManualFlight,
  Promotion,
  SavedItem,
  TravelPackage,
  UserProfile,
  UserRole,
  VisaCountry,
} from '../lib/types.ts';

export type DisplayCurrency = 'BDT' | 'USD';

interface AuthContextValue {
  authReady: boolean;
  firebaseUser: User | null;
  userProfile: UserProfile | null;
  userRole: UserRole;
  isAdmin: boolean;
  isManager: boolean;
  isStaff: boolean;
  isStaffOrAdmin: boolean;
  settings: BusinessSettings;
  currency: DisplayCurrency;
  setCurrency: (c: DisplayCurrency) => void;
  formatPrice: (amount: number, sourceCurrency?: string) => string;
  packages: TravelPackage[];
  promotions: Promotion[];
  visaCountries: VisaCountry[];
  manualFlights: ManualFlight[];
  savedItems: SavedItem[];
  toggleSavedItem: (item: Omit<SavedItem, 'userId' | 'createdAt'>) => Promise<boolean>;
  refreshCatalog: () => Promise<void>;
  refreshSettings: () => Promise<void>;
  refreshProfile: () => Promise<void>;
  signInWithGoogle: () => Promise<void>;
  signInWithEmail: (email: string, password: string) => Promise<void>;
  registerWithEmail: (
    name: string,
    email: string,
    password: string,
  ) => Promise<{ emailVerified: boolean; verificationSent: boolean }>;
  resetPassword: (email: string) => Promise<void>;
  resendVerification: () => Promise<void>;
  signOut: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [authReady, setAuthReady] = useState(false);
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [userProfile, setUserProfile] = useState<UserProfile | null>(null);
  const [hasAdminDoc, setHasAdminDoc] = useState(false);
  const [settings, setSettings] = useState<BusinessSettings>(DEFAULT_BUSINESS_SETTINGS);
  const [currency, setCurrency] = useState<DisplayCurrency>('BDT');
  const [packages, setPackages] = useState<TravelPackage[]>(STARTER_PACKAGES);
  const [promotions, setPromotions] = useState<Promotion[]>(STARTER_PROMOTIONS);
  const [visaCountries, setVisaCountries] = useState<VisaCountry[]>(STARTER_VISA_COUNTRIES);
  const [manualFlights, setManualFlights] = useState<ManualFlight[]>(STARTER_MANUAL_FLIGHTS);
  const [savedItems, setSavedItems] = useState<SavedItem[]>([]);
  const [, setUserRevision] = useState(0);
  const syncInFlightRef = useRef<Map<string, Promise<void>>>(new Map());
  const pendingSignUpNameRef = useRef<string | null>(null);

  const refreshSettings = useCallback(async () => {
    try {
      const loaded = await fetchGlobalSettings();
      setSettings(loaded);
      if (loaded.defaultCurrency === 'USD' || loaded.defaultCurrency === 'BDT') {
        setCurrency(loaded.defaultCurrency);
      }
    } catch {
      // Fallback to default settings
    }
  }, []);

  const refreshCatalog = useCallback(async () => {
    try {
      const [pkgList, promoList, visaList, flightList] = await Promise.all([
        fetchActivePackages().catch(() => []),
        fetchActivePromotions().catch(() => []),
        fetchActiveVisaCountries().catch(() => []),
        fetchActiveManualFlights().catch(() => []),
      ]);
      if (pkgList.length > 0) setPackages(pkgList);
      if (promoList.length > 0) {
        const hasRemoteSecrets = promoList.some((p) => p.secret);
        const mergedPromos = hasRemoteSecrets
          ? promoList
          : [
              ...promoList,
              ...STARTER_PROMOTIONS.filter(
                (s) => s.secret && !promoList.some((r) => r.code.toUpperCase() === s.code.toUpperCase()),
              ),
            ];
        setPromotions(mergedPromos);
      }
      if (visaList.length > 0) setVisaCountries(visaList);
      if (flightList.length > 0) setManualFlights(flightList);
    } catch {
      // Keep starter catalog fallback cleanly if Firestore is empty
    }
  }, []);

  const syncUserStrict = useCallback(async (user: User | null, overrideDisplayName?: string) => {
    if (!user) {
      setUserProfile(null);
      setHasAdminDoc(false);
      setSavedItems([]);
      return;
    }
    const existingPromise = syncInFlightRef.current.get(user.uid);
    if (existingPromise) {
      return existingPromise;
    }
    const resolvedDisplayName =
      overrideDisplayName?.trim() || pendingSignUpNameRef.current?.trim() || user.displayName;
    const task = (async () => {
      const profile = await ensureUserProfile({
        uid: user.uid,
        email: user.email,
        displayName: resolvedDisplayName,
        photoURL: user.photoURL,
        emailVerified: user.emailVerified,
      });
      setUserProfile(profile);
      const [adminExists, saved] = await Promise.all([
        checkIsAdmin(user.uid).catch(() => false),
        fetchSavedItems(user.uid).catch(() => []),
      ]);
      setHasAdminDoc(adminExists);
      setSavedItems(saved);
    })().finally(() => {
      syncInFlightRef.current.delete(user.uid);
    });
    syncInFlightRef.current.set(user.uid, task);
    return task;
  }, []);

  const syncUser = useCallback(
    async (user: User | null) => {
      try {
        await syncUserStrict(user);
      } catch (err) {
        console.error('Failed to synchronize user profile:', err);
      }
    },
    [syncUserStrict],
  );

  useEffect(() => {
    void refreshSettings();
    void refreshCatalog();
    const unsub = onAuthStateChanged(auth, async (user) => {
      setFirebaseUser(user);
      await syncUser(user);
      setAuthReady(true);
    });
    return unsub;
  }, [refreshSettings, refreshCatalog, syncUser]);

  const refreshProfile = useCallback(async () => {
    if (auth.currentUser) {
      await auth.currentUser.reload();
      await auth.currentUser.getIdToken(true);
      setFirebaseUser(auth.currentUser);
      setUserRevision((v) => v + 1);
      await syncUser(auth.currentUser);
    }
  }, [syncUser]);

  const toggleSavedItem = useCallback(
    async (item: Omit<SavedItem, 'userId' | 'createdAt'>): Promise<boolean> => {
      if (!auth.currentUser || !auth.currentUser.emailVerified) return false;
      const uid = auth.currentUser.uid;
      const safeId = item.id.replace(/[^a-zA-Z0-9_-]/g, '_');
      const exists = savedItems.some((s) => s.id === safeId || s.id === item.id);
      try {
        if (exists) {
          await deleteSavedItemDoc(uid, safeId);
          setSavedItems((prev) => prev.filter((s) => s.id !== safeId && s.id !== item.id));
          return false;
        } else {
          await saveItemDoc(uid, { ...item, id: safeId });
          const fresh = await fetchSavedItems(uid).catch(() => []);
          setSavedItems(fresh);
          return true;
        }
      } catch {
        return exists;
      }
    },
    [savedItems],
  );

  const formatPrice = useCallback(
    (amount: number, sourceCurrency = 'USD') =>
      formatMoneyDisplay(amount, currency, settings.exchangeRateBdt || 120, sourceCurrency),
    [currency, settings.exchangeRateBdt],
  );

  const signInWithGoogle = useCallback(async () => {
    const provider = new GoogleAuthProvider();
    provider.addScope('email');
    provider.addScope('profile');
    provider.setCustomParameters({ prompt: 'select_account' });
    const cred = await signInWithPopup(auth, provider);
    setFirebaseUser(cred.user);
    await syncUserStrict(cred.user);
  }, [syncUserStrict]);

  const signInWithEmail = useCallback(
    async (email: string, password: string) => {
      const cred = await signInWithEmailAndPassword(auth, email.trim(), password);
      setFirebaseUser(cred.user);
      await syncUserStrict(cred.user);
    },
    [syncUserStrict],
  );

  const registerWithEmail = useCallback(
    async (name: string, email: string, password: string) => {
      const cleanName = name.trim();
      pendingSignUpNameRef.current = cleanName || null;
      try {
        const cred = await createUserWithEmailAndPassword(auth, email.trim(), password);
        if (cleanName) {
          await updateProfile(cred.user, { displayName: cleanName });
        }
        let verificationSent = false;
        try {
          await sendEmailVerification(cred.user);
          verificationSent = true;
        } catch {
          // Non-fatal if verification email rate-limited
        }
        setFirebaseUser(cred.user);
        setUserRevision((v) => v + 1);
        await syncUserStrict(cred.user, cleanName);
        return { emailVerified: cred.user.emailVerified, verificationSent };
      } finally {
        pendingSignUpNameRef.current = null;
      }
    },
    [syncUserStrict],
  );

  const resetPassword = useCallback(async (email: string) => {
    await sendPasswordResetEmail(auth, email.trim());
  }, []);

  const resendVerification = useCallback(async () => {
    if (auth.currentUser && !auth.currentUser.emailVerified) {
      await sendEmailVerification(auth.currentUser);
    }
  }, []);

  const signOut = useCallback(async () => {
    await firebaseSignOut(auth);
    setUserProfile(null);
    setHasAdminDoc(false);
    setSavedItems([]);
  }, []);

  const isBootstrappedAdmin = Boolean(
    firebaseUser?.emailVerified && isBootstrapAdminEmail(firebaseUser.email),
  );
  const isSuspended = userProfile?.accountStatus === 'suspended';
  const effectiveRole = isSuspended ? undefined : userProfile?.role;
  const hasActiveAdminAccess = Boolean(isBootstrappedAdmin || (!isSuspended && hasAdminDoc));

  const isAdmin = canAccessAdminConsole(effectiveRole, hasActiveAdminAccess);
  const isManager = canAccessManagerPortal(effectiveRole, hasActiveAdminAccess);
  const isStaff = canAccessStaffDesk(effectiveRole, hasActiveAdminAccess);
  const isStaffOrAdmin = isStaff;
  const userRole: UserRole = isAdmin
    ? 'admin'
    : isManager
      ? 'manager'
      : isStaff
        ? 'staff'
        : 'customer';

  return (
    <AuthContext.Provider
      value={{
        authReady,
        firebaseUser,
        userProfile,
        userRole,
        isAdmin,
        isManager,
        isStaff,
        isStaffOrAdmin,
        settings,
        currency,
        setCurrency,
        formatPrice,
        packages,
        promotions,
        visaCountries,
        manualFlights,
        savedItems,
        toggleSavedItem,
        refreshCatalog,
        refreshSettings,
        refreshProfile,
        signInWithGoogle,
        signInWithEmail,
        registerWithEmail,
        resetPassword,
        resendVerification,
        signOut,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
