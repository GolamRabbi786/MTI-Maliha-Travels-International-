import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import {
  auth,
  BOOTSTRAP_ADMIN_EMAIL,
  db,
  handleFirestoreError,
  isBootstrapAdminEmail,
  OperationType,
} from './firebase.ts';
import { DEFAULT_BUSINESS_SETTINGS } from './businessLogic.ts';
import {
  STARTER_MANUAL_FLIGHTS,
  STARTER_PACKAGES,
  STARTER_PROMOTIONS,
  STARTER_VISA_COUNTRIES,
} from './travelNormalizers.ts';
import type {
  AccountStatus,
  AuditLog,
  Booking,
  BookingPassenger,
  BookingStatus,
  BusinessSettings,
  Inquiry,
  LoyaltyTier,
  ManualFlight,
  PaymentStatus,
  Promotion,
  Review,
  SavedItem,
  SavedTraveler,
  StaffInvite,
  TravelPackage,
  UserProfile,
  UserRole,
  VisaCountry,
} from './types.ts';

function normalizeTimestamp(val: unknown): string {
  if (val instanceof Timestamp) {
    return val.toDate().toISOString();
  }
  if (typeof val === 'string' || typeof val === 'number') {
    return new Date(val).toISOString();
  }
  return new Date().toISOString();
}

function clampStr(value: string | undefined, max: number): string {
  return (value ?? '').trim().slice(0, max);
}

export function makeSafeId(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 8);
  return `${prefix}_${Date.now()}_${rand}`.replace(/[^a-zA-Z0-9_-]/g, '');
}

function mapUserProfile(uid: string, data: Record<string, unknown>, fallbackEmail = '', fallbackName = 'Traveler'): UserProfile {
  return {
    uid: String(data.uid ?? uid),
    email: String(data.email ?? fallbackEmail),
    displayName: String(data.displayName ?? fallbackName),
    phone: data.phone ? String(data.phone) : '',
    company: data.company ? String(data.company) : '',
    role: (data.role as UserRole) ?? 'customer',
    accountStatus: (data.accountStatus as AccountStatus) ?? 'active',
    avatarUrl: data.avatarUrl ? String(data.avatarUrl) : '',
    firstName: data.firstName ? String(data.firstName) : '',
    lastName: data.lastName ? String(data.lastName) : '',
    dob: data.dob ? String(data.dob) : '',
    nid: data.nid ? String(data.nid) : '',
    gender: data.gender ? String(data.gender) : '',
    maritalStatus: data.maritalStatus ? String(data.maritalStatus) : '',
    presentAddress: data.presentAddress ? String(data.presentAddress) : '',
    permanentAddress: data.permanentAddress ? String(data.permanentAddress) : '',
    passportNumber: data.passportNumber ? String(data.passportNumber) : '',
    passportExpiry: data.passportExpiry ? String(data.passportExpiry) : '',
    passportCountry: data.passportCountry ? String(data.passportCountry) : 'Bangladesh',
    emergencyContact: data.emergencyContact ? String(data.emergencyContact) : '',
    nationality: data.nationality ? String(data.nationality) : 'Bangladesh',
    religion: data.religion ? String(data.religion) : '',
    preferredLanguage: data.preferredLanguage ? String(data.preferredLanguage) : 'English',
    loyaltyPoints: typeof data.loyaltyPoints === 'number' ? data.loyaltyPoints : 120,
    loyaltyTier: (data.loyaltyTier as LoyaltyTier) ?? 'Bronze',
    createdAt: normalizeTimestamp(data.createdAt),
    updatedAt: normalizeTimestamp(data.updatedAt),
  };
}

const INVITE_EMAIL_REGEX = /^[a-zA-Z0-9._%+\-]+@[a-zA-Z0-9.\-]+\.[a-zA-Z]{2,}$/;

export function normalizeInviteEmailKey(email: string | null | undefined): string {
  const clean = (email ?? '').trim().toLowerCase().slice(0, 200);
  if (!INVITE_EMAIL_REGEX.test(clean) || clean.includes('/') || clean.includes('\\')) {
    return '';
  }
  return clean;
}

function mapStaffInviteDoc(id: string, data: Record<string, unknown>): StaffInvite {
  return {
    id,
    email: String(data.email ?? id).toLowerCase(),
    displayName: String(data.displayName ?? data.fullName ?? ''),
    role: data.role === 'manager' ? 'manager' : 'staff',
    department: data.department ? String(data.department) : '',
    active: Boolean(data.active ?? true),
    createdBy: String(data.createdBy ?? ''),
    createdAt: normalizeTimestamp(data.createdAt),
    updatedAt: normalizeTimestamp(data.updatedAt),
  };
}

export async function fetchOwnStaffInviteByEmail(
  email: string | null | undefined,
): Promise<StaffInvite | null> {
  const emailKey = normalizeInviteEmailKey(email);
  if (!emailKey) return null;
  try {
    const snap = await getDoc(doc(db, 'staff_invites', emailKey));
    if (!snap.exists()) return null;
    return mapStaffInviteDoc(snap.id, snap.data());
  } catch {
    return null;
  }
}

export async function ensureUserProfile(firebaseUser: {
  uid: string;
  email: string | null;
  displayName: string | null;
  photoURL: string | null;
  emailVerified: boolean;
}): Promise<UserProfile> {
  const uid = firebaseUser.uid;
  const userPath = `users/${uid}`;
  const userRef = doc(db, 'users', uid);

  try {
    const snap = await getDoc(userRef);
    const isBootstrapAdmin =
      firebaseUser.emailVerified && isBootstrapAdminEmail(firebaseUser.email);
    const activeInvite =
      !isBootstrapAdmin && firebaseUser.emailVerified && firebaseUser.email
        ? await fetchOwnStaffInviteByEmail(firebaseUser.email)
        : null;
    const validInvite =
      activeInvite &&
      activeInvite.active &&
      (activeInvite.role === 'staff' || activeInvite.role === 'manager')
        ? activeInvite
        : null;

    if (snap.exists()) {
      const data = snap.data();
      if (isBootstrapAdmin) {
        const adminRef = doc(db, 'admins', uid);
        const adminSnap = await getDoc(adminRef);
        if (!adminSnap.exists()) {
          await setDoc(adminRef, {
            uid,
            email: firebaseUser.email ?? BOOTSTRAP_ADMIN_EMAIL,
            grantedBy: 'bootstrap',
            createdAt: serverTimestamp(),
          });
        }
        if (data.role !== 'admin' || data.accountStatus !== 'active') {
          await updateDoc(userRef, {
            role: 'admin',
            accountStatus: 'active',
            updatedAt: serverTimestamp(),
          });
          data.role = 'admin';
          data.accountStatus = 'active';
        }
      } else if (
        validInvite &&
        data.role === 'customer' &&
        data.accountStatus === 'active'
      ) {
        const nextCompany = clampStr(validInvite.department || String(data.company ?? ''), 120);
        const nextDisplayName =
          clampStr(String(data.displayName || validInvite.displayName || 'Team Member'), 100) ||
          'Team Member';
        await updateDoc(userRef, {
          role: validInvite.role,
          company: nextCompany,
          displayName: nextDisplayName,
          updatedAt: serverTimestamp(),
        }).catch(() => undefined);
        data.role = validInvite.role;
        data.company = nextCompany;
        data.displayName = nextDisplayName;
      }
      if (firebaseUser.photoURL && !data.avatarUrl) {
        const cleanAvatar = clampStr(firebaseUser.photoURL, 500);
        if (cleanAvatar) {
          await updateDoc(userRef, {
            avatarUrl: cleanAvatar,
            updatedAt: serverTimestamp(),
          }).catch(() => undefined);
          data.avatarUrl = cleanAvatar;
        }
      }
      return mapUserProfile(
        uid,
        data,
        firebaseUser.email ?? '',
        firebaseUser.displayName ?? 'Traveler',
      );
    }

    const assignedRole: UserRole = isBootstrapAdmin
      ? 'admin'
      : validInvite
        ? validInvite.role
        : 'customer';
    const rawName =
      clampStr(
        firebaseUser.displayName ||
          validInvite?.displayName ||
          firebaseUser.email?.split('@')[0] ||
          'Traveler',
        100,
      ) || 'Traveler';
    const nameParts = rawName.split(' ').filter(Boolean);
    const firstName = clampStr(nameParts[0] ?? rawName, 80) || 'Traveler';
    const lastName = clampStr(nameParts.slice(1).join(' '), 80);
    const resolvedEmail =
      clampStr(firebaseUser.email ?? `${uid}@malihatravels.local`, 200) || `${uid}@malihatravels.local`;

    const payload = {
      uid,
      email: resolvedEmail,
      displayName: rawName,
      phone: '',
      company: clampStr(validInvite?.department ?? '', 120),
      role: assignedRole,
      accountStatus: 'active' as AccountStatus,
      avatarUrl: clampStr(firebaseUser.photoURL ?? '', 500),
      firstName,
      lastName,
      nationality: 'Bangladesh',
      passportCountry: 'Bangladesh',
      preferredLanguage: 'English',
      loyaltyPoints: 120,
      loyaltyTier: 'Bronze' as LoyaltyTier,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };

    await setDoc(userRef, payload);

    if (isBootstrapAdmin) {
      const adminRef = doc(db, 'admins', uid);
      const adminSnap = await getDoc(adminRef).catch(() => null);
      if (!adminSnap || !adminSnap.exists()) {
        await setDoc(adminRef, {
          uid,
          email: payload.email,
          grantedBy: 'bootstrap',
          createdAt: serverTimestamp(),
        });
      }
    }

    return {
      ...payload,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, userPath);
  }
}

export async function checkIsAdmin(uid: string): Promise<boolean> {
  const path = `admins/${uid}`;
  try {
    const snap = await getDoc(doc(db, 'admins', uid));
    return snap.exists();
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function fetchGlobalSettings(): Promise<BusinessSettings> {
  const path = 'settings/global';
  try {
    const snap = await getDoc(doc(db, 'settings', 'global'));
    if (!snap.exists()) {
      return DEFAULT_BUSINESS_SETTINGS;
    }
    const d = snap.data();
    const rawCompany = String(d.companyName ?? '');
    const rawEmail = String(d.supportEmail ?? '');
    return {
      id: 'global',
      companyName:
        rawCompany && !/gozayaan/i.test(rawCompany)
          ? rawCompany
          : DEFAULT_BUSINESS_SETTINGS.companyName,
      brandShortName: d.brandShortName ? String(d.brandShortName) : DEFAULT_BUSINESS_SETTINGS.brandShortName,
      supportEmail:
        rawEmail && !/gozayaan/i.test(rawEmail)
          ? rawEmail
          : DEFAULT_BUSINESS_SETTINGS.supportEmail,
      supportPhone: d.supportPhone ? String(d.supportPhone) : DEFAULT_BUSINESS_SETTINGS.supportPhone,
      whatsappNumber: d.whatsappNumber ? String(d.whatsappNumber) : DEFAULT_BUSINESS_SETTINGS.whatsappNumber,
      bankAccountInfo: d.bankAccountInfo ? String(d.bankAccountInfo) : DEFAULT_BUSINESS_SETTINGS.bankAccountInfo,
      officeAddress1: d.officeAddress1 ? String(d.officeAddress1) : DEFAULT_BUSINESS_SETTINGS.officeAddress1,
      officeAddress2: d.officeAddress2 ? String(d.officeAddress2) : DEFAULT_BUSINESS_SETTINGS.officeAddress2,
      officeAddress3: d.officeAddress3 ? String(d.officeAddress3) : DEFAULT_BUSINESS_SETTINGS.officeAddress3,
      heroHeadline: d.heroHeadline ? String(d.heroHeadline) : DEFAULT_BUSINESS_SETTINGS.heroHeadline,
      heroSubtitle: d.heroSubtitle ? String(d.heroSubtitle) : DEFAULT_BUSINESS_SETTINGS.heroSubtitle,
      storyTag: d.storyTag ? String(d.storyTag) : DEFAULT_BUSINESS_SETTINGS.storyTag,
      storyTitle: d.storyTitle ? String(d.storyTitle) : DEFAULT_BUSINESS_SETTINGS.storyTitle,
      storySubtitle: d.storySubtitle ? String(d.storySubtitle) : DEFAULT_BUSINESS_SETTINGS.storySubtitle,
      enableFlights: d.enableFlights !== undefined ? Boolean(d.enableFlights) : true,
      enableMultiCityFlights:
        d.enableMultiCityFlights !== undefined
          ? Boolean(d.enableMultiCityFlights)
          : readLocalFlightEngineCfg().enableMultiCityFlights,
      multiCityMaxLegs:
        typeof d.multiCityMaxLegs === 'number'
          ? Math.max(2, Math.min(4, Math.round(d.multiCityMaxLegs)))
          : readLocalFlightEngineCfg().multiCityMaxLegs,
      enableGdsClassMatrix:
        d.enableGdsClassMatrix !== undefined
          ? Boolean(d.enableGdsClassMatrix)
          : readLocalFlightEngineCfg().enableGdsClassMatrix,
      gdsDefaultSortOrder:
        d.gdsDefaultSortOrder === 'cabin_order' || d.gdsDefaultSortOrder === 'lowest_first'
          ? d.gdsDefaultSortOrder
          : readLocalFlightEngineCfg().gdsDefaultSortOrder,
      enableHotels: d.enableHotels !== undefined ? Boolean(d.enableHotels) : true,
      enableTours: d.enableTours !== undefined ? Boolean(d.enableTours) : true,
      enableVisa: d.enableVisa !== undefined ? Boolean(d.enableVisa) : true,
      enableGiftCards: d.enableGiftCards !== undefined ? Boolean(d.enableGiftCards) : true,
      enabledPaymentMethods: Array.isArray(d.enabledPaymentMethods)
        ? d.enabledPaymentMethods.map((item) => String(item)).slice(0, 20)
        : DEFAULT_BUSINESS_SETTINGS.enabledPaymentMethods,
      enabledCardNetworks: Array.isArray(d.enabledCardNetworks)
        ? d.enabledCardNetworks.map((item) => String(item)).slice(0, 12)
        : DEFAULT_BUSINESS_SETTINGS.enabledCardNetworks,
      paymentGatewayNote: d.paymentGatewayNote
        ? String(d.paymentGatewayNote)
        : DEFAULT_BUSINESS_SETTINGS.paymentGatewayNote,
      defaultCurrency: String(d.defaultCurrency ?? 'BDT'),
      exchangeRateBdt: Number(d.exchangeRateBdt ?? 120),
      flightMarkupPercent: Number(d.flightMarkupPercent ?? 4.5),
      hotelMarkupPercent: Number(d.hotelMarkupPercent ?? 6.0),
      serviceFeeFlat: Number(d.serviceFeeFlat ?? 2),
      taxPercent: Number(d.taxPercent ?? 5.0),
      announcementBanner: d.announcementBanner ? String(d.announcementBanner) : '',
      maintenanceMode: Boolean(d.maintenanceMode),
      allowNewRegistrations: Boolean(d.allowNewRegistrations ?? true),
      updatedBy: String(d.updatedBy ?? 'system'),
      updatedAt: normalizeTimestamp(d.updatedAt),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

const FLIGHT_ENGINE_CFG_KEY = 'mti_flight_engine_cfg';

function readLocalFlightEngineCfg(): {
  enableMultiCityFlights: boolean;
  multiCityMaxLegs: number;
  enableGdsClassMatrix: boolean;
  gdsDefaultSortOrder: 'lowest_first' | 'cabin_order';
} {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      const raw = window.localStorage.getItem(FLIGHT_ENGINE_CFG_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as Record<string, unknown>;
        return {
          enableMultiCityFlights:
            parsed.enableMultiCityFlights !== undefined ? Boolean(parsed.enableMultiCityFlights) : true,
          multiCityMaxLegs:
            typeof parsed.multiCityMaxLegs === 'number'
              ? Math.max(2, Math.min(4, Math.round(parsed.multiCityMaxLegs)))
              : 4,
          enableGdsClassMatrix:
            parsed.enableGdsClassMatrix !== undefined ? Boolean(parsed.enableGdsClassMatrix) : true,
          gdsDefaultSortOrder:
            parsed.gdsDefaultSortOrder === 'cabin_order' ? 'cabin_order' : 'lowest_first',
        };
      }
    }
  } catch {
    // ignore storage access issues
  }
  return {
    enableMultiCityFlights: true,
    multiCityMaxLegs: 4,
    enableGdsClassMatrix: true,
    gdsDefaultSortOrder: 'lowest_first',
  };
}

function writeLocalFlightEngineCfg(cfg: {
  enableMultiCityFlights: boolean;
  multiCityMaxLegs: number;
  enableGdsClassMatrix: boolean;
  gdsDefaultSortOrder: 'lowest_first' | 'cabin_order';
}): void {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.setItem(FLIGHT_ENGINE_CFG_KEY, JSON.stringify(cfg));
    }
  } catch {
    // ignore storage access issues
  }
}

export async function saveGlobalSettings(settings: BusinessSettings): Promise<void> {
  const uid = auth.currentUser?.uid;
  if (!uid) throw new Error('Authentication required.');
  const path = 'settings/global';
  const flightEngineCfg = {
    enableMultiCityFlights: settings.enableMultiCityFlights !== false,
    multiCityMaxLegs: Math.max(2, Math.min(4, Math.round(Number(settings.multiCityMaxLegs ?? 4)))),
    enableGdsClassMatrix: settings.enableGdsClassMatrix !== false,
    gdsDefaultSortOrder: (settings.gdsDefaultSortOrder === 'cabin_order' ? 'cabin_order' : 'lowest_first') as
      | 'lowest_first'
      | 'cabin_order',
  };
  writeLocalFlightEngineCfg(flightEngineCfg);
  const corePayload = {
    id: 'global',
    companyName: clampStr(settings.companyName, 100),
    brandShortName: clampStr(settings.brandShortName ?? 'MTI', 24) || 'MTI',
    supportEmail: clampStr(settings.supportEmail, 200),
    supportPhone: clampStr(settings.supportPhone ?? '+88 09678 332211', 40),
    whatsappNumber: clampStr(settings.whatsappNumber ?? '+880 1711-000000', 40),
    bankAccountInfo: clampStr(settings.bankAccountInfo ?? DEFAULT_BUSINESS_SETTINGS.bankAccountInfo, 400),
    officeAddress1: clampStr(settings.officeAddress1 ?? DEFAULT_BUSINESS_SETTINGS.officeAddress1, 240),
    officeAddress2: clampStr(settings.officeAddress2 ?? DEFAULT_BUSINESS_SETTINGS.officeAddress2, 240),
    officeAddress3: clampStr(settings.officeAddress3 ?? DEFAULT_BUSINESS_SETTINGS.officeAddress3, 240),
    heroHeadline: clampStr(settings.heroHeadline ?? DEFAULT_BUSINESS_SETTINGS.heroHeadline, 160),
    heroSubtitle: clampStr(settings.heroSubtitle ?? DEFAULT_BUSINESS_SETTINGS.heroSubtitle, 300),
    storyTag: clampStr(settings.storyTag ?? 'MTI Stories', 60),
    storyTitle: clampStr(settings.storyTitle ?? 'Season of Travel', 120),
    storySubtitle: clampStr(settings.storySubtitle ?? DEFAULT_BUSINESS_SETTINGS.storySubtitle, 300),
    enableFlights: settings.enableFlights !== false,
    enableHotels: settings.enableHotels !== false,
    enableTours: settings.enableTours !== false,
    enableVisa: settings.enableVisa !== false,
    enableGiftCards: settings.enableGiftCards !== false,
    enabledPaymentMethods: Array.isArray(settings.enabledPaymentMethods)
      ? settings.enabledPaymentMethods.map((item) => clampStr(item, 32)).filter(Boolean).slice(0, 20)
      : DEFAULT_BUSINESS_SETTINGS.enabledPaymentMethods,
    enabledCardNetworks: Array.isArray(settings.enabledCardNetworks)
      ? settings.enabledCardNetworks.map((item) => clampStr(item, 32)).filter(Boolean).slice(0, 12)
      : DEFAULT_BUSINESS_SETTINGS.enabledCardNetworks,
    paymentGatewayNote: clampStr(settings.paymentGatewayNote ?? DEFAULT_BUSINESS_SETTINGS.paymentGatewayNote, 400),
    defaultCurrency: clampStr(settings.defaultCurrency, 8) || 'BDT',
    exchangeRateBdt: Number.isFinite(Number(settings.exchangeRateBdt))
      ? Math.max(1, Math.min(1000, Number(settings.exchangeRateBdt)))
      : DEFAULT_BUSINESS_SETTINGS.exchangeRateBdt,
    flightMarkupPercent: Number.isFinite(Number(settings.flightMarkupPercent))
      ? Math.max(0, Math.min(100, Number(settings.flightMarkupPercent)))
      : DEFAULT_BUSINESS_SETTINGS.flightMarkupPercent,
    hotelMarkupPercent: Number.isFinite(Number(settings.hotelMarkupPercent))
      ? Math.max(0, Math.min(100, Number(settings.hotelMarkupPercent)))
      : DEFAULT_BUSINESS_SETTINGS.hotelMarkupPercent,
    serviceFeeFlat: Number.isFinite(Number(settings.serviceFeeFlat))
      ? Math.max(0, Math.min(5000, Number(settings.serviceFeeFlat)))
      : DEFAULT_BUSINESS_SETTINGS.serviceFeeFlat,
    taxPercent: Number.isFinite(Number(settings.taxPercent))
      ? Math.max(0, Math.min(50, Number(settings.taxPercent)))
      : DEFAULT_BUSINESS_SETTINGS.taxPercent,
    announcementBanner: clampStr(settings.announcementBanner ?? '', 240),
    maintenanceMode: Boolean(settings.maintenanceMode),
    allowNewRegistrations: Boolean(settings.allowNewRegistrations),
    updatedBy: uid,
    updatedAt: serverTimestamp(),
  };
  try {
    try {
      await setDoc(doc(db, 'settings', 'global'), {
        ...corePayload,
        ...flightEngineCfg,
      });
    } catch (innerErr) {
      const code = (innerErr as { code?: string })?.code ?? '';
      if (code.includes('permission-denied')) {
        await setDoc(doc(db, 'settings', 'global'), corePayload);
      } else {
        throw innerErr;
      }
    }
    await writeAuditLog('UPDATE_SETTINGS', 'settings', 'global', 'Updated global branding, CMS, pricing, and system controls');
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

// --- Packages & Tours ---

export async function fetchActivePackages(): Promise<TravelPackage[]> {
  const path = 'packages';
  try {
    const q = query(collection(db, 'packages'), where('active', '==', true), limit(50));
    const snap = await getDocs(q);
    return snap.docs.map((docSnap) => mapPackageDoc(docSnap.id, docSnap.data()));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function fetchAllPackagesAdmin(): Promise<TravelPackage[]> {
  const path = 'packages';
  try {
    const q = query(collection(db, 'packages'), orderBy('createdAt', 'desc'), limit(100));
    const snap = await getDocs(q);
    return snap.docs.map((docSnap) => mapPackageDoc(docSnap.id, docSnap.data()));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

function mapPackageDoc(id: string, d: Record<string, unknown>): TravelPackage {
  return {
    id,
    code: String(d.code ?? ''),
    title: String(d.title ?? ''),
    category: (d.category as TravelPackage['category']) ?? 'corporate_retreat',
    origin: d.origin ? String(d.origin) : '',
    destination: String(d.destination ?? ''),
    durationDays: Number(d.durationDays ?? 3),
    basePrice: Number(d.basePrice ?? 0),
    currency: String(d.currency ?? 'USD'),
    availableSlots: Number(d.availableSlots ?? 0),
    featured: Boolean(d.featured),
    active: Boolean(d.active),
    imageUrl: d.imageUrl ? String(d.imageUrl) : '',
    description: d.description ? String(d.description).replace(/GoZayaan/gi, 'MTI') : '',
    inclusions: d.inclusions ? String(d.inclusions).replace(/GoZayaan/gi, 'MTI') : '',
    exclusions: d.exclusions ? String(d.exclusions).replace(/GoZayaan/gi, 'MTI') : '',
    timingInfo: d.timingInfo ? String(d.timingInfo) : '',
    createdBy: String(d.createdBy ?? ''),
    createdAt: normalizeTimestamp(d.createdAt),
    updatedAt: normalizeTimestamp(d.updatedAt),
  };
}

export async function createPackageDoc(
  input: Omit<TravelPackage, 'id' | 'createdBy' | 'createdAt' | 'updatedAt'>,
): Promise<string> {
  const uid = auth.currentUser?.uid;
  if (!uid) throw new Error('Authentication required.');
  const id = makeSafeId('pkg');
  const path = `packages/${id}`;
  try {
    await setDoc(doc(db, 'packages', id), {
      id,
      code: clampStr(input.code, 32).toUpperCase(),
      title: clampStr(input.title, 160),
      category: input.category,
      origin: clampStr(input.origin, 80),
      destination: clampStr(input.destination, 120),
      durationDays: Math.max(1, Math.min(90, Math.round(input.durationDays))),
      basePrice: Number(input.basePrice),
      currency: clampStr(input.currency, 8) || 'USD',
      availableSlots: Math.max(0, Math.min(10000, Math.round(input.availableSlots))),
      featured: Boolean(input.featured),
      active: Boolean(input.active),
      imageUrl: clampStr(input.imageUrl, 500),
      description: clampStr(input.description, 1200),
      inclusions: clampStr(input.inclusions, 600),
      exclusions: clampStr(input.exclusions, 600),
      timingInfo: clampStr(input.timingInfo, 160),
      createdBy: uid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    await writeAuditLog('CREATE_PACKAGE', 'package', id, `Created package ${input.code}`);
    return id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updatePackageDoc(
  id: string,
  updates: Partial<Omit<TravelPackage, 'id' | 'createdBy' | 'createdAt' | 'updatedAt'>>,
): Promise<void> {
  const path = `packages/${id}`;
  try {
    const payload: Record<string, unknown> = { updatedAt: serverTimestamp() };
    if (updates.code !== undefined) payload.code = clampStr(updates.code, 32).toUpperCase();
    if (updates.title !== undefined) payload.title = clampStr(updates.title, 160);
    if (updates.category !== undefined) payload.category = updates.category;
    if (updates.origin !== undefined) payload.origin = clampStr(updates.origin, 80);
    if (updates.destination !== undefined) payload.destination = clampStr(updates.destination, 120);
    if (updates.durationDays !== undefined) {
      payload.durationDays = Math.max(1, Math.min(90, Math.round(updates.durationDays)));
    }
    if (updates.basePrice !== undefined) payload.basePrice = Number(updates.basePrice);
    if (updates.currency !== undefined) payload.currency = clampStr(updates.currency, 8);
    if (updates.availableSlots !== undefined) {
      payload.availableSlots = Math.max(0, Math.min(10000, Math.round(updates.availableSlots)));
    }
    if (updates.featured !== undefined) payload.featured = Boolean(updates.featured);
    if (updates.active !== undefined) payload.active = Boolean(updates.active);
    if (updates.imageUrl !== undefined) payload.imageUrl = clampStr(updates.imageUrl, 500);
    if (updates.description !== undefined) payload.description = clampStr(updates.description, 1200);
    if (updates.inclusions !== undefined) payload.inclusions = clampStr(updates.inclusions, 600);
    if (updates.exclusions !== undefined) payload.exclusions = clampStr(updates.exclusions, 600);
    if (updates.timingInfo !== undefined) payload.timingInfo = clampStr(updates.timingInfo, 160);

    await updateDoc(doc(db, 'packages', id), payload);
    await writeAuditLog('UPDATE_PACKAGE', 'package', id, `Updated package ${id}`);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deletePackageDoc(id: string): Promise<void> {
  const path = `packages/${id}`;
  try {
    await deleteDoc(doc(db, 'packages', id));
    await writeAuditLog('DELETE_PACKAGE', 'package', id, `Deleted package ${id}`);
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

// --- Promotions / Hot Deals / Coupons ---

function mapPromotionDoc(id: string, d: Record<string, unknown>): Promotion {
  return {
    id,
    code: String(d.code ?? ''),
    title: String(d.title ?? '').replace(/GoZayaan/gi, 'MTI'),
    subtitle: d.subtitle ? String(d.subtitle).replace(/GoZayaan/gi, 'MTI') : '',
    badgeText: d.badgeText ? String(d.badgeText) : '',
    imageUrl: d.imageUrl ? String(d.imageUrl) : '',
    category: (d.category as Promotion['category']) ?? 'flight',
    section: (d.section as Promotion['section']) ?? 'hot_deal',
    discountType: (d.discountType as Promotion['discountType']) ?? 'percent',
    discountValue: Number(d.discountValue ?? 0),
    minSpend: typeof d.minSpend === 'number' ? d.minSpend : 0,
    maxDiscount: typeof d.maxDiscount === 'number' ? d.maxDiscount : 0,
    validUntil: d.validUntil ? String(d.validUntil) : '',
    terms: d.terms ? String(d.terms).replace(/GoZayaan/gi, 'MTI') : '',
    secret: Boolean(d.secret),
    active: Boolean(d.active),
    createdBy: String(d.createdBy ?? ''),
    createdAt: normalizeTimestamp(d.createdAt),
    updatedAt: normalizeTimestamp(d.updatedAt),
  };
}

export async function fetchActivePromotions(): Promise<Promotion[]> {
  const path = 'promotions';
  try {
    const q = query(collection(db, 'promotions'), where('active', '==', true), limit(50));
    const snap = await getDocs(q);
    return snap.docs.map((d) => mapPromotionDoc(d.id, d.data()));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function fetchAllPromotionsAdmin(): Promise<Promotion[]> {
  const path = 'promotions';
  try {
    const q = query(collection(db, 'promotions'), orderBy('createdAt', 'desc'), limit(100));
    const snap = await getDocs(q);
    return snap.docs.map((d) => mapPromotionDoc(d.id, d.data()));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function createPromotionDoc(
  input: Omit<Promotion, 'id' | 'createdBy' | 'createdAt' | 'updatedAt'>,
): Promise<string> {
  const uid = auth.currentUser?.uid;
  if (!uid) throw new Error('Authentication required.');
  const id = makeSafeId('promo');
  const path = `promotions/${id}`;
  try {
    await setDoc(doc(db, 'promotions', id), {
      id,
      code: clampStr(input.code, 40).toUpperCase(),
      title: clampStr(input.title, 160),
      subtitle: clampStr(input.subtitle, 240),
      badgeText: clampStr(input.badgeText, 60),
      imageUrl: clampStr(input.imageUrl, 500),
      category: input.category,
      section: input.section,
      discountType: input.discountType,
      discountValue: Number(input.discountValue),
      minSpend: Number(input.minSpend ?? 0),
      maxDiscount: Number(input.maxDiscount ?? 0),
      validUntil: clampStr(input.validUntil, 40),
      terms: clampStr(input.terms, 600),
      secret: Boolean(input.secret),
      active: Boolean(input.active),
      createdBy: uid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    await writeAuditLog('CREATE_PROMOTION', 'promotion', id, `Created promo ${input.code}`);
    return id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updatePromotionDoc(
  id: string,
  updates: Partial<Omit<Promotion, 'id' | 'createdBy' | 'createdAt' | 'updatedAt'>>,
): Promise<void> {
  const path = `promotions/${id}`;
  try {
    const payload: Record<string, unknown> = { updatedAt: serverTimestamp() };
    if (updates.code !== undefined) payload.code = clampStr(updates.code, 40).toUpperCase();
    if (updates.title !== undefined) payload.title = clampStr(updates.title, 160);
    if (updates.subtitle !== undefined) payload.subtitle = clampStr(updates.subtitle, 240);
    if (updates.badgeText !== undefined) payload.badgeText = clampStr(updates.badgeText, 60);
    if (updates.imageUrl !== undefined) payload.imageUrl = clampStr(updates.imageUrl, 500);
    if (updates.category !== undefined) payload.category = updates.category;
    if (updates.section !== undefined) payload.section = updates.section;
    if (updates.discountType !== undefined) payload.discountType = updates.discountType;
    if (updates.discountValue !== undefined) payload.discountValue = Number(updates.discountValue);
    if (updates.minSpend !== undefined) payload.minSpend = Number(updates.minSpend);
    if (updates.maxDiscount !== undefined) payload.maxDiscount = Number(updates.maxDiscount);
    if (updates.validUntil !== undefined) payload.validUntil = clampStr(updates.validUntil, 40);
    if (updates.terms !== undefined) payload.terms = clampStr(updates.terms, 600);
    if (updates.secret !== undefined) payload.secret = Boolean(updates.secret);
    if (updates.active !== undefined) payload.active = Boolean(updates.active);

    await updateDoc(doc(db, 'promotions', id), payload);
    await writeAuditLog('UPDATE_PROMOTION', 'promotion', id, `Updated promotion ${id}`);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deletePromotionDoc(id: string): Promise<void> {
  const path = `promotions/${id}`;
  try {
    await deleteDoc(doc(db, 'promotions', id));
    await writeAuditLog('DELETE_PROMOTION', 'promotion', id, `Deleted promotion ${id}`);
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

// --- Manual Flight Inventory ---

function mapManualFlightDoc(id: string, d: Record<string, unknown>): ManualFlight {
  return {
    id,
    flightScope: d.flightScope === 'international' ? 'international' : 'domestic',
    airline: String(d.airline ?? ''),
    airlineCode: String(d.airlineCode ?? ''),
    flightNumber: String(d.flightNumber ?? ''),
    aircraft: d.aircraft ? String(d.aircraft) : '',
    origin: String(d.origin ?? 'DAC'),
    originCity: d.originCity ? String(d.originCity) : '',
    originAirport: d.originAirport ? String(d.originAirport) : '',
    destination: String(d.destination ?? 'CXB'),
    destinationCity: d.destinationCity ? String(d.destinationCity) : '',
    destinationAirport: d.destinationAirport ? String(d.destinationAirport) : '',
    departureTime: String(d.departureTime ?? '09:00'),
    arrivalTime: String(d.arrivalTime ?? '10:05'),
    durationMinutes: Number(d.durationMinutes ?? 65),
    stops: Number(d.stops ?? 0),
    cabinClass: String(d.cabinClass ?? 'ECO'),
    basePrice: Number(d.basePrice ?? 0),
    taxAmount: typeof d.taxAmount === 'number' ? d.taxAmount : undefined,
    currency: String(d.currency ?? 'USD'),
    refundable: Boolean(d.refundable),
    baggageAllowance: d.baggageAllowance ? String(d.baggageAllowance) : '',
    availableSeats: Number(d.availableSeats ?? 30),
    active: Boolean(d.active),
    createdBy: String(d.createdBy ?? ''),
    createdAt: normalizeTimestamp(d.createdAt),
    updatedAt: normalizeTimestamp(d.updatedAt),
  };
}

export async function fetchActiveManualFlights(): Promise<ManualFlight[]> {
  const path = 'manual_flights';
  try {
    const q = query(collection(db, 'manual_flights'), where('active', '==', true), limit(100));
    const snap = await getDocs(q);
    return snap.docs.map((d) => mapManualFlightDoc(d.id, d.data()));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function fetchAllManualFlightsAdmin(): Promise<ManualFlight[]> {
  const path = 'manual_flights';
  try {
    const q = query(collection(db, 'manual_flights'), orderBy('createdAt', 'desc'), limit(200));
    const snap = await getDocs(q);
    return snap.docs.map((d) => mapManualFlightDoc(d.id, d.data()));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function createManualFlightDoc(
  input: Omit<ManualFlight, 'id' | 'createdBy' | 'createdAt' | 'updatedAt'>,
): Promise<string> {
  const uid = auth.currentUser?.uid;
  if (!uid) throw new Error('Authentication required.');
  const id = makeSafeId('flt');
  const path = `manual_flights/${id}`;
  const basePrice = Math.max(5, Number(input.basePrice));
  const taxAmount = input.taxAmount !== undefined ? Math.max(0, Number(input.taxAmount)) : Math.round(basePrice * 0.25 * 100) / 100;
  try {
    await setDoc(doc(db, 'manual_flights', id), {
      id,
      flightScope: input.flightScope,
      airline: clampStr(input.airline, 80),
      airlineCode: clampStr(input.airlineCode, 4).toUpperCase(),
      flightNumber: clampStr(input.flightNumber, 20).toUpperCase(),
      aircraft: clampStr(input.aircraft, 60),
      origin: clampStr(input.origin, 4).toUpperCase(),
      originCity: clampStr(input.originCity, 80),
      originAirport: clampStr(input.originAirport, 140),
      destination: clampStr(input.destination, 4).toUpperCase(),
      destinationCity: clampStr(input.destinationCity, 80),
      destinationAirport: clampStr(input.destinationAirport, 140),
      departureTime: clampStr(input.departureTime, 40),
      arrivalTime: clampStr(input.arrivalTime, 40),
      durationMinutes: Math.max(20, Math.min(2400, Math.round(input.durationMinutes))),
      stops: Math.max(0, Math.min(5, Math.round(input.stops))),
      cabinClass: ['ECO', 'PEC', 'BUS', 'FST'].includes(input.cabinClass) ? input.cabinClass : 'ECO',
      basePrice,
      taxAmount,
      currency: clampStr(input.currency, 8) || 'USD',
      refundable: Boolean(input.refundable),
      baggageAllowance: clampStr(input.baggageAllowance, 80),
      availableSeats: Math.max(0, Math.min(600, Math.round(input.availableSeats))),
      active: Boolean(input.active),
      createdBy: uid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    await writeAuditLog('CREATE_MANUAL_FLIGHT', 'manual_flight', id, `Added manual ${input.flightScope} flight ${input.flightNumber} (${input.origin}-${input.destination})`);
    return id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateManualFlightDoc(
  id: string,
  updates: Partial<Omit<ManualFlight, 'id' | 'createdBy' | 'createdAt' | 'updatedAt'>>,
): Promise<void> {
  const path = `manual_flights/${id}`;
  try {
    const payload: Record<string, unknown> = { updatedAt: serverTimestamp() };
    if (updates.flightScope !== undefined) payload.flightScope = updates.flightScope;
    if (updates.airline !== undefined) payload.airline = clampStr(updates.airline, 80);
    if (updates.airlineCode !== undefined) payload.airlineCode = clampStr(updates.airlineCode, 4).toUpperCase();
    if (updates.flightNumber !== undefined) payload.flightNumber = clampStr(updates.flightNumber, 20).toUpperCase();
    if (updates.aircraft !== undefined) payload.aircraft = clampStr(updates.aircraft, 60);
    if (updates.origin !== undefined) payload.origin = clampStr(updates.origin, 4).toUpperCase();
    if (updates.originCity !== undefined) payload.originCity = clampStr(updates.originCity, 80);
    if (updates.originAirport !== undefined) payload.originAirport = clampStr(updates.originAirport, 140);
    if (updates.destination !== undefined) payload.destination = clampStr(updates.destination, 4).toUpperCase();
    if (updates.destinationCity !== undefined) payload.destinationCity = clampStr(updates.destinationCity, 80);
    if (updates.destinationAirport !== undefined) payload.destinationAirport = clampStr(updates.destinationAirport, 140);
    if (updates.departureTime !== undefined) payload.departureTime = clampStr(updates.departureTime, 40);
    if (updates.arrivalTime !== undefined) payload.arrivalTime = clampStr(updates.arrivalTime, 40);
    if (updates.durationMinutes !== undefined) payload.durationMinutes = Math.max(20, Math.min(2400, Math.round(updates.durationMinutes)));
    if (updates.stops !== undefined) payload.stops = Math.max(0, Math.min(5, Math.round(updates.stops)));
    if (updates.cabinClass !== undefined) payload.cabinClass = ['ECO', 'PEC', 'BUS', 'FST'].includes(updates.cabinClass) ? updates.cabinClass : 'ECO';
    if (updates.basePrice !== undefined) payload.basePrice = Math.max(5, Number(updates.basePrice));
    if (updates.taxAmount !== undefined) payload.taxAmount = Math.max(0, Number(updates.taxAmount));
    if (updates.currency !== undefined) payload.currency = clampStr(updates.currency, 8) || 'USD';
    if (updates.refundable !== undefined) payload.refundable = Boolean(updates.refundable);
    if (updates.baggageAllowance !== undefined) payload.baggageAllowance = clampStr(updates.baggageAllowance, 80);
    if (updates.availableSeats !== undefined) payload.availableSeats = Math.max(0, Math.min(600, Math.round(updates.availableSeats)));
    if (updates.active !== undefined) payload.active = Boolean(updates.active);

    await updateDoc(doc(db, 'manual_flights', id), payload);
    await writeAuditLog('UPDATE_MANUAL_FLIGHT', 'manual_flight', id, `Updated manual flight ${id}`);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteManualFlightDoc(id: string): Promise<void> {
  const path = `manual_flights/${id}`;
  try {
    await deleteDoc(doc(db, 'manual_flights', id));
    await writeAuditLog('DELETE_MANUAL_FLIGHT', 'manual_flight', id, `Deleted manual flight ${id}`);
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

// --- Visa Countries ---

function mapVisaCountryDoc(id: string, d: Record<string, unknown>): VisaCountry {
  return {
    id,
    countryCode: String(d.countryCode ?? ''),
    countryName: String(d.countryName ?? ''),
    visaType: String(d.visaType ?? 'Tourist Visa'),
    processingTime: String(d.processingTime ?? ''),
    processingFee: Number(d.processingFee ?? 0),
    currency: String(d.currency ?? 'USD'),
    requirementsSummary: d.requirementsSummary ? String(d.requirementsSummary).replace(/GoZayaan/gi, 'MTI') : '',
    importantNotes: d.importantNotes ? String(d.importantNotes).replace(/GoZayaan/gi, 'MTI') : '',
    active: Boolean(d.active),
    updatedBy: String(d.updatedBy ?? ''),
    createdAt: normalizeTimestamp(d.createdAt),
    updatedAt: normalizeTimestamp(d.updatedAt),
  };
}

export async function fetchActiveVisaCountries(): Promise<VisaCountry[]> {
  const path = 'visa_countries';
  try {
    const q = query(collection(db, 'visa_countries'), where('active', '==', true), limit(50));
    const snap = await getDocs(q);
    return snap.docs.map((d) => mapVisaCountryDoc(d.id, d.data()));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function fetchAllVisaCountriesAdmin(): Promise<VisaCountry[]> {
  const path = 'visa_countries';
  try {
    const q = query(collection(db, 'visa_countries'), orderBy('countryName', 'asc'), limit(100));
    const snap = await getDocs(q);
    return snap.docs.map((d) => mapVisaCountryDoc(d.id, d.data()));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function saveVisaCountryDoc(
  input: Omit<VisaCountry, 'id' | 'createdAt' | 'updatedAt' | 'updatedBy'> & { id?: string },
): Promise<string> {
  const uid = auth.currentUser?.uid;
  if (!uid) throw new Error('Authentication required.');
  const id = input.id && input.id.trim() ? clampStr(input.id, 64) : makeSafeId('visa');
  const path = `visa_countries/${id}`;
  try {
    const ref = doc(db, 'visa_countries', id);
    const existing = await getDoc(ref);
    if (existing.exists()) {
      await updateDoc(ref, {
        countryCode: clampStr(input.countryCode, 8).toUpperCase(),
        countryName: clampStr(input.countryName, 80),
        visaType: clampStr(input.visaType, 60),
        processingTime: clampStr(input.processingTime, 80),
        processingFee: Number(input.processingFee),
        currency: clampStr(input.currency, 8) || 'USD',
        requirementsSummary: clampStr(input.requirementsSummary, 2000),
        importantNotes: clampStr(input.importantNotes, 1000),
        active: Boolean(input.active),
        updatedBy: uid,
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(ref, {
        id,
        countryCode: clampStr(input.countryCode, 8).toUpperCase(),
        countryName: clampStr(input.countryName, 80),
        visaType: clampStr(input.visaType, 60),
        processingTime: clampStr(input.processingTime, 80),
        processingFee: Number(input.processingFee),
        currency: clampStr(input.currency, 8) || 'USD',
        requirementsSummary: clampStr(input.requirementsSummary, 2000),
        importantNotes: clampStr(input.importantNotes, 1000),
        active: Boolean(input.active),
        updatedBy: uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    await writeAuditLog('SAVE_VISA_COUNTRY', 'visa_country', id, `Saved visa config for ${input.countryName}`);
    return id;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function deleteVisaCountryDoc(id: string): Promise<void> {
  const path = `visa_countries/${id}`;
  try {
    await deleteDoc(doc(db, 'visa_countries', id));
    await writeAuditLog('DELETE_VISA_COUNTRY', 'visa_country', id, `Deleted visa country ${id}`);
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

// --- Seed Starter Catalog & Global Settings ---

export async function seedStarterCatalogAndSettings(): Promise<void> {
  const uid = auth.currentUser?.uid;
  if (!uid) throw new Error('Authentication required.');

  const batch = writeBatch(db);
  batch.set(doc(db, 'settings', 'global'), {
    ...DEFAULT_BUSINESS_SETTINGS,
    updatedBy: uid,
    updatedAt: serverTimestamp(),
  });

  for (const pkg of STARTER_PACKAGES) {
    batch.set(doc(db, 'packages', pkg.id), {
      ...pkg,
      createdBy: uid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  }

  for (const promo of STARTER_PROMOTIONS) {
    batch.set(doc(db, 'promotions', promo.id), {
      ...promo,
      createdBy: uid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  }

  for (const visa of STARTER_VISA_COUNTRIES) {
    batch.set(doc(db, 'visa_countries', visa.id), {
      ...visa,
      updatedBy: uid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  }

  for (const flight of STARTER_MANUAL_FLIGHTS) {
    batch.set(doc(db, 'manual_flights', flight.id), {
      ...flight,
      createdBy: uid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  }

  try {
    await batch.commit();
    await writeAuditLog(
      'SEED_CATALOG',
      'packages',
      'starter_batch',
      'Seeded Maliha Travels International (MTI) tours, promotions, visa directory, and global settings',
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'packages/starter_batch');
  }
}

// --- Bookings ---

export async function fetchUserBookings(uid: string): Promise<Booking[]> {
  const path = 'bookings';
  try {
    const q = query(
      collection(db, 'bookings'),
      where('userId', '==', uid),
      limit(100),
    );
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => mapBookingDoc(d.id, d.data()))
      .sort((a, b) => {
        const bMs = typeof b.createdAt === 'number' ? b.createdAt : Date.parse(b.createdAt) || 0;
        const aMs = typeof a.createdAt === 'number' ? a.createdAt : Date.parse(a.createdAt) || 0;
        return bMs - aMs;
      });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function fetchAllBookingsAdmin(): Promise<Booking[]> {
  const path = 'bookings';
  try {
    const q = query(collection(db, 'bookings'), orderBy('createdAt', 'desc'), limit(200));
    const snap = await getDocs(q);
    return snap.docs.map((d) => mapBookingDoc(d.id, d.data()));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

const TICKET_META_REGEX = /\n?\[MTI_PNR\|([^\]]*)\]/;

function extractTicketMeta(rawNotes: string): {
  cleanNotes: string;
  reservationPnr?: string;
  airlinePnr?: string;
  ticketNumber?: string;
  ticketDeliveryStatus?: Booking['ticketDeliveryStatus'];
  ticketDeliveredAt?: string;
} {
  const match = rawNotes.match(TICKET_META_REGEX);
  if (!match) {
    return { cleanNotes: rawNotes };
  }
  const cleanNotes = rawNotes.replace(TICKET_META_REGEX, '').trim();
  const [res = '', air = '', tkt = '', sts = '', at = ''] = match[1].split('|');
  return {
    cleanNotes,
    reservationPnr: res || undefined,
    airlinePnr: air || undefined,
    ticketNumber: tkt || undefined,
    ticketDeliveryStatus:
      sts === 'issued' || sts === 'delivered' || sts === 'pending' ? sts : undefined,
    ticketDeliveredAt: at || undefined,
  };
}

const VALID_PASSENGER_TITLES = new Set(['MR.', 'MS.', 'MRS.', 'MSTR.', 'MISS']);
const VALID_PAX_TYPES = new Set(['ADULT', 'CHILD', 'INFANT']);

export function sanitizeBookingPassengers(
  passengers: BookingPassenger[] | undefined,
): BookingPassenger[] {
  if (!Array.isArray(passengers) || passengers.length === 0) return [];
  return passengers.slice(0, 20).map((p) => {
    const titleRaw = String(p.title ?? 'MR.').toUpperCase();
    const title = (VALID_PASSENGER_TITLES.has(titleRaw) ? titleRaw : 'MR.') as BookingPassenger['title'];
    const paxRaw = String(p.paxType ?? 'ADULT').toUpperCase();
    const paxType = (VALID_PAX_TYPES.has(paxRaw) ? paxRaw : 'ADULT') as BookingPassenger['paxType'];
    const clean: BookingPassenger = {
      title,
      paxType,
      firstName: clampStr(p.firstName, 80) || 'Traveler',
      lastName: clampStr(p.lastName, 80) || 'Guest',
    };
    if (p.dob) clean.dob = clampStr(p.dob, 32);
    if (p.gender) clean.gender = clampStr(p.gender, 24);
    if (p.nationality) clean.nationality = clampStr(p.nationality, 80);
    if (p.passportNumber) clean.passportNumber = clampStr(p.passportNumber, 40).toUpperCase();
    if (p.passportExpiry) clean.passportExpiry = clampStr(p.passportExpiry, 32);
    if (p.passportCountry) clean.passportCountry = clampStr(p.passportCountry, 80);
    if (p.frequentFlyer) clean.frequentFlyer = clampStr(p.frequentFlyer, 60);
    if (p.mealPreference) clean.mealPreference = clampStr(p.mealPreference, 40);
    if (p.seatPreference) clean.seatPreference = clampStr(p.seatPreference, 40);
    return clean;
  });
}

function mapBookingDoc(id: string, d: Record<string, unknown>): Booking {
  const rawNotes = d.notes ? String(d.notes) : '';
  const meta = extractTicketMeta(rawNotes);
  const reservationPnr = d.reservationPnr ? String(d.reservationPnr) : meta.reservationPnr || '';
  const airlinePnr = d.airlinePnr ? String(d.airlinePnr) : meta.airlinePnr || '';
  const ticketNumber = d.ticketNumber ? String(d.ticketNumber) : meta.ticketNumber || '';
  const ticketDeliveryStatus =
    d.ticketDeliveryStatus === 'issued' || d.ticketDeliveryStatus === 'delivered'
      ? d.ticketDeliveryStatus
      : meta.ticketDeliveryStatus ?? 'pending';
  const ticketDeliveredAt = d.ticketDeliveredAt ? String(d.ticketDeliveredAt) : meta.ticketDeliveredAt || '';
  const passengers = Array.isArray(d.passengers)
    ? sanitizeBookingPassengers(d.passengers as BookingPassenger[])
    : undefined;

  return {
    id,
    bookingRef: String(d.bookingRef ?? ''),
    userId: String(d.userId ?? ''),
    customerName: String(d.customerName ?? ''),
    customerEmail: String(d.customerEmail ?? ''),
    customerPhone: d.customerPhone ? String(d.customerPhone) : '',
    bookingType: (d.bookingType as Booking['bookingType']) ?? 'flight',
    title: String(d.title ?? ''),
    subtitle: d.subtitle ? String(d.subtitle) : '',
    origin: d.origin ? String(d.origin) : '',
    destination: String(d.destination ?? ''),
    checkInDate: String(d.checkInDate ?? ''),
    checkOutDate: d.checkOutDate ? String(d.checkOutDate) : '',
    travelersCount: Number(d.travelersCount ?? 1),
    ...(passengers && passengers.length > 0 ? { passengers } : {}),
    baseAmount: Number(d.baseAmount ?? 0),
    markupAmount: Number(d.markupAmount ?? 0),
    taxAmount: Number(d.taxAmount ?? 0),
    discountAmount: typeof d.discountAmount === 'number' ? d.discountAmount : 0,
    totalAmount: Number(d.totalAmount ?? 0),
    currency: String(d.currency ?? 'USD'),
    provider: String(d.provider ?? ''),
    externalRef: d.externalRef ? String(d.externalRef) : '',
    reservationPnr,
    airlinePnr,
    ticketNumber,
    airlineManageUrl: d.airlineManageUrl ? String(d.airlineManageUrl) : '',
    airlineTicketUrl: d.airlineTicketUrl ? String(d.airlineTicketUrl) : '',
    ticketDeliveryStatus,
    ticketDeliveredAt,
    promoCode: d.promoCode ? String(d.promoCode) : '',
    paymentMethod: d.paymentMethod ? String(d.paymentMethod) : '',
    addonsSummary: d.addonsSummary ? String(d.addonsSummary) : '',
    status: (d.status as BookingStatus) ?? 'pending',
    paymentStatus: (d.paymentStatus as PaymentStatus) ?? 'unpaid',
    notes: meta.cleanNotes,
    itineraryMeta: d.itineraryMeta ? String(d.itineraryMeta) : '',
    createdAt: normalizeTimestamp(d.createdAt),
    updatedAt: normalizeTimestamp(d.updatedAt),
  };
}

export async function createBookingDoc(
  input: Omit<Booking, 'id' | 'createdAt' | 'updatedAt'>,
): Promise<string> {
  const id = makeSafeId('bk');
  const path = `bookings/${id}`;
  try {
    const cleanPassengers = sanitizeBookingPassengers(input.passengers);
    const rawRef = clampStr(input.bookingRef, 32);
    const bookingRef = rawRef.length >= 4 ? rawRef : `INVWE${Date.now().toString().slice(-8)}`;
    const rawTitle = clampStr(input.title, 180);
    const title = rawTitle.length >= 2 ? rawTitle : 'Travel Booking';
    const rawProvider = clampStr(input.provider, 60);
    const provider = rawProvider.length >= 2 ? rawProvider : 'MTI Desk';
    const rawCurrency = clampStr(input.currency, 8).toUpperCase();
    const currency = rawCurrency.length >= 3 ? rawCurrency : 'USD';
    const rawCheckIn = clampStr(input.checkInDate, 32);
    const checkInDate = rawCheckIn.length >= 4 ? rawCheckIn : new Date().toISOString().slice(0, 10);
    const rawEmail = clampStr(input.customerEmail, 200);
    const customerEmail = rawEmail.length >= 3 ? rawEmail : 'traveler@malihatravels.com';

    const payload: Record<string, unknown> = {
      id,
      bookingRef,
      userId: clampStr(input.userId, 128) || auth.currentUser?.uid || 'guest',
      customerName: clampStr(input.customerName, 100) || 'Traveler',
      customerEmail,
      customerPhone: clampStr(input.customerPhone, 32),
      bookingType: input.bookingType,
      title,
      subtitle: clampStr(input.subtitle, 220),
      origin: clampStr(input.origin, 80),
      destination: clampStr(input.destination, 120) || 'Global',
      checkInDate,
      checkOutDate: clampStr(input.checkOutDate, 32),
      travelersCount: Math.max(1, Math.min(20, Math.round(input.travelersCount || 1))),
      baseAmount: Number.isFinite(Number(input.baseAmount)) ? Math.min(100000000, Math.max(0, Number(input.baseAmount))) : 0,
      markupAmount: Number.isFinite(Number(input.markupAmount)) ? Math.min(50000000, Math.max(0, Number(input.markupAmount))) : 0,
      taxAmount: Number.isFinite(Number(input.taxAmount)) ? Math.min(50000000, Math.max(0, Number(input.taxAmount))) : 0,
      discountAmount: Number.isFinite(Number(input.discountAmount)) ? Math.min(50000000, Math.max(0, Number(input.discountAmount))) : 0,
      totalAmount: Number.isFinite(Number(input.totalAmount)) ? Math.min(200000000, Math.max(0, Number(input.totalAmount))) : 0,
      currency,
      provider,
      externalRef: clampStr(input.externalRef, 120),
      promoCode: clampStr(input.promoCode, 40),
      paymentMethod: clampStr(input.paymentMethod, 60),
      addonsSummary: clampStr(input.addonsSummary, 240),
      status: input.status,
      paymentStatus: input.paymentStatus,
      notes: clampStr(input.notes, 500),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    if (cleanPassengers.length > 0) payload.passengers = cleanPassengers;
    if (input.itineraryMeta) payload.itineraryMeta = clampStr(input.itineraryMeta, 2400);
    if (input.reservationPnr) payload.reservationPnr = clampStr(input.reservationPnr, 40).toUpperCase();
    if (input.airlinePnr) payload.airlinePnr = clampStr(input.airlinePnr, 40).toUpperCase();
    if (input.ticketNumber) payload.ticketNumber = clampStr(input.ticketNumber, 120);
    if (input.airlineManageUrl) payload.airlineManageUrl = clampStr(input.airlineManageUrl, 500);
    if (input.airlineTicketUrl) payload.airlineTicketUrl = clampStr(input.airlineTicketUrl, 500);
    if (input.ticketDeliveryStatus && input.ticketDeliveryStatus !== 'pending') {
      payload.ticketDeliveryStatus = input.ticketDeliveryStatus;
    }
    if (input.ticketDeliveredAt) payload.ticketDeliveredAt = clampStr(input.ticketDeliveredAt, 40);
    await setDoc(doc(db, 'bookings', id), payload);
    return id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function cancelBookingCustomer(id: string, reason: string): Promise<void> {
  const path = `bookings/${id}`;
  try {
    await updateDoc(doc(db, 'bookings', id), {
      status: 'cancelled',
      notes: clampStr(reason || 'Cancelled by traveler', 500),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function submitBookingPaymentCustomer(
  id: string,
  input: { paymentMethod: string; notes: string },
): Promise<void> {
  const path = `bookings/${id}`;
  try {
    await updateDoc(doc(db, 'bookings', id), {
      paymentMethod: clampStr(input.paymentMethod, 60) || 'Online Payment',
      notes: clampStr(input.notes, 500),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function updateBookingAdmin(
  id: string,
  updates: Partial<{
    customerName: string;
    customerEmail: string;
    customerPhone: string;
    bookingType: Booking['bookingType'];
    title: string;
    subtitle: string;
    origin: string;
    destination: string;
    checkInDate: string;
    checkOutDate: string;
    travelersCount: number;
    baseAmount: number;
    markupAmount: number;
    taxAmount: number;
    discountAmount: number;
    totalAmount: number;
    provider: string;
    externalRef: string;
    reservationPnr: string;
    airlinePnr: string;
    ticketNumber: string;
    airlineManageUrl: string;
    airlineTicketUrl: string;
    ticketDeliveryStatus: Booking['ticketDeliveryStatus'];
    ticketDeliveredAt: string;
    promoCode: string;
    paymentMethod: string;
    addonsSummary: string;
    status: BookingStatus;
    paymentStatus: PaymentStatus;
    notes: string;
  }>,
): Promise<void> {
  const path = `bookings/${id}`;
  try {
    const corePayload: Record<string, unknown> = { updatedAt: serverTimestamp() };
    if (updates.customerName !== undefined) corePayload.customerName = clampStr(updates.customerName, 100);
    if (updates.customerEmail !== undefined) corePayload.customerEmail = clampStr(updates.customerEmail, 200);
    if (updates.customerPhone !== undefined) corePayload.customerPhone = clampStr(updates.customerPhone, 32);
    if (updates.bookingType !== undefined) corePayload.bookingType = updates.bookingType;
    if (updates.title !== undefined) corePayload.title = clampStr(updates.title, 180);
    if (updates.subtitle !== undefined) corePayload.subtitle = clampStr(updates.subtitle, 220);
    if (updates.origin !== undefined) corePayload.origin = clampStr(updates.origin, 80);
    if (updates.destination !== undefined) corePayload.destination = clampStr(updates.destination, 120);
    if (updates.checkInDate !== undefined) corePayload.checkInDate = clampStr(updates.checkInDate, 32);
    if (updates.checkOutDate !== undefined) corePayload.checkOutDate = clampStr(updates.checkOutDate, 32);
    if (updates.travelersCount !== undefined) {
      corePayload.travelersCount = Math.max(1, Math.min(20, Math.round(updates.travelersCount)));
    }
    if (updates.baseAmount !== undefined) corePayload.baseAmount = Math.max(0, Number(updates.baseAmount));
    if (updates.markupAmount !== undefined) corePayload.markupAmount = Math.max(0, Number(updates.markupAmount));
    if (updates.taxAmount !== undefined) corePayload.taxAmount = Math.max(0, Number(updates.taxAmount));
    if (updates.discountAmount !== undefined) corePayload.discountAmount = Math.max(0, Number(updates.discountAmount));
    if (updates.totalAmount !== undefined) corePayload.totalAmount = Math.max(0, Number(updates.totalAmount));
    if (updates.provider !== undefined) corePayload.provider = clampStr(updates.provider, 60);
    if (updates.externalRef !== undefined) corePayload.externalRef = clampStr(updates.externalRef, 120);
    if (
      updates.externalRef === undefined &&
      (updates.reservationPnr !== undefined || updates.airlinePnr !== undefined)
    ) {
      const combined = [
        updates.reservationPnr ? clampStr(updates.reservationPnr, 40).toUpperCase() : '',
        updates.airlinePnr ? clampStr(updates.airlinePnr, 40).toUpperCase() : '',
      ]
        .filter(Boolean)
        .join(' / ');
      if (combined) {
        corePayload.externalRef = clampStr(combined, 120);
      }
    }
    if (updates.promoCode !== undefined) corePayload.promoCode = clampStr(updates.promoCode, 40);
    if (updates.paymentMethod !== undefined) corePayload.paymentMethod = clampStr(updates.paymentMethod, 60);
    if (updates.addonsSummary !== undefined) corePayload.addonsSummary = clampStr(updates.addonsSummary, 240);
    if (updates.status !== undefined) corePayload.status = updates.status;
    if (updates.paymentStatus !== undefined) corePayload.paymentStatus = updates.paymentStatus;
    if (updates.notes !== undefined) corePayload.notes = clampStr(updates.notes, 500);

    const extendedPayload: Record<string, unknown> = { ...corePayload };
    if (updates.reservationPnr !== undefined) {
      extendedPayload.reservationPnr = clampStr(updates.reservationPnr, 40).toUpperCase();
    }
    if (updates.airlinePnr !== undefined) {
      extendedPayload.airlinePnr = clampStr(updates.airlinePnr, 40).toUpperCase();
    }
    if (updates.ticketNumber !== undefined) {
      extendedPayload.ticketNumber = clampStr(updates.ticketNumber, 120);
    }
    if (updates.airlineManageUrl !== undefined) {
      extendedPayload.airlineManageUrl = clampStr(updates.airlineManageUrl, 500);
    }
    if (updates.airlineTicketUrl !== undefined) {
      extendedPayload.airlineTicketUrl = clampStr(updates.airlineTicketUrl, 500);
    }
    if (updates.ticketDeliveryStatus !== undefined) {
      extendedPayload.ticketDeliveryStatus = updates.ticketDeliveryStatus;
    }
    if (updates.ticketDeliveredAt !== undefined) {
      extendedPayload.ticketDeliveredAt = clampStr(updates.ticketDeliveredAt, 40);
    }

    try {
      await updateDoc(doc(db, 'bookings', id), extendedPayload);
    } catch (innerErr) {
      const code = (innerErr as { code?: string })?.code ?? '';
      const hasTicketFields =
        updates.reservationPnr !== undefined ||
        updates.airlinePnr !== undefined ||
        updates.ticketNumber !== undefined ||
        updates.ticketDeliveryStatus !== undefined ||
        updates.ticketDeliveredAt !== undefined;
      if (code.includes('permission-denied') && hasTicketFields) {
        const res = clampStr(updates.reservationPnr ?? '', 40).replace(/\|/g, '/').toUpperCase();
        const air = clampStr(updates.airlinePnr ?? '', 40).replace(/\|/g, '/').toUpperCase();
        const tkt = clampStr(updates.ticketNumber ?? '', 80).replace(/\|/g, '/');
        const sts = updates.ticketDeliveryStatus ?? 'pending';
        const at = clampStr(updates.ticketDeliveredAt ?? '', 40).replace(/\|/g, '/');
        const tag = `[MTI_PNR|${res}|${air}|${tkt}|${sts}|${at}]`;
        const baseNotes = clampStr((updates.notes ?? '').replace(TICKET_META_REGEX, '').trim(), 280);
        corePayload.notes = clampStr(baseNotes ? `${baseNotes}\n${tag}` : tag, 500);
        await updateDoc(doc(db, 'bookings', id), corePayload);
      } else {
        throw innerErr;
      }
    }
    const pnrLog =
      updates.reservationPnr || updates.airlinePnr || updates.ticketNumber
        ? `PNR/Ticket: ${[updates.reservationPnr, updates.airlinePnr, updates.ticketNumber].filter(Boolean).join(' · ')}`
        : updates.status ?? 'edited fields';
    await writeAuditLog('UPDATE_BOOKING', 'booking', id, `Updated booking ${id} (${pnrLog})`);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteBookingAdmin(id: string): Promise<void> {
  const path = `bookings/${id}`;
  try {
    await deleteDoc(doc(db, 'bookings', id));
    await writeAuditLog('DELETE_BOOKING', 'booking', id, `Deleted booking ${id}`);
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

// --- Saved Travelers & Wishlist ---

export async function fetchUserTravelers(uid: string): Promise<SavedTraveler[]> {
  const path = `users/${uid}/travelers`;
  try {
    const q = query(collection(db, 'users', uid, 'travelers'), orderBy('createdAt', 'desc'), limit(50));
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const data = d.data();
      return {
        id: d.id,
        userId: String(data.userId ?? uid),
        title: (data.title as SavedTraveler['title']) ?? 'MR.',
        firstName: String(data.firstName ?? ''),
        lastName: String(data.lastName ?? ''),
        dob: data.dob ? String(data.dob) : '',
        nationality: String(data.nationality ?? 'Bangladesh'),
        passportNumber: data.passportNumber ? String(data.passportNumber) : '',
        passportExpiry: data.passportExpiry ? String(data.passportExpiry) : '',
        frequentFlyer: data.frequentFlyer ? String(data.frequentFlyer) : '',
        createdAt: normalizeTimestamp(data.createdAt),
        updatedAt: normalizeTimestamp(data.updatedAt),
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function saveTravelerDoc(
  uid: string,
  input: Omit<SavedTraveler, 'id' | 'userId' | 'createdAt' | 'updatedAt'> & { id?: string },
): Promise<string> {
  const id = input.id?.trim() ? clampStr(input.id, 64) : makeSafeId('trv');
  const path = `users/${uid}/travelers/${id}`;
  try {
    const ref = doc(db, 'users', uid, 'travelers', id);
    const snap = await getDoc(ref);
    if (snap.exists()) {
      await updateDoc(ref, {
        title: input.title,
        firstName: clampStr(input.firstName, 80),
        lastName: clampStr(input.lastName, 80),
        dob: clampStr(input.dob, 32),
        nationality: clampStr(input.nationality, 80) || 'Bangladesh',
        passportNumber: clampStr(input.passportNumber, 40),
        passportExpiry: clampStr(input.passportExpiry, 32),
        frequentFlyer: clampStr(input.frequentFlyer, 60),
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(ref, {
        id,
        userId: uid,
        title: input.title,
        firstName: clampStr(input.firstName, 80),
        lastName: clampStr(input.lastName, 80),
        dob: clampStr(input.dob, 32),
        nationality: clampStr(input.nationality, 80) || 'Bangladesh',
        passportNumber: clampStr(input.passportNumber, 40),
        passportExpiry: clampStr(input.passportExpiry, 32),
        frequentFlyer: clampStr(input.frequentFlyer, 60),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    return id;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function deleteTravelerDoc(uid: string, id: string): Promise<void> {
  const path = `users/${uid}/travelers/${id}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'travelers', id));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function fetchSavedItems(uid: string): Promise<SavedItem[]> {
  const path = `users/${uid}/saved`;
  try {
    const q = query(collection(db, 'users', uid, 'saved'), orderBy('createdAt', 'desc'), limit(50));
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const data = d.data();
      return {
        id: d.id,
        userId: String(data.userId ?? uid),
        itemType: (data.itemType as SavedItem['itemType']) ?? 'hotel',
        title: String(data.title ?? ''),
        subtitle: data.subtitle ? String(data.subtitle) : '',
        price: Number(data.price ?? 0),
        currency: String(data.currency ?? 'USD'),
        imageUrl: data.imageUrl ? String(data.imageUrl) : '',
        createdAt: normalizeTimestamp(data.createdAt),
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function saveItemDoc(
  uid: string,
  input: Omit<SavedItem, 'userId' | 'createdAt'>,
): Promise<void> {
  const id = clampStr(input.id.replace(/[^a-zA-Z0-9_-]/g, '_'), 80) || makeSafeId('sav');
  const path = `users/${uid}/saved/${id}`;
  try {
    await setDoc(doc(db, 'users', uid, 'saved', id), {
      id,
      userId: uid,
      itemType: input.itemType,
      title: clampStr(input.title, 180),
      subtitle: clampStr(input.subtitle, 220),
      price: Number(input.price),
      currency: clampStr(input.currency, 8) || 'USD',
      imageUrl: clampStr(input.imageUrl, 500),
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function deleteSavedItemDoc(uid: string, id: string): Promise<void> {
  const path = `users/${uid}/saved/${id}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'saved', id));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

// --- Inquiries (Visa Assistance, Tour Consultation, Custom Tour, Chat) ---

function mapInquiryDoc(id: string, d: Record<string, unknown>): Inquiry {
  return {
    id,
    userId: String(d.userId ?? ''),
    inquiryType: (d.inquiryType as Inquiry['inquiryType']) ?? 'support_chat',
    name: String(d.name ?? ''),
    email: String(d.email ?? ''),
    phone: d.phone ? String(d.phone) : '',
    countryOrDestination: d.countryOrDestination ? String(d.countryOrDestination) : '',
    preferredDate: d.preferredDate ? String(d.preferredDate) : '',
    message: d.message ? String(d.message) : '',
    status: (d.status as Inquiry['status']) ?? 'new',
    adminNotes: d.adminNotes ? String(d.adminNotes) : '',
    createdAt: normalizeTimestamp(d.createdAt),
    updatedAt: normalizeTimestamp(d.updatedAt),
  };
}

export async function createInquiryDoc(
  input: Omit<Inquiry, 'id' | 'status' | 'adminNotes' | 'createdAt' | 'updatedAt'>,
): Promise<string> {
  const id = makeSafeId('inq');
  const path = `inquiries/${id}`;
  try {
    await setDoc(doc(db, 'inquiries', id), {
      id,
      userId: clampStr(input.userId, 128),
      inquiryType: input.inquiryType,
      name: clampStr(input.name, 100),
      email: clampStr(input.email, 200),
      phone: clampStr(input.phone, 32),
      countryOrDestination: clampStr(input.countryOrDestination, 120),
      preferredDate: clampStr(input.preferredDate, 40),
      message: clampStr(input.message, 1000),
      status: 'new',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function fetchAllInquiriesAdmin(): Promise<Inquiry[]> {
  const path = 'inquiries';
  try {
    const q = query(collection(db, 'inquiries'), orderBy('createdAt', 'desc'), limit(200));
    const snap = await getDocs(q);
    return snap.docs.map((d) => mapInquiryDoc(d.id, d.data()));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function updateInquiryAdmin(
  id: string,
  updates: { status?: Inquiry['status']; adminNotes?: string },
): Promise<void> {
  const path = `inquiries/${id}`;
  try {
    const payload: Record<string, unknown> = { updatedAt: serverTimestamp() };
    if (updates.status !== undefined) payload.status = updates.status;
    if (updates.adminNotes !== undefined) payload.adminNotes = clampStr(updates.adminNotes, 500);
    await updateDoc(doc(db, 'inquiries', id), payload);
    await writeAuditLog('UPDATE_INQUIRY', 'inquiry', id, `Updated inquiry ${id} -> ${updates.status ?? 'notes'}`);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteInquiryAdmin(id: string): Promise<void> {
  const path = `inquiries/${id}`;
  try {
    await deleteDoc(doc(db, 'inquiries', id));
    await writeAuditLog('DELETE_INQUIRY', 'inquiry', id, `Deleted inquiry ${id}`);
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

// --- Reviews ---

function mapReviewDoc(id: string, d: Record<string, unknown>): Review {
  return {
    id,
    userId: String(d.userId ?? ''),
    authorName: String(d.authorName ?? ''),
    targetType: (d.targetType as Review['targetType']) ?? 'hotel',
    targetTitle: String(d.targetTitle ?? ''),
    rating: Number(d.rating ?? 5),
    comment: String(d.comment ?? ''),
    status: (d.status as Review['status']) ?? 'published',
    createdAt: normalizeTimestamp(d.createdAt),
    updatedAt: normalizeTimestamp(d.updatedAt),
  };
}

export async function fetchUserReviews(uid: string): Promise<Review[]> {
  const path = 'reviews';
  try {
    const q = query(
      collection(db, 'reviews'),
      where('userId', '==', uid),
      limit(50),
    );
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => mapReviewDoc(d.id, d.data()))
      .sort((a, b) => {
        const bMs = typeof b.createdAt === 'number' ? b.createdAt : Date.parse(b.createdAt) || 0;
        const aMs = typeof a.createdAt === 'number' ? a.createdAt : Date.parse(a.createdAt) || 0;
        return bMs - aMs;
      });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function createReviewDoc(
  input: Omit<Review, 'id' | 'status' | 'createdAt' | 'updatedAt'>,
): Promise<string> {
  const id = makeSafeId('rev');
  const path = `reviews/${id}`;
  try {
    await setDoc(doc(db, 'reviews', id), {
      id,
      userId: clampStr(input.userId, 128),
      authorName: clampStr(input.authorName, 100),
      targetType: input.targetType,
      targetTitle: clampStr(input.targetTitle, 160),
      rating: Math.max(1, Math.min(5, Number(input.rating))),
      comment: clampStr(input.comment, 600),
      status: 'published',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function fetchAllReviewsAdmin(): Promise<Review[]> {
  const path = 'reviews';
  try {
    const q = query(collection(db, 'reviews'), orderBy('createdAt', 'desc'), limit(200));
    const snap = await getDocs(q);
    return snap.docs.map((d) => mapReviewDoc(d.id, d.data()));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function updateReviewStatusAdmin(
  id: string,
  status: Review['status'],
): Promise<void> {
  const path = `reviews/${id}`;
  try {
    await updateDoc(doc(db, 'reviews', id), {
      status,
      updatedAt: serverTimestamp(),
    });
    await writeAuditLog('MODERATE_REVIEW', 'review', id, `Set review ${id} status=${status}`);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteReviewDoc(id: string): Promise<void> {
  const path = `reviews/${id}`;
  try {
    await deleteDoc(doc(db, 'reviews', id));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

// --- Users & RBAC ---

export async function fetchAllUsersAdmin(): Promise<UserProfile[]> {
  const path = 'users';
  try {
    const q = query(collection(db, 'users'), orderBy('createdAt', 'desc'), limit(200));
    const snap = await getDocs(q);
    return snap.docs.map((d) => mapUserProfile(d.id, d.data()));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function updateUserRoleAndStatusAdmin(
  targetUser: UserProfile,
  updates: { role?: UserRole; accountStatus?: AccountStatus; loyaltyTier?: LoyaltyTier; loyaltyPoints?: number },
): Promise<void> {
  const actorUid = auth.currentUser?.uid;
  if (!actorUid) throw new Error('Authentication required.');
  const path = `users/${targetUser.uid}`;
  try {
    const nextRole = updates.role ?? targetUser.role;
    const nextStatus = updates.accountStatus ?? targetUser.accountStatus;

    const payload: Record<string, unknown> = {
      role: nextRole,
      accountStatus: nextStatus,
      updatedAt: serverTimestamp(),
    };
    if (updates.loyaltyTier !== undefined) payload.loyaltyTier = updates.loyaltyTier;
    if (updates.loyaltyPoints !== undefined) payload.loyaltyPoints = Math.max(0, Math.round(updates.loyaltyPoints));

    await updateDoc(doc(db, 'users', targetUser.uid), payload);

    if (updates.role !== undefined) {
      const adminRef = doc(db, 'admins', targetUser.uid);
      if (nextRole === 'admin') {
        await setDoc(adminRef, {
          uid: targetUser.uid,
          email: targetUser.email,
          grantedBy: actorUid,
          createdAt: serverTimestamp(),
        });
      } else if (targetUser.uid !== actorUid) {
        const adminSnap = await getDoc(adminRef);
        if (adminSnap.exists()) {
          await deleteDoc(adminRef);
        }
      }
    }

    await writeAuditLog(
      'UPDATE_USER_RBAC',
      'user',
      targetUser.uid,
      `Set ${targetUser.email} role=${nextRole}, status=${nextStatus}`,
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

// --- Admin-Only Staff & Manager Account Provisioning ---

export async function fetchStaffInvitesAdmin(): Promise<StaffInvite[]> {
  const path = 'staff_invites';
  try {
    const q = query(collection(db, 'staff_invites'), orderBy('updatedAt', 'desc'), limit(200));
    const snap = await getDocs(q);
    return snap.docs.map((d) => mapStaffInviteDoc(d.id, d.data()));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function saveStaffInviteAdmin(input: {
  email: string;
  displayName?: string;
  fullName?: string;
  role: 'staff' | 'manager';
  department?: string;
  active: boolean;
}): Promise<string> {
  const actorUid = auth.currentUser?.uid;
  if (!actorUid) throw new Error('Admin authentication required.');
  const emailKey = normalizeInviteEmailKey(input.email);
  if (!emailKey) {
    throw new Error('Please enter a valid email address for the staff or manager account.');
  }
  const path = `staff_invites/${emailKey}`;
  try {
    const ref = doc(db, 'staff_invites', emailKey);
    const snap = await getDoc(ref);
    const cleanDisplayName =
      clampStr(input.displayName ?? input.fullName ?? '', 100) || emailKey.split('@')[0];
    const assignedRole = input.role === 'manager' ? 'manager' : 'staff';
    const cleanDepartment = clampStr(input.department ?? '', 80);
    if (snap.exists()) {
      await updateDoc(ref, {
        displayName: cleanDisplayName,
        role: assignedRole,
        department: cleanDepartment,
        active: Boolean(input.active),
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(ref, {
        id: emailKey,
        email: emailKey,
        displayName: cleanDisplayName,
        role: assignedRole,
        department: cleanDepartment,
        active: Boolean(input.active),
        createdBy: actorUid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    await writeAuditLog(
      'UPSERT_STAFF_INVITE',
      'staff_invite',
      emailKey,
      `Provisioned ${assignedRole} invite for ${emailKey} (active=${Boolean(input.active)})`,
    );
    return emailKey;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function deleteStaffInviteAdmin(emailKey: string): Promise<void> {
  const cleanKey = normalizeInviteEmailKey(emailKey);
  if (!cleanKey) return;
  const path = `staff_invites/${cleanKey}`;
  try {
    await deleteDoc(doc(db, 'staff_invites', cleanKey));
    await writeAuditLog('DELETE_STAFF_INVITE', 'staff_invite', cleanKey, `Revoked staff invite ${cleanKey}`);
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function updateOwnProfile(
  uid: string,
  updates: Partial<
    Pick<
      UserProfile,
      | 'displayName'
      | 'phone'
      | 'company'
      | 'avatarUrl'
      | 'firstName'
      | 'lastName'
      | 'dob'
      | 'nid'
      | 'gender'
      | 'maritalStatus'
      | 'presentAddress'
      | 'permanentAddress'
      | 'passportNumber'
      | 'passportExpiry'
      | 'passportCountry'
      | 'emergencyContact'
      | 'nationality'
      | 'religion'
      | 'preferredLanguage'
    >
  >,
): Promise<void> {
  const path = `users/${uid}`;
  try {
    const payload: Record<string, unknown> = { updatedAt: serverTimestamp() };
    if (updates.displayName !== undefined) {
      const cleanName = clampStr(updates.displayName, 100);
      if (cleanName) payload.displayName = cleanName;
    }
    if (updates.phone !== undefined) payload.phone = clampStr(updates.phone, 32);
    if (updates.company !== undefined) payload.company = clampStr(updates.company, 120);
    if (updates.avatarUrl !== undefined) payload.avatarUrl = clampStr(updates.avatarUrl, 500);
    if (updates.firstName !== undefined) payload.firstName = clampStr(updates.firstName, 80);
    if (updates.lastName !== undefined) payload.lastName = clampStr(updates.lastName, 80);
    if (updates.dob !== undefined) payload.dob = clampStr(updates.dob, 32);
    if (updates.nid !== undefined) payload.nid = clampStr(updates.nid, 40);
    if (updates.gender !== undefined) payload.gender = clampStr(updates.gender, 24);
    if (updates.maritalStatus !== undefined) payload.maritalStatus = clampStr(updates.maritalStatus, 24);
    if (updates.presentAddress !== undefined) payload.presentAddress = clampStr(updates.presentAddress, 240);
    if (updates.permanentAddress !== undefined) payload.permanentAddress = clampStr(updates.permanentAddress, 240);
    if (updates.passportNumber !== undefined) payload.passportNumber = clampStr(updates.passportNumber, 40);
    if (updates.passportExpiry !== undefined) payload.passportExpiry = clampStr(updates.passportExpiry, 32);
    if (updates.passportCountry !== undefined) payload.passportCountry = clampStr(updates.passportCountry, 80);
    if (updates.emergencyContact !== undefined) payload.emergencyContact = clampStr(updates.emergencyContact, 64);
    if (updates.nationality !== undefined) payload.nationality = clampStr(updates.nationality, 80);
    if (updates.religion !== undefined) payload.religion = clampStr(updates.religion, 40);
    if (updates.preferredLanguage !== undefined) payload.preferredLanguage = clampStr(updates.preferredLanguage, 40);

    await updateDoc(doc(db, 'users', uid), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function fetchAuditLogsAdmin(): Promise<AuditLog[]> {
  const path = 'audit_logs';
  try {
    const q = query(collection(db, 'audit_logs'), orderBy('createdAt', 'desc'), limit(100));
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const data = d.data();
      return {
        id: d.id,
        actorUid: String(data.actorUid ?? ''),
        actorEmail: String(data.actorEmail ?? ''),
        action: String(data.action ?? ''),
        targetType: String(data.targetType ?? ''),
        targetId: String(data.targetId ?? ''),
        summary: String(data.summary ?? ''),
        createdAt: normalizeTimestamp(data.createdAt),
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

async function writeAuditLog(
  action: string,
  targetType: string,
  targetId: string,
  summary: string,
): Promise<void> {
  const user = auth.currentUser;
  if (!user) return;
  const id = makeSafeId('log');
  try {
    await setDoc(doc(db, 'audit_logs', id), {
      id,
      actorUid: user.uid,
      actorEmail: clampStr(user.email ?? user.uid, 200),
      action: clampStr(action, 80),
      targetType: clampStr(targetType, 40),
      targetId: clampStr(targetId, 128),
      summary: clampStr(summary, 300),
      createdAt: serverTimestamp(),
    });
  } catch {
    // Non-blocking if staff/admin log fails silently; primary operation already succeeded
  }
}
