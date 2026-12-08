import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import {
  createUserWithEmailAndPassword,
  GoogleAuthProvider,
  onAuthStateChanged,
  sendEmailVerification,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut as firebaseSignOut,
  updateProfile,
  type User,
} from 'firebase/auth';
import { auth, BOOTSTRAP_ADMIN_EMAIL } from '../lib/firebase.ts';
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
import { DEFAULT_BUSINESS_SETTINGS, formatMoneyDisplay } from '../lib/businessLogic.ts';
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
  VisaCountry,
} from '../lib/types.ts';

export type DisplayCurrency = 'BDT' | 'USD';

interface AuthContextValue {
  authReady: boolean;
  firebaseUser: User | null;
  userProfile: UserProfile | null;
  isAdmin: boolean;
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
  registerWithEmail: (name: string, email: string, password: string) => Promise<void>;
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

  const syncUser = useCallback(async (user: User | null) => {
    if (!user) {
      setUserProfile(null);
      setHasAdminDoc(false);
      setSavedItems([]);
      return;
    }
    try {
      const profile = await ensureUserProfile({
        uid: user.uid,
        email: user.email,
        displayName: user.displayName,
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
    } catch (err) {
      console.error('Failed to synchronize user profile:', err);
    }
  }, []);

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
      setFirebaseUser(auth.currentUser);
      await syncUser(auth.currentUser);
    }
  }, [syncUser]);

  const toggleSavedItem = useCallback(
    async (item: Omit<SavedItem, 'userId' | 'createdAt'>): Promise<boolean> => {
      if (!auth.currentUser) return false;
      const uid = auth.currentUser.uid;
      const safeId = item.id.replace(/[^a-zA-Z0-9_-]/g, '_');
      const exists = savedItems.some((s) => s.id === safeId || s.id === item.id);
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
    provider.setCustomParameters({ prompt: 'select_account' });
    await signInWithPopup(auth, provider);
  }, []);

  const signInWithEmail = useCallback(async (email: string, password: string) => {
    await signInWithEmailAndPassword(auth, email.trim(), password);
  }, []);

  const registerWithEmail = useCallback(
    async (name: string, email: string, password: string) => {
      const cred = await createUserWithEmailAndPassword(auth, email.trim(), password);
      if (name.trim()) {
        await updateProfile(cred.user, { displayName: name.trim() });
      }
      try {
        await sendEmailVerification(cred.user);
      } catch {
        // Non-fatal if verification email rate-limited
      }
      await syncUser(cred.user);
    },
    [syncUser],
  );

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
    firebaseUser?.emailVerified &&
      firebaseUser.email?.toLowerCase() === BOOTSTRAP_ADMIN_EMAIL,
  );
  const isAdmin = Boolean(
    hasAdminDoc || isBootstrappedAdmin || userProfile?.role === 'admin',
  );
  const isStaffOrAdmin = Boolean(
    isAdmin ||
      (userProfile?.accountStatus === 'active' &&
        (userProfile.role === 'staff' || userProfile.role === 'manager')),
  );

  return (
    <AuthContext.Provider
      value={{
        authReady,
        firebaseUser,
        userProfile,
        isAdmin,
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
