import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Activity,
  ArrowRight,
  Briefcase,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  CreditCard,
  Database,
  Download,
  Edit3,
  ExternalLink,
  Eye,
  FileCheck2,
  FileText,
  Globe,
  Globe2,
  Image as ImageIcon,
  Inbox,
  Map as MapIcon,
  Plane,
  Plus,
  Printer,
  Receipt,
  RefreshCw,
  RotateCcw,
  Search,
  Send,
  Settings,
  ShieldCheck,
  Sliders,
  Star,
  Tag,
  Ticket,
  Trash2,
  Users,
  Wallet,
  X,
} from 'lucide-react';
import { AirlineVerificationPanel } from './AirlineVerificationPanel.tsx';
import { AnimatedSelectField, FieldDatePicker } from './AnimatedFormControls.tsx';
import { MTILogo } from './TopNav.tsx';
import { AirlineLogo, CountryFlag } from './AirlineLogo.tsx';
import {
  applyMotionMode,
  AviationLoader,
  getMotionMode,
  InlineSpinner,
  type MotionMode,
} from './BrandEmblems.tsx';
import { PaymentLogo } from './PaymentLogos.tsx';
import { CARD_NETWORK_OPTIONS, PAYMENT_METHODS } from './PaymentGatewayView.tsx';
import { resolveAirlineOfficialLinks } from '../lib/airlineLinks.ts';
import { AirlineCombobox, FlightLocationCombobox } from './SearchControls.tsx';
import {
  ensureGlobalAirportsLoaded,
  findAirportByCode,
  getGlobalAirportsCount,
  IATA_AIRLINES,
  searchIataAirlines,
  searchIataAirportsAndAirlines,
  subscribeGlobalAirports,
} from '../lib/iataDirectory.ts';
import { buildGdsClassesForFlight } from '../lib/travelNormalizers.ts';
import { useAuth } from '../context/AuthContext.tsx';
import {
  computeAdminMetrics,
  computePaymentLedgerSummary,
  DEFAULT_BUSINESS_SETTINGS,
  extractPaymentTransactionRef,
  filterAndPaginate,
  formatUserFacingError,
  generateBookingRef,
  resolvePaymentBrandKey,
  validateBookingInput,
  validateManualFlightInput,
  validatePackageInput,
  validateSettingsInput,
} from '../lib/businessLogic.ts';
import { downloadETicketPdf } from '../lib/eticketPdf.ts';
import {
  createBookingDoc,
  createManualFlightDoc,
  createPackageDoc,
  createPromotionDoc,
  deleteBookingAdmin,
  deleteInquiryAdmin,
  deleteManualFlightDoc,
  deletePackageDoc,
  deletePromotionDoc,
  deleteReviewDoc,
  deleteStaffInviteAdmin,
  deleteVisaCountryDoc,
  fetchAllBookingsAdmin,
  fetchAllInquiriesAdmin,
  fetchAllManualFlightsAdmin,
  fetchAllPackagesAdmin,
  fetchAllPromotionsAdmin,
  fetchAllReviewsAdmin,
  fetchAllUsersAdmin,
  fetchAllVisaCountriesAdmin,
  fetchAuditLogsAdmin,
  fetchStaffInvitesAdmin,
  saveGlobalSettings,
  saveStaffInviteAdmin,
  saveVisaCountryDoc,
  seedStarterCatalogAndSettings,
  updateBookingAdmin,
  updateInquiryAdmin,
  updateManualFlightDoc,
  updatePackageDoc,
  updatePromotionDoc,
  updateReviewStatusAdmin,
  updateUserRoleAndStatusAdmin,
} from '../lib/firestoreService.ts';
import type {
  AuditLog,
  Booking,
  BookingStatus,
  BusinessSettings,
  FlightScope,
  Inquiry,
  LoyaltyTier,
  ManualFlight,
  PackageCategory,
  Promotion,
  Review,
  StaffInvite,
  TravelPackage,
  UserProfile,
  UserRole,
  VisaCountry,
} from '../lib/types.ts';

type AdminTab =
  | 'overview'
  | 'bookings'
  | 'payments'
  | 'flights'
  | 'packages'
  | 'promotions'
  | 'visa'
  | 'inquiries'
  | 'reviews'
  | 'users'
  | 'settings';

const PRESET_GALLERY_IMAGES = [
  { label: 'Luxury Resort Hotel Deal', url: '/src/assets/images/promo_hotel_resort_deal_1796684998662.jpg' },
  { label: 'Boutique Hotel Suite Offer', url: '/src/assets/images/promo_boutique_hotel_stay_1796684998788.jpg' },
  { label: 'App-Exclusive Flight Promo', url: '/src/assets/images/promo_flight_mobile_deal_1796684997999.jpg' },
  { label: 'Europe Business Class Deal', url: '/src/assets/images/promo_europe_airline_offer_1796684998588.jpg' },
  { label: 'Singapore Transit & Changi Offer', url: '/src/assets/images/promo_singapore_transit_offer_1796684998328.jpg' },
  { label: 'Student Travel Special Offer', url: '/src/assets/images/promo_student_travel_offer_1796684998063.jpg' },
  { label: 'Dubai Skyline & Luxury Stay', url: '/src/assets/images/dest_dubai_hotel_1796657924950.jpg' },
  { label: 'London Mayfair Heritage Suite', url: '/src/assets/images/dest_london_suite_1796657926337.jpg' },
  { label: 'Tokyo Skyline & Shibuya View', url: '/src/assets/images/dest_tokyo_skyline_1796657926199.jpg' },
  { label: 'Ocean Horizon Resort Showcase', url: '/src/assets/images/hero_gozayaan_ocean_1796659113329.jpg' },
  { label: 'Aviation First-Class Lounge', url: '/src/assets/images/hero_aviation_lounge_1796657925060.jpg' },
  { label: 'Honeymoon Villa Escape', url: '/src/assets/images/giftcard_honeymoon_retreat_1796662527231.jpg' },
];

export function AdminDashboard() {
  const { isAdmin, settings, currency, refreshSettings, refreshCatalog, formatPrice } = useAuth();
  const [tab, setTab] = useState<AdminTab>('overview');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [motionMode, setMotionModeState] = useState<MotionMode>(() => getMotionMode());
  const [airportCount, setAirportCount] = useState(() => getGlobalAirportsCount());
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');

  const [bookings, setBookings] = useState<Booking[]>([]);
  const [manualFlights, setManualFlights] = useState<ManualFlight[]>([]);
  const [packages, setPackages] = useState<TravelPackage[]>([]);
  const [promotions, setPromotions] = useState<Promotion[]>([]);
  const [visaList, setVisaList] = useState<VisaCountry[]>([]);
  const [inquiries, setInquiries] = useState<Inquiry[]>([]);
  const [reviews, setReviews] = useState<Review[]>([]);
  const [users, setUsers] = useState<UserProfile[]>([]);
  const [staffInvites, setStaffInvites] = useState<StaffInvite[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLog[]>([]);
  const [inviteForm, setInviteForm] = useState({
    email: '',
    displayName: '',
    role: 'staff' as 'staff' | 'manager',
    department: '',
    active: true,
  });

  const [apiReport, setApiReport] = useState<{
    priceline: { configured: boolean; reachable: boolean; status: number | null; latencyMs: number | null };
    booking: { configured: boolean; reachable: boolean; status: number | null; latencyMs: number | null };
  } | null>(null);
  const [probingApis, setProbingApis] = useState(false);

  // Filters & Pagination
  const [bkSearch, setBkSearch] = useState('');
  const [bkStatus, setBkStatus] = useState<string>('all');
  const [bkType, setBkType] = useState<string>('all');
  const [bkPayStatus, setBkPayStatus] = useState<string>('all');
  const [bkTicketDelivery, setBkTicketDelivery] = useState<string>('all');
  const [bkPage, setBkPage] = useState(1);

  const [paySearch, setPaySearch] = useState('');
  const [payStatusFilter, setPayStatusFilter] = useState<'all' | 'paid' | 'unpaid' | 'refunded'>('all');
  const [payChannelFilter, setPayChannelFilter] = useState<string>('all');
  const [payPage, setPayPage] = useState(1);

  const [fltSearch, setFltSearch] = useState('');
  const [fltScope, setFltScope] = useState<'all' | FlightScope>('all');
  const [fltAirline, setFltAirline] = useState('all');
  const [fltCabin, setFltCabin] = useState('all');
  const [fltPage, setFltPage] = useState(1);

  const [pkgSearch, setPkgSearch] = useState('');
  const [pkgCategory, setPkgCategory] = useState<string>('all');
  const [pkgStatusFilter, setPkgStatusFilter] = useState<string>('all');
  const [pkgPage, setPkgPage] = useState(1);

  const [promoSearch, setPromoSearch] = useState('');
  const [promoSection, setPromoSection] = useState<string>('all');
  const [promoCategory, setPromoCategory] = useState<string>('all');
  const [promoVisibility, setPromoVisibility] = useState<'all' | 'public' | 'secret'>('all');
  const [promoPage, setPromoPage] = useState(1);

  const [visaSearch, setVisaSearch] = useState('');
  const [visaStatusFilter, setVisaStatusFilter] = useState<string>('all');
  const [visaPage, setVisaPage] = useState(1);

  const [inqSearch, setInqSearch] = useState('');
  const [inqStatus, setInqStatus] = useState('all');
  const [inqPage, setInqPage] = useState(1);

  const [revSearch, setRevSearch] = useState('');
  const [revStatus, setRevStatus] = useState('all');
  const [revPage, setRevPage] = useState(1);

  const [usrSearch, setUsrSearch] = useState('');
  const [usrRoleFilter, setUsrRoleFilter] = useState('all');
  const [usrStatusFilter, setUsrStatusFilter] = useState('all');
  const [usrPage, setUsrPage] = useState(1);
  const [pointsDrafts, setPointsDrafts] = useState<Record<string, number>>({});

  // Modals & Forms
  const [showNewBooking, setShowNewBooking] = useState(false);
  const [newBk, setNewBk] = useState({
    customerName: '',
    customerEmail: '',
    customerPhone: '',
    bookingType: 'flight' as Booking['bookingType'],
    title: '',
    origin: 'DAC',
    destination: '',
    checkInDate: new Date().toISOString().slice(0, 10),
    travelersCount: 1,
    baseAmount: 100,
    notes: '',
  });

  const [editingBooking, setEditingBooking] = useState<Booking | null>(null);
  const [deliveringBooking, setDeliveringBooking] = useState<Booking | null>(null);
  const [deliveryForm, setDeliveryForm] = useState({
    reservationPnr: '',
    airlinePnr: '',
    ticketNumber: '',
    ticketDeliveryStatus: 'delivered' as NonNullable<Booking['ticketDeliveryStatus']>,
    status: 'confirmed' as BookingStatus,
    paymentStatus: 'paid' as Booking['paymentStatus'],
    airlineManageUrl: '',
    airlineTicketUrl: '',
    notes: '',
  });
  const [ticketBooking, setTicketBooking] = useState<Booking | null>(null);
  const [inspectingInquiry, setInspectingInquiry] = useState<Inquiry | null>(null);
  const [inquiryNotesDraft, setInquiryNotesDraft] = useState('');
  const [inquiryStatusDraft, setInquiryStatusDraft] = useState<Inquiry['status']>('new');

  const [pkgForm, setPkgForm] = useState({
    id: '',
    code: '',
    title: '',
    category: 'tour_dayout' as PackageCategory,
    origin: 'DAC',
    destination: '',
    durationDays: 3,
    basePrice: 120,
    availableSlots: 20,
    featured: true,
    active: true,
    imageUrl: PRESET_GALLERY_IMAGES[1].url,
    description: '',
    inclusions: '',
    exclusions: '',
    timingInfo: '',
  });
  const [showPkgForm, setShowPkgForm] = useState(false);

  const [flightForm, setFlightForm] = useState({
    id: '',
    flightScope: 'domestic' as FlightScope,
    airline: 'US-Bangla Airlines',
    airlineCode: 'BS',
    flightNumber: '',
    aircraft: 'Boeing 737-800',
    origin: 'DAC',
    originCity: 'Dhaka',
    originAirport: 'Hazrat Shahjalal International Airport',
    destination: 'CXB',
    destinationCity: "Cox's Bazar",
    destinationAirport: "Cox's Bazar Airport",
    departureTime: '09:30',
    arrivalTime: '10:35',
    durationMinutes: 65,
    stops: 0,
    cabinClass: 'ECO',
    basePrice: 45,
    baggageAllowance: '20kg Checked + 7kg Cabin',
    availableSeats: 36,
    refundable: true,
    active: true,
  });
  const [showFlightForm, setShowFlightForm] = useState(false);
  const [showIataExplorer, setShowIataExplorer] = useState(false);
  const [iataExplorerQuery, setIataExplorerQuery] = useState('');

  const [promoForm, setPromoForm] = useState({
    id: '',
    code: '',
    title: '',
    subtitle: '',
    badgeText: '10% Discount',
    category: 'flight' as Promotion['category'],
    section: 'hot_deal' as Promotion['section'],
    discountType: 'percent' as Promotion['discountType'],
    discountValue: 10,
    minSpend: 20,
    maxDiscount: 50,
    validUntil: '31 Dec 2026',
    imageUrl: PRESET_GALLERY_IMAGES[0].url,
    terms: '',
    secret: false,
    active: true,
  });
  const [showPromoForm, setShowPromoForm] = useState(false);

  const [visaForm, setVisaForm] = useState({
    id: '',
    countryCode: '',
    countryName: '',
    visaType: 'Tourist Visa (E-Visa)',
    processingTime: '10 to 12 working days',
    processingFee: 45,
    requirementsSummary: '',
    importantNotes: '',
    active: true,
  });
  const [showVisaForm, setShowVisaForm] = useState(false);

  const [settingsDraft, setSettingsDraft] = useState<BusinessSettings>({
    ...DEFAULT_BUSINESS_SETTINGS,
    ...settings,
  });

  useEffect(() => {
    setSettingsDraft({
      ...DEFAULT_BUSINESS_SETTINGS,
      ...settings,
    });
  }, [settings]);

  useEffect(() => {
    void ensureGlobalAirportsLoaded();
    return subscribeGlobalAirports(() => {
      setAirportCount(getGlobalAirportsCount());
    });
  }, []);

  const loadAll = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      let firstErr: unknown = null;
      const trackErr = (err: unknown) => {
        if (!firstErr) firstErr = err;
        return [];
      };
      const [bks, flts, pkgs, promos, visas, inqs, revs, usrs, invites, logs] = await Promise.all([
        fetchAllBookingsAdmin().catch(trackErr),
        fetchAllManualFlightsAdmin().catch(trackErr),
        fetchAllPackagesAdmin().catch(trackErr),
        fetchAllPromotionsAdmin().catch(trackErr),
        fetchAllVisaCountriesAdmin().catch(trackErr),
        fetchAllInquiriesAdmin().catch(trackErr),
        fetchAllReviewsAdmin().catch(trackErr),
        fetchAllUsersAdmin().catch(trackErr),
        isAdmin ? fetchStaffInvitesAdmin().catch(() => []) : Promise.resolve([]),
        isAdmin ? fetchAuditLogsAdmin().catch(() => []) : Promise.resolve([]),
      ]);
      setBookings(bks);
      setManualFlights(flts);
      setPackages(pkgs);
      setPromotions(promos);
      setVisaList(visas);
      setInquiries(inqs);
      setReviews(revs);
      setUsers(usrs);
      setStaffInvites(invites);
      setAuditLogs(logs);
      const pts: Record<string, number> = {};
      for (const u of usrs) {
        pts[u.uid] = u.loyaltyPoints ?? 120;
      }
      setPointsDrafts(pts);
      if (firstErr) {
        setError(formatUserFacingError(firstErr, 'Some admin records could not be loaded.'));
      }
    } catch (err) {
      setError(formatUserFacingError(err, 'Failed to load MTI admin console data.'));
    } finally {
      setLoading(false);
    }
  }, [isAdmin]);

  useEffect(() => {
    if (isAdmin) void loadAll();
  }, [isAdmin, loadAll]);

  const metrics = useMemo(
    () => computeAdminMetrics(bookings, users, packages),
    [bookings, users, packages],
  );

  const paymentSummary = useMemo(
    () => computePaymentLedgerSummary(bookings),
    [bookings],
  );

  const pagedPayments = useMemo(
    () =>
      filterAndPaginate({
        items: bookings,
        search: paySearch,
        searchFields: (b) => [
          b.bookingRef,
          b.customerName,
          b.customerEmail,
          b.paymentMethod ?? '',
          b.promoCode ?? '',
          extractPaymentTransactionRef(b.notes),
          b.notes ?? '',
        ],
        filterFn: (b) => {
          const matchesStatus = payStatusFilter === 'all' || b.paymentStatus === payStatusFilter;
          if (!matchesStatus) return false;
          if (payChannelFilter === 'all') return true;
          const brand = resolvePaymentBrandKey(b.paymentMethod);
          if (payChannelFilter === 'card') {
            return ['visa', 'mastercard', 'amex', 'nexus', 'other', 'card'].includes(brand);
          }
          if (payChannelFilter === 'bank') {
            return ['npsb', 'netbanking', 'brac', 'ebl'].includes(brand);
          }
          if (payChannelFilter === 'other_mfs') {
            return ['rocket', 'upay', 'tap'].includes(brand);
          }
          return brand === payChannelFilter;
        },
        page: payPage,
        pageSize: 10,
      }),
    [bookings, paySearch, payStatusFilter, payChannelFilter, payPage],
  );

  const pagedBookings = useMemo(
    () =>
      filterAndPaginate({
        items: bookings,
        search: bkSearch,
        searchFields: (b) => [
          b.bookingRef,
          b.customerName,
          b.customerEmail,
          b.customerPhone ?? '',
          b.title,
          b.subtitle ?? '',
          b.destination,
          b.externalRef ?? '',
          b.reservationPnr ?? '',
          b.airlinePnr ?? '',
          b.ticketNumber ?? '',
        ],
        filterFn: (b) =>
          (bkStatus === 'all' || b.status === bkStatus) &&
          (bkType === 'all' || b.bookingType === bkType) &&
          (bkPayStatus === 'all' || b.paymentStatus === bkPayStatus) &&
          (bkTicketDelivery === 'all' || (b.ticketDeliveryStatus ?? 'pending') === bkTicketDelivery),
        page: bkPage,
        pageSize: 8,
      }),
    [bookings, bkSearch, bkStatus, bkType, bkPayStatus, bkTicketDelivery, bkPage],
  );

  const pagedPackages = useMemo(
    () =>
      filterAndPaginate({
        items: packages,
        search: pkgSearch,
        searchFields: (p) => [p.code, p.title, p.destination, p.origin ?? ''],
        filterFn: (p) =>
          (pkgCategory === 'all' || p.category === pkgCategory) &&
          (pkgStatusFilter === 'all' ||
            (pkgStatusFilter === 'active' ? p.active : !p.active)),
        page: pkgPage,
        pageSize: 8,
      }),
    [packages, pkgSearch, pkgCategory, pkgStatusFilter, pkgPage],
  );

  const airlineOptions = useMemo(() => {
    const relevant = manualFlights.filter(
      (f) => fltScope === 'all' || f.flightScope === fltScope,
    );
    return Array.from(new Set(relevant.map((f) => f.airline))).sort();
  }, [manualFlights, fltScope]);

  const pagedFlights = useMemo(
    () =>
      filterAndPaginate({
        items: manualFlights,
        search: fltSearch,
        searchFields: (f) => [
          f.flightNumber,
          f.airline,
          f.airlineCode,
          f.origin,
          f.originCity ?? '',
          f.destination,
          f.destinationCity ?? '',
        ],
        filterFn: (f) =>
          (fltScope === 'all' || f.flightScope === fltScope) &&
          (fltAirline === 'all' || f.airline === fltAirline) &&
          (fltCabin === 'all' || f.cabinClass === fltCabin),
        page: fltPage,
        pageSize: 8,
      }),
    [manualFlights, fltSearch, fltScope, fltAirline, fltCabin, fltPage],
  );

  const pagedPromotions = useMemo(
    () =>
      filterAndPaginate({
        items: promotions,
        search: promoSearch,
        searchFields: (p) => [p.code, p.title, p.subtitle ?? '', p.badgeText ?? ''],
        filterFn: (p) =>
          (promoSection === 'all' || p.section === promoSection) &&
          (promoCategory === 'all' || p.category === promoCategory) &&
          (promoVisibility === 'all' ||
            (promoVisibility === 'secret' ? Boolean(p.secret) : !p.secret)),
        page: promoPage,
        pageSize: 8,
      }),
    [promotions, promoSearch, promoSection, promoCategory, promoVisibility, promoPage],
  );

  const pagedVisa = useMemo(
    () =>
      filterAndPaginate({
        items: visaList,
        search: visaSearch,
        searchFields: (v) => [v.countryCode, v.countryName, v.visaType],
        filterFn: (v) =>
          visaStatusFilter === 'all' ||
          (visaStatusFilter === 'active' ? v.active : !v.active),
        page: visaPage,
        pageSize: 8,
      }),
    [visaList, visaSearch, visaStatusFilter, visaPage],
  );

  const pagedInquiries = useMemo(
    () =>
      filterAndPaginate({
        items: inquiries,
        search: inqSearch,
        searchFields: (i) => [i.name, i.email, i.phone ?? '', i.countryOrDestination ?? '', i.message ?? ''],
        filterFn: (i) => inqStatus === 'all' || i.status === inqStatus,
        page: inqPage,
        pageSize: 8,
      }),
    [inquiries, inqSearch, inqStatus, inqPage],
  );

  const pagedReviews = useMemo(
    () =>
      filterAndPaginate({
        items: reviews,
        search: revSearch,
        searchFields: (r) => [r.authorName, r.targetTitle, r.targetType, r.comment],
        filterFn: (r) => revStatus === 'all' || r.status === revStatus,
        page: revPage,
        pageSize: 8,
      }),
    [reviews, revSearch, revStatus, revPage],
  );

  const pagedUsers = useMemo(
    () =>
      filterAndPaginate({
        items: users,
        search: usrSearch,
        searchFields: (u) => [u.displayName, u.email, u.role, u.loyaltyTier ?? ''],
        filterFn: (u) =>
          (usrRoleFilter === 'all' || u.role === usrRoleFilter) &&
          (usrStatusFilter === 'all' || u.accountStatus === usrStatusFilter),
        page: usrPage,
        pageSize: 8,
      }),
    [users, usrSearch, usrRoleFilter, usrStatusFilter, usrPage],
  );

  if (!isAdmin) {
    return (
      <div className="max-w-xl mx-auto my-16 rounded-2xl bg-white border border-slate-200 p-8 text-center shadow-sm">
        <ShieldCheck className="h-12 w-12 text-rose-500 mx-auto" />
        <h2 className="text-xl font-extrabold text-[#00026E] mt-3">Administrator Access Required</h2>
        <p className="text-xs text-slate-500 mt-1">
          Sign in with an authorized Maliha Travels International (MTI) Super Administrator account to manage team accounts, pricing, and system settings.
        </p>
      </div>
    );
  }

  const runApiProbe = async () => {
    setProbingApis(true);
    try {
      const res = await fetch('/api/admin/test-apis', { method: 'POST' });
      const data = await res.json();
      setApiReport(data);
    } catch (err) {
      setError(formatUserFacingError(err, 'Unable to probe live travel engines.'));
    } finally {
      setProbingApis(false);
    }
  };

  const handleSeedStarter = async () => {
    setNotice('');
    setError('');
    setSaving(true);
    try {
      await seedStarterCatalogAndSettings();
      await Promise.all([loadAll(), refreshSettings(), refreshCatalog()]);
      setNotice('Seeded Maliha Travels International (MTI) tours, Hot Deals, Special Offers, Visa Directory, and Global Settings.');
    } catch (err) {
      setError(formatUserFacingError(err, 'Seed failed.'));
    } finally {
      setSaving(false);
    }
  };

  const handleExportBookingsCsv = () => {
    const header = [
      'BookingRef',
      'Type',
      'CustomerName',
      'CustomerEmail',
      'Phone',
      'Title',
      'Origin',
      'Destination',
      'CheckIn',
      'Travelers',
      'TotalAmount',
      'Currency',
      'Status',
      'PaymentStatus',
      'PaymentMethod',
      'ReservationPNR',
      'AirlinePNR',
      'TicketNumber',
      'TicketDeliveryStatus',
      'TicketDeliveredAt',
      'ExternalPNR',
    ];
    const escapeCsv = (val: unknown) => {
      const str = String(val ?? '').replace(/"/g, '""');
      return `"${str}"`;
    };
    const rows = bookings.map((b) =>
      [
        b.bookingRef,
        b.bookingType,
        b.customerName,
        b.customerEmail,
        b.customerPhone ?? '',
        b.title,
        b.origin ?? '',
        b.destination,
        b.checkInDate,
        b.travelersCount,
        b.totalAmount,
        b.currency,
        b.status,
        b.paymentStatus,
        b.paymentMethod ?? '',
        b.reservationPnr ?? '',
        b.airlinePnr ?? '',
        b.ticketNumber ?? '',
        b.ticketDeliveryStatus ?? 'pending',
        b.ticketDeliveredAt ?? '',
        b.externalRef ?? '',
      ]
        .map(escapeCsv)
        .join(','),
    );
    const csv = [header.join(','), ...rows].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `mti-bookings-${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
    setNotice(`Exported ${bookings.length} booking records to CSV.`);
  };

  const handleExportPaymentsCsv = () => {
    const header = [
      'BookingRef',
      'Date',
      'CustomerName',
      'CustomerEmail',
      'ServiceType',
      'PaymentMethod',
      'TransactionRef',
      'PaymentStatus',
      'BaseUSD',
      'MarkupUSD',
      'TaxUSD',
      'PromoCode',
      'DiscountUSD',
      'TotalUSD',
      'Currency',
    ];
    const escapeCsv = (val: unknown) => {
      const str = String(val ?? '').replace(/"/g, '""');
      return `"${str}"`;
    };
    const rows = bookings.map((b) =>
      [
        b.bookingRef,
        b.updatedAt || b.createdAt || b.checkInDate,
        b.customerName,
        b.customerEmail,
        b.bookingType,
        b.paymentMethod ?? 'Unassigned',
        extractPaymentTransactionRef(b.notes) || '',
        b.paymentStatus,
        b.baseAmount ?? 0,
        b.markupAmount ?? 0,
        b.taxAmount ?? 0,
        b.promoCode ?? '',
        b.discountAmount ?? 0,
        b.totalAmount ?? 0,
        b.currency || 'USD',
      ]
        .map(escapeCsv)
        .join(','),
    );
    const csv = [header.join(','), ...rows].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `mti-payments-ledger-${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
    setNotice(`Exported ${bookings.length} payment ledger entries to CSV.`);
  };

  const openDeliveryModal = (b: Booking) => {
    setDeliveringBooking(b);
    setDeliveryForm({
      reservationPnr: b.reservationPnr || '',
      airlinePnr: b.airlinePnr || '',
      ticketNumber: b.ticketNumber || '',
      ticketDeliveryStatus:
        b.ticketDeliveryStatus === 'issued' || b.ticketDeliveryStatus === 'delivered'
          ? b.ticketDeliveryStatus
          : 'delivered',
      status: b.status === 'pending' ? 'confirmed' : b.status,
      paymentStatus: b.paymentStatus,
      airlineManageUrl: b.airlineManageUrl || '',
      airlineTicketUrl: b.airlineTicketUrl || '',
      notes: b.notes || '',
    });
  };

  const handleDeliverTicket = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!deliveringBooking) return;
    setError('');
    setNotice('');
    setSaving(true);
    try {
      const resPnr = deliveryForm.reservationPnr.trim().toUpperCase();
      const airPnr = deliveryForm.airlinePnr.trim().toUpperCase();
      const tktNum = deliveryForm.ticketNumber.trim();
      const deliveredAt =
        deliveryForm.ticketDeliveryStatus === 'delivered' || deliveryForm.ticketDeliveryStatus === 'issued'
          ? deliveringBooking.ticketDeliveredAt || new Date().toISOString()
          : '';
      const combinedRef = [resPnr, airPnr].filter(Boolean).join(' / ') || deliveringBooking.externalRef || '';
      await updateBookingAdmin(deliveringBooking.id, {
        reservationPnr: resPnr,
        airlinePnr: airPnr,
        ticketNumber: tktNum,
        ticketDeliveryStatus: deliveryForm.ticketDeliveryStatus,
        ticketDeliveredAt: deliveredAt,
        externalRef: combinedRef,
        status: deliveryForm.status,
        paymentStatus: deliveryForm.paymentStatus,
        airlineManageUrl: deliveryForm.airlineManageUrl.trim(),
        airlineTicketUrl: deliveryForm.airlineTicketUrl.trim(),
        notes: deliveryForm.notes,
      });
      const bkRef = deliveringBooking.bookingRef;
      setDeliveringBooking(null);
      await loadAll();
      setNotice(
        `Ticket & PNR credentials saved (${[resPnr && `Res PNR: ${resPnr}`, airPnr && `Airline PNR: ${airPnr}`, tktNum && `Ticket: ${tktNum}`].filter(Boolean).join(' · ')}) and delivered for ${bkRef}.`,
      );
    } catch (err) {
      setError(formatUserFacingError(err, 'Failed to deliver ticket credentials.'));
    } finally {
      setSaving(false);
    }
  };

  const handleSaveBookingEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingBooking) return;
    setError('');
    setNotice('');
    setSaving(true);
    try {
      const resPnr = (editingBooking.reservationPnr ?? '').trim().toUpperCase();
      const airPnr = (editingBooking.airlinePnr ?? '').trim().toUpperCase();
      const tktNum = (editingBooking.ticketNumber ?? '').trim();
      const deliverySts = editingBooking.ticketDeliveryStatus ?? 'pending';
      const deliveredAt =
        deliverySts === 'delivered' || deliverySts === 'issued'
          ? editingBooking.ticketDeliveredAt || new Date().toISOString()
          : editingBooking.ticketDeliveredAt ?? '';
      await updateBookingAdmin(editingBooking.id, {
        customerName: editingBooking.customerName,
        customerEmail: editingBooking.customerEmail,
        customerPhone: editingBooking.customerPhone ?? '',
        bookingType: editingBooking.bookingType,
        title: editingBooking.title,
        subtitle: editingBooking.subtitle ?? '',
        origin: editingBooking.origin ?? '',
        destination: editingBooking.destination,
        checkInDate: editingBooking.checkInDate,
        checkOutDate: editingBooking.checkOutDate ?? '',
        travelersCount: Number(editingBooking.travelersCount) || 1,
        baseAmount: Number(editingBooking.baseAmount) || 0,
        markupAmount: Number(editingBooking.markupAmount) || 0,
        taxAmount: Number(editingBooking.taxAmount) || 0,
        discountAmount: Number(editingBooking.discountAmount ?? 0),
        totalAmount: Number(editingBooking.totalAmount) || 0,
        provider: editingBooking.provider,
        externalRef: editingBooking.externalRef || [resPnr, airPnr].filter(Boolean).join(' / '),
        reservationPnr: resPnr,
        airlinePnr: airPnr,
        ticketNumber: tktNum,
        ticketDeliveryStatus: deliverySts,
        ticketDeliveredAt: deliveredAt,
        airlineManageUrl: (editingBooking.airlineManageUrl ?? '').trim(),
        airlineTicketUrl: (editingBooking.airlineTicketUrl ?? '').trim(),
        promoCode: editingBooking.promoCode ?? '',
        paymentMethod: editingBooking.paymentMethod ?? '',
        addonsSummary: editingBooking.addonsSummary ?? '',
        status: editingBooking.status,
        paymentStatus: editingBooking.paymentStatus,
        notes: editingBooking.notes ?? '',
      });
      setEditingBooking(null);
      await loadAll();
      setNotice(`Updated booking ${editingBooking.bookingRef}.`);
    } catch (err) {
      setError(formatUserFacingError(err, 'Failed to update booking.'));
    } finally {
      setSaving(false);
    }
  };

  const handleSavePackage = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setNotice('');
    const check = validatePackageInput(pkgForm);
    if (!check.valid) {
      setError(check.errors.join(' '));
      return;
    }
    setSaving(true);
    try {
      const payload = {
        code: pkgForm.code,
        title: pkgForm.title,
        category: pkgForm.category,
        origin: pkgForm.origin,
        destination: pkgForm.destination,
        durationDays: Number(pkgForm.durationDays),
        basePrice: Number(pkgForm.basePrice),
        currency: 'USD',
        availableSlots: Number(pkgForm.availableSlots),
        featured: pkgForm.featured,
        active: pkgForm.active,
        imageUrl: pkgForm.imageUrl,
        description: pkgForm.description,
        inclusions: pkgForm.inclusions,
        exclusions: pkgForm.exclusions,
        timingInfo: pkgForm.timingInfo,
      };
      if (pkgForm.id) {
        await updatePackageDoc(pkgForm.id, payload);
      } else {
        await createPackageDoc(payload);
      }
      setShowPkgForm(false);
      await Promise.all([loadAll(), refreshCatalog()]);
      setNotice('Tour/package saved.');
    } catch (err) {
      setError(formatUserFacingError(err, 'Failed to save package.'));
    } finally {
      setSaving(false);
    }
  };

  const handleSaveFlight = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setNotice('');
    const check = validateManualFlightInput({
      ...flightForm,
      durationMinutes: Number(flightForm.durationMinutes),
      basePrice: Number(flightForm.basePrice),
      availableSeats: Number(flightForm.availableSeats),
    });
    if (!check.valid) {
      setError(check.errors.join(' '));
      return;
    }
    setSaving(true);
    try {
      const payload = {
        flightScope: flightForm.flightScope,
        airline: flightForm.airline.trim(),
        airlineCode: flightForm.airlineCode.trim().toUpperCase(),
        flightNumber: flightForm.flightNumber.trim().toUpperCase(),
        aircraft: flightForm.aircraft.trim(),
        origin: flightForm.origin.trim().toUpperCase(),
        originCity: flightForm.originCity.trim(),
        originAirport: flightForm.originAirport.trim(),
        destination: flightForm.destination.trim().toUpperCase(),
        destinationCity: flightForm.destinationCity.trim(),
        destinationAirport: flightForm.destinationAirport.trim(),
        departureTime: flightForm.departureTime.trim(),
        arrivalTime: flightForm.arrivalTime.trim(),
        durationMinutes: Number(flightForm.durationMinutes),
        stops: Number(flightForm.stops),
        cabinClass: flightForm.cabinClass,
        basePrice: Number(flightForm.basePrice),
        currency: 'USD',
        refundable: flightForm.refundable,
        baggageAllowance: flightForm.baggageAllowance.trim(),
        availableSeats: Number(flightForm.availableSeats),
        active: flightForm.active,
      };
      if (flightForm.id) {
        await updateManualFlightDoc(flightForm.id, payload);
      } else {
        await createManualFlightDoc(payload);
      }
      setShowFlightForm(false);
      await Promise.all([loadAll(), refreshCatalog()]);
      setNotice(`Manual ${flightForm.flightScope} flight ${payload.flightNumber} saved.`);
    } catch (err) {
      setError(formatUserFacingError(err, 'Failed to save manual flight.'));
    } finally {
      setSaving(false);
    }
  };

  const handleSavePromo = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setNotice('');
    setSaving(true);
    try {
      const payload = {
        code: promoForm.code,
        title: promoForm.title,
        subtitle: promoForm.subtitle,
        badgeText: promoForm.badgeText,
        category: promoForm.category,
        section: promoForm.section,
        discountType: promoForm.discountType,
        discountValue: Number(promoForm.discountValue),
        minSpend: Number(promoForm.minSpend),
        maxDiscount: Number(promoForm.maxDiscount),
        validUntil: promoForm.validUntil,
        imageUrl: promoForm.imageUrl.trim(),
        terms: promoForm.terms,
        secret: Boolean(promoForm.secret),
        active: promoForm.active,
      };
      if (promoForm.id) {
        await updatePromotionDoc(promoForm.id, payload);
      } else {
        await createPromotionDoc(payload);
      }
      setShowPromoForm(false);
      await Promise.all([loadAll(), refreshCatalog()]);
      setNotice('Promotion saved.');
    } catch (err) {
      setError(formatUserFacingError(err, 'Failed to save promotion.'));
    } finally {
      setSaving(false);
    }
  };

  const handleSaveVisa = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setNotice('');
    setSaving(true);
    try {
      await saveVisaCountryDoc({
        id: visaForm.id,
        countryCode: visaForm.countryCode,
        countryName: visaForm.countryName,
        visaType: visaForm.visaType,
        processingTime: visaForm.processingTime,
        processingFee: Number(visaForm.processingFee),
        currency: 'USD',
        requirementsSummary: visaForm.requirementsSummary,
        importantNotes: visaForm.importantNotes,
        active: visaForm.active,
      });
      setShowVisaForm(false);
      await Promise.all([loadAll(), refreshCatalog()]);
      setNotice('Visa country record updated.');
    } catch (err) {
      setError(formatUserFacingError(err, 'Failed to save visa country.'));
    } finally {
      setSaving(false);
    }
  };

  const handleSaveInquiryModal = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!inspectingInquiry) return;
    setError('');
    setNotice('');
    setSaving(true);
    try {
      await updateInquiryAdmin(inspectingInquiry.id, {
        status: inquiryStatusDraft,
        adminNotes: inquiryNotesDraft,
      });
      setInspectingInquiry(null);
      await loadAll();
      setNotice('Lead response & status saved.');
    } catch (err) {
      setError(formatUserFacingError(err, 'Failed to update lead.'));
    } finally {
      setSaving(false);
    }
  };

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setNotice('');
    const check = validateSettingsInput(settingsDraft);
    if (!check.valid) {
      setError(check.errors.join(' '));
      return;
    }
    setSaving(true);
    try {
      await saveGlobalSettings(settingsDraft);
      await refreshSettings();
      await loadAll();
      setNotice('Global brand, storefront CMS, service toggles & pricing saved.');
    } catch (err) {
      setError(formatUserFacingError(err, 'Failed to save settings.'));
    } finally {
      setSaving(false);
    }
  };

  const tabs: { id: AdminTab; label: string; icon: typeof Activity }[] = [
    { id: 'overview', label: 'Overview', icon: Activity },
    { id: 'bookings', label: `Bookings (${bookings.length})`, icon: Briefcase },
    { id: 'payments', label: `Payments & Ledger (${bookings.length})`, icon: Receipt },
    { id: 'flights', label: `Flight Inventory (${manualFlights.length})`, icon: Plane },
    { id: 'packages', label: `Tours & Packages (${packages.length})`, icon: MapIcon },
    { id: 'promotions', label: `Deals & Coupons (${promotions.length})`, icon: Tag },
    { id: 'visa', label: `Visa Directory (${visaList.length})`, icon: FileCheck2 },
    { id: 'inquiries', label: `Leads & Chat (${inquiries.length})`, icon: Inbox },
    { id: 'reviews', label: `Reviews (${reviews.length})`, icon: Star },
    { id: 'users', label: `Users & RBAC (${users.length})`, icon: Users },
    { id: 'settings', label: 'CMS & Settings', icon: Settings },
  ];

  const maxTypeRev = Math.max(
    1,
    metrics.revenueByType.flight,
    metrics.revenueByType.hotel,
    metrics.revenueByType.tour,
    metrics.revenueByType.package,
    metrics.revenueByType.giftcard,
  );

  const newLeadsCount = inquiries.filter((i) => i.status === 'new').length;
  const activeServicesCount = [
    settings.enableFlights !== false,
    settings.enableHotels !== false,
    settings.enableTours !== false,
    settings.enableVisa !== false,
    settings.enableGiftCards !== false,
  ].filter(Boolean).length;

  return (
    <div className="bg-[#F5F7FA] min-h-screen py-6">
      <div className="max-w-[1280px] mx-auto px-4 sm:px-6 space-y-5">
        {/* Top Command Header */}
        <div className="rounded-2xl bg-[#00026E] text-white p-5 sm:p-6 flex flex-wrap items-center justify-between gap-4 shadow-sm">
          <div className="flex items-center gap-4">
            <MTILogo light compact brandShortName={settings.brandShortName || 'MTI'} />
            <div className="border-l border-white/20 pl-4">
              <span className="text-[11px] font-bold uppercase tracking-wider text-[#FCCD03] block">
                {settings.companyName || 'Maliha Travels International (MTI)'} · Command Center
              </span>
              <h1 className="text-lg sm:text-2xl font-extrabold mt-0.5">
                Full-Control Business Admin Panel
              </h1>
            </div>
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              disabled={saving}
              onClick={handleSeedStarter}
              className="mti-cta-sheen inline-flex items-center gap-1.5 rounded-lg bg-[#FCCD03] hover:bg-[#eab308] px-3.5 py-2 text-xs font-extrabold text-[#00026E] cursor-pointer disabled:opacity-60"
            >
              {saving ? <InlineSpinner size="xs" tone="navy" /> : <Database className="h-3.5 w-3.5" />}
              <span>{saving ? 'Working...' : 'Seed Starter Catalog'}</span>
            </button>
            <button
              type="button"
              onClick={handleExportBookingsCsv}
              className="inline-flex items-center gap-1.5 rounded-lg bg-white/15 hover:bg-white/25 px-3.5 py-2 text-xs font-bold text-white cursor-pointer"
            >
              <Download className="h-3.5 w-3.5" /> Export Bookings CSV
            </button>
            <button
              type="button"
              onClick={() => void loadAll()}
              className="inline-flex items-center gap-1.5 rounded-lg bg-white/15 hover:bg-white/25 px-3.5 py-2 text-xs font-bold text-white cursor-pointer"
            >
              {loading ? <InlineSpinner size="xs" tone="gold" /> : <RefreshCw className="h-3.5 w-3.5" />}
              <span>{loading ? 'Syncing...' : 'Refresh'}</span>
            </button>
          </div>
        </div>

        {/* Navigation Strip */}
        <div className="flex items-center gap-1.5 overflow-x-auto bg-white rounded-xl border border-slate-200 p-1.5">
          {tabs.map((t) => {
            const Icon = t.icon;
            const active = tab === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setTab(t.id)}
                className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-bold whitespace-nowrap transition-colors cursor-pointer ${
                  active ? 'bg-[#00026E] text-white' : 'text-slate-600 hover:bg-slate-100'
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                <span>{t.label}</span>
              </button>
            );
          })}
        </div>

        {notice && (
          <div className="rounded-xl bg-emerald-50 border border-emerald-200 px-4 py-2.5 text-xs text-emerald-900 flex items-center justify-between gap-2">
            <span className="flex items-center gap-2">
              <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0" /> {notice}
            </span>
            <button type="button" onClick={() => setNotice('')} className="text-emerald-700 hover:text-emerald-950 cursor-pointer">
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        )}
        {error && (
          <div className="rounded-xl bg-rose-50 border border-rose-200 px-4 py-2.5 text-xs text-rose-800 flex items-center justify-between gap-2">
            <span>{error}</span>
            <button type="button" onClick={() => setError('')} className="text-rose-700 hover:text-rose-950 cursor-pointer">
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        )}

        {loading && bookings.length === 0 && manualFlights.length === 0 && (
          <AviationLoader
            mode="admin"
            title="Loading MTI Operations & Live Inventory Command Center..."
            subtitle="Syncing flight schedules, PNR delivery queues, tours, promotions, and audit logs."
            compact
            showSkeletons={false}
          />
        )}

        {/* TAB 1: OVERVIEW */}
        {tab === 'overview' && (
          <div className="mti-panel-enter space-y-5">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              <button
                type="button"
                onClick={() => setTab('bookings')}
                className="mti-feature-card mti-stagger-1 text-left rounded-xl bg-white border border-slate-200 p-5 cursor-pointer"
              >
                <span className="text-xs font-bold text-slate-400">Gross Bookings</span>
                <p className="text-2xl font-extrabold text-[#00026E] mt-1 tabular-nums">{formatPrice(metrics.totalRevenue)}</p>
                <span className="text-[11px] text-slate-500">{metrics.totalBookings} total orders · Avg {formatPrice(metrics.avgBookingValue)}</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setPayStatusFilter('paid');
                  setTab('payments');
                }}
                className="mti-feature-card mti-stagger-2 text-left rounded-xl bg-white border border-slate-200 p-5 cursor-pointer"
              >
                <span className="text-xs font-bold text-slate-400">Settled Paid Volume</span>
                <p className="text-2xl font-extrabold text-emerald-700 mt-1 tabular-nums">{formatPrice(paymentSummary.paidRevenue)}</p>
                <span className="text-[11px] text-slate-500">{paymentSummary.paidCount} paid · {paymentSummary.unpaidCount} due ({formatPrice(paymentSummary.unpaidDue)})</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setInqStatus('new');
                  setTab('inquiries');
                }}
                className="mti-feature-card mti-stagger-3 text-left rounded-xl bg-white border border-slate-200 p-5 cursor-pointer"
              >
                <span className="text-xs font-bold text-slate-400">Platform Markup &amp; Leads</span>
                <p className="text-2xl font-extrabold text-[#00026E] mt-1 tabular-nums">{formatPrice(metrics.markupRevenue)}</p>
                <span className="text-[11px] text-slate-500">{newLeadsCount} unread leads · {reviews.length} customer reviews</span>
              </button>
              <button
                type="button"
                onClick={() => setTab('settings')}
                className="mti-feature-card mti-stagger-4 text-left rounded-xl bg-white border border-slate-200 p-5 cursor-pointer"
              >
                <span className="text-xs font-bold text-slate-400">Storefront &amp; Users</span>
                <p className="text-2xl font-extrabold text-[#00026E] mt-1 tabular-nums">{metrics.activeUsersCount} Users</p>
                <span className="text-[11px] text-slate-500">
                  {activeServicesCount}/5 services live · {settings.maintenanceMode ? 'Maintenance ON' : 'Storefront Live'}
                </span>
              </button>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
              {/* Revenue by Service Type Bar Chart */}
              <div className="lg:col-span-7 rounded-xl bg-white border border-slate-200 p-5">
                <div className="flex items-center justify-between gap-2 mb-4">
                  <h2 className="text-sm font-extrabold text-[#00026E]">Revenue Breakdown by Service</h2>
                  <button
                    type="button"
                    onClick={() => setTab('payments')}
                    className="inline-flex items-center gap-1 text-xs font-bold text-[#00026E] hover:underline cursor-pointer"
                  >
                    <span>Open Payments Ledger</span>
                    <ArrowRight className="h-3.5 w-3.5" />
                  </button>
                </div>
                <div className="h-48 flex items-end justify-between gap-4 border-b border-slate-200 pb-2 px-2">
                  {(
                    [
                      ['Flight', metrics.revenueByType.flight],
                      ['Hotel', metrics.revenueByType.hotel],
                      ['Tour', metrics.revenueByType.tour],
                      ['Package', metrics.revenueByType.package],
                      ['Gift Card', metrics.revenueByType.giftcard],
                    ] as const
                  ).map(([label, val]) => {
                    const hPct = Math.max(8, Math.round((val / maxTypeRev) * 100));
                    return (
                      <div key={label} className="flex-1 flex flex-col items-center gap-1.5 h-full justify-end">
                        <span className="text-[10px] font-bold text-[#00026E] tabular-nums">{formatPrice(val)}</span>
                        <div className="w-full max-w-[44px] h-full flex items-end">
                          <div className="mti-bar-grow w-full rounded-t-md bg-[#00026E]" style={{ height: `${hPct}%` }} />
                        </div>
                        <span className="text-xs font-bold text-slate-600">{label}</span>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Live Engine Connectivity Probe */}
              <div className="lg:col-span-5 rounded-xl bg-white border border-slate-200 p-5 space-y-4">
                <div className="flex items-center justify-between">
                  <h2 className="text-sm font-extrabold text-[#00026E]">Live Inventory Engines</h2>
                  <button
                    type="button"
                    disabled={probingApis}
                    onClick={runApiProbe}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-[#00026E] px-3 py-1.5 text-xs font-bold text-white cursor-pointer disabled:opacity-60"
                  >
                    {probingApis && <InlineSpinner size="xs" tone="gold" />}
                    <span>{probingApis ? 'Probing APIs...' : 'Test Live APIs'}</span>
                  </button>
                </div>
                <div className="space-y-2.5 text-xs">
                  <div className="rounded-lg bg-[#F5F7FA] p-3 flex justify-between items-center">
                    <div>
                      <strong className="text-[#00026E] block">Priceline Flight Engine</strong>
                      <span className="text-slate-500">Global Airfare &amp; Fare Family Feed</span>
                    </div>
                    <span className="font-bold text-[#00026E]">
                      {apiReport
                        ? apiReport.priceline.reachable
                          ? `LIVE (${apiReport.priceline.latencyMs}ms)`
                          : apiReport.priceline.configured
                            ? `HTTP ${apiReport.priceline.status ?? 'ERR'}`
                            : 'Fallback Mode'
                        : 'Ready to Verify'}
                    </span>
                  </div>
                  <div className="rounded-lg bg-[#F5F7FA] p-3 flex justify-between items-center">
                    <div>
                      <strong className="text-[#00026E] block">Booking.com Hotel Engine</strong>
                      <span className="text-slate-500">Global Resort &amp; Room Availability</span>
                    </div>
                    <span className="font-bold text-[#00026E]">
                      {apiReport
                        ? apiReport.booking.reachable
                          ? `LIVE (${apiReport.booking.latencyMs}ms)`
                          : apiReport.booking.configured
                            ? `HTTP ${apiReport.booking.status ?? 'ERR'}`
                            : 'Fallback Mode'
                        : 'Ready to Verify'}
                    </span>
                  </div>
                  <div className="rounded-lg bg-blue-50/60 border border-blue-100 p-3 flex justify-between items-center">
                    <div>
                      <strong className="text-[#00026E] block">Checkout Gateways Active</strong>
                      <span className="text-slate-500">
                        {(settings.enabledPaymentMethods ?? DEFAULT_BUSINESS_SETTINGS.enabledPaymentMethods ?? []).length} channels ·{' '}
                        {(settings.enabledCardNetworks ?? DEFAULT_BUSINESS_SETTINGS.enabledCardNetworks ?? []).length} card networks
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => setTab('settings')}
                      className="rounded-md bg-white border border-slate-200 px-2.5 py-1 text-[11px] font-bold text-[#00026E] hover:bg-slate-50 cursor-pointer"
                    >
                      Configure
                    </button>
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* TAB 2: BOOKINGS */}
        {tab === 'bookings' && (
          <div className="mti-panel-enter rounded-xl bg-white border border-slate-200 p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-2">
                <div className="relative">
                  <Search className="h-4 w-4 text-slate-400 absolute left-3 top-2.5" />
                  <input
                    type="text"
                    value={bkSearch}
                    onChange={(e) => { setBkSearch(e.target.value); setBkPage(1); }}
                    placeholder="Search INVWE ref, PNR, traveler..."
                    className="mti-search-box rounded-lg border border-slate-200 bg-white pl-9 pr-3 py-1.5 text-xs"
                  />
                </div>
                <AnimatedSelectField
                  ariaLabel="Filter bookings by status"
                  size="sm"
                  showDescriptionInTrigger={false}
                  className="w-[148px]"
                  dropdownMinWidth={175}
                  value={bkStatus}
                  onChange={(val) => { setBkStatus(val); setBkPage(1); }}
                  options={[
                    { value: 'all', label: 'All Statuses' },
                    { value: 'pending', label: 'Pending' },
                    { value: 'confirmed', label: 'Confirmed' },
                    { value: 'checked_in', label: 'Checked In' },
                    { value: 'completed', label: 'Completed' },
                    { value: 'cancelled', label: 'Cancelled' },
                  ]}
                />
                <AnimatedSelectField
                  ariaLabel="Filter bookings by service type"
                  size="sm"
                  showDescriptionInTrigger={false}
                  className="w-[145px]"
                  dropdownMinWidth={175}
                  value={bkType}
                  onChange={(val) => { setBkType(val); setBkPage(1); }}
                  options={[
                    { value: 'all', label: 'All Services' },
                    { value: 'flight', label: 'Flight' },
                    { value: 'hotel', label: 'Hotel' },
                    { value: 'tour', label: 'Tour' },
                    { value: 'package', label: 'Package' },
                    { value: 'giftcard', label: 'Gift Card' },
                  ]}
                />
                <AnimatedSelectField
                  ariaLabel="Filter bookings by payment status"
                  size="sm"
                  showDescriptionInTrigger={false}
                  className="w-[150px]"
                  dropdownMinWidth={175}
                  value={bkPayStatus}
                  onChange={(val) => { setBkPayStatus(val); setBkPage(1); }}
                  options={[
                    { value: 'all', label: 'All Payments' },
                    { value: 'unpaid', label: 'Unpaid' },
                    { value: 'paid', label: 'Paid' },
                    { value: 'refunded', label: 'Refunded' },
                  ]}
                />
                <AnimatedSelectField
                  ariaLabel="Filter bookings by ticket delivery status"
                  size="sm"
                  showDescriptionInTrigger={false}
                  className="w-[175px]"
                  dropdownMinWidth={205}
                  value={bkTicketDelivery}
                  onChange={(val) => { setBkTicketDelivery(val); setBkPage(1); }}
                  options={[
                    { value: 'all', label: 'All Ticket Delivery' },
                    { value: 'pending', label: 'Pending Delivery' },
                    { value: 'issued', label: 'PNR Issued' },
                    { value: 'delivered', label: 'Ticket Delivered' },
                  ]}
                />
              </div>
              <button
                type="button"
                onClick={() => setShowNewBooking((v) => !v)}
                className="inline-flex items-center gap-1 rounded-lg bg-[#FCCD03] px-3.5 py-2 text-xs font-extrabold text-[#00026E] cursor-pointer"
              >
                <Plus className="h-3.5 w-3.5" /> Manual Booking
              </button>
            </div>

            {showNewBooking && (
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  setError('');
                  const check = validateBookingInput({
                    customerName: newBk.customerName,
                    customerEmail: newBk.customerEmail,
                    checkInDate: newBk.checkInDate,
                    travelersCount: Number(newBk.travelersCount),
                  });
                  if (!check.valid) {
                    setError(check.errors.join(' '));
                    return;
                  }
                  setSaving(true);
                  try {
                    await createBookingDoc({
                      bookingRef: generateBookingRef(),
                      userId: 'admin_manual',
                      customerName: newBk.customerName,
                      customerEmail: newBk.customerEmail,
                      customerPhone: newBk.customerPhone,
                      bookingType: newBk.bookingType,
                      title: newBk.title,
                      origin: newBk.origin,
                      destination: newBk.destination,
                      checkInDate: newBk.checkInDate,
                      travelersCount: Number(newBk.travelersCount),
                      baseAmount: Number(newBk.baseAmount),
                      markupAmount: 0,
                      taxAmount: 0,
                      totalAmount: Number(newBk.baseAmount),
                      currency: 'USD',
                      provider: 'MTI Admin Desk',
                      status: 'confirmed',
                      paymentStatus: 'paid',
                      notes: newBk.notes,
                    });
                    setShowNewBooking(false);
                    setNewBk({
                      customerName: '',
                      customerEmail: '',
                      customerPhone: '',
                      bookingType: 'flight',
                      title: '',
                      origin: 'DAC',
                      destination: '',
                      checkInDate: new Date().toISOString().slice(0, 10),
                      travelersCount: 1,
                      baseAmount: 100,
                      notes: '',
                    });
                    await loadAll();
                    setNotice('Manual booking created.');
                  } catch (err) {
                    setError(formatUserFacingError(err, 'Failed to create booking.'));
                  } finally {
                    setSaving(false);
                  }
                }}
                className="mti-panel-enter rounded-xl bg-[#F5F7FA] p-4 grid grid-cols-1 sm:grid-cols-4 gap-2.5 text-xs border border-slate-200"
              >
                <input required placeholder="Customer Name" value={newBk.customerName} onChange={(e) => setNewBk({ ...newBk, customerName: e.target.value })} className="rounded border border-slate-200 px-2.5 py-1.5 bg-white" />
                <input required type="email" placeholder="Customer Email" value={newBk.customerEmail} onChange={(e) => setNewBk({ ...newBk, customerEmail: e.target.value })} className="rounded border border-slate-200 px-2.5 py-1.5 bg-white" />
                <input placeholder="Phone (+880...)" value={newBk.customerPhone} onChange={(e) => setNewBk({ ...newBk, customerPhone: e.target.value })} className="rounded border border-slate-200 px-2.5 py-1.5 bg-white" />
                <AnimatedSelectField
                  ariaLabel="Manual booking service type"
                  size="sm"
                  showDescriptionInTrigger={false}
                  dropdownMinWidth={190}
                  value={newBk.bookingType}
                  onChange={(val) => setNewBk({ ...newBk, bookingType: val as Booking['bookingType'] })}
                  options={[
                    { value: 'flight', label: 'Flight' },
                    { value: 'hotel', label: 'Hotel' },
                    { value: 'tour', label: 'Tour' },
                    { value: 'package', label: 'Package' },
                    { value: 'giftcard', label: 'Gift Card' },
                  ]}
                />
                <input required placeholder="Booking Title" value={newBk.title} onChange={(e) => setNewBk({ ...newBk, title: e.target.value })} className="rounded border border-slate-200 px-2.5 py-1.5 bg-white sm:col-span-2" />
                <input placeholder="Origin (e.g. DAC)" value={newBk.origin} onChange={(e) => setNewBk({ ...newBk, origin: e.target.value })} className="rounded border border-slate-200 px-2.5 py-1.5 bg-white" />
                <input required placeholder="Destination" value={newBk.destination} onChange={(e) => setNewBk({ ...newBk, destination: e.target.value })} className="rounded border border-slate-200 px-2.5 py-1.5 bg-white" />
                <FieldDatePicker
                  variant="travel"
                  required
                  value={newBk.checkInDate}
                  onChange={(iso) => setNewBk({ ...newBk, checkInDate: iso })}
                  placeholder="Check-in / Departure"
                  ariaLabel="Manual booking travel date"
                />
                <input required type="number" min={1} max={20} placeholder="Travelers" value={newBk.travelersCount} onChange={(e) => setNewBk({ ...newBk, travelersCount: Number(e.target.value) })} className="rounded border border-slate-200 px-2.5 py-1.5 bg-white" />
                <input required type="number" min={1} placeholder="USD Amount" value={newBk.baseAmount} onChange={(e) => setNewBk({ ...newBk, baseAmount: Number(e.target.value) })} className="rounded border border-slate-200 px-2.5 py-1.5 bg-white" />
                <input placeholder="Internal Notes" value={newBk.notes} onChange={(e) => setNewBk({ ...newBk, notes: e.target.value })} className="rounded border border-slate-200 px-2.5 py-1.5 bg-white" />
                <div className="sm:col-span-4 flex justify-end gap-2">
                  <button type="button" onClick={() => setShowNewBooking(false)} className="rounded border border-slate-300 px-3 py-1.5 cursor-pointer bg-white">Cancel</button>
                  <button type="submit" disabled={saving} className="inline-flex items-center gap-1.5 rounded bg-[#00026E] text-white font-bold px-4 py-1.5 cursor-pointer disabled:opacity-60">
                    {saving && <InlineSpinner size="xs" tone="gold" />}
                    <span>{saving ? 'Saving...' : 'Save Booking'}</span>
                  </button>
                </div>
              </form>
            )}

            <div className="overflow-x-auto">
              <table className="w-full text-xs text-left">
                <thead className="bg-[#F5F7FA] text-slate-500">
                  <tr>
                    <th className="p-2.5">Ref / PNR &amp; E-Ticket</th>
                    <th className="p-2.5">Traveler</th>
                    <th className="p-2.5">Service, Route &amp; Details</th>
                    <th className="p-2.5">Amount</th>
                    <th className="p-2.5">Status</th>
                    <th className="p-2.5">Payment</th>
                    <th className="p-2.5 text-right">Actions &amp; Delivery</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {pagedBookings.items.map((b) => {
                    const deliveryState = b.ticketDeliveryStatus ?? 'pending';
                    return (
                    <tr key={b.id}>
                      <td className="p-2.5 align-top">
                        <span className="font-mono font-bold text-[#00026E] block">{b.bookingRef}</span>
                        {b.reservationPnr && (
                          <span className="block text-[10px] font-mono font-bold text-indigo-700 mt-0.5">
                            Res PNR: {b.reservationPnr}
                          </span>
                        )}
                        {b.airlinePnr && (
                          <span className="block text-[10px] font-mono font-bold text-blue-700">
                            Air PNR: {b.airlinePnr}
                          </span>
                        )}
                        {b.ticketNumber && (
                          <span className="block text-[10px] font-mono font-bold text-emerald-700">
                            TKT: {b.ticketNumber}
                          </span>
                        )}
                        {!b.reservationPnr && !b.airlinePnr && b.externalRef && (
                          <span className="block text-[10px] font-mono text-emerald-700">PNR: {b.externalRef}</span>
                        )}
                        <span
                          className={`inline-block mt-1 px-1.5 py-0.5 rounded text-[9px] font-extrabold uppercase ${
                            deliveryState === 'delivered'
                              ? 'bg-emerald-100 text-emerald-800'
                              : deliveryState === 'issued'
                                ? 'bg-blue-100 text-blue-800'
                                : 'bg-amber-100 text-amber-800'
                          }`}
                        >
                          {deliveryState === 'delivered' ? 'Ticket Delivered' : deliveryState === 'issued' ? 'PNR Issued' : 'Ticket Pending'}
                        </span>
                        {(b.airlineManageUrl || b.airlineTicketUrl) && (
                          <span className="inline-block ml-1 mt-1 px-1.5 py-0.5 rounded bg-indigo-50 text-indigo-700 text-[9px] font-extrabold uppercase">
                            Carrier Links
                          </span>
                        )}
                      </td>
                      <td className="p-2.5 align-top">
                        <p className="font-bold text-slate-900">{b.customerName}</p>
                        <p className="text-[11px] text-slate-500">{b.customerEmail}</p>
                        {b.customerPhone && <p className="text-[10px] text-slate-400">{b.customerPhone}</p>}
                      </td>
                      <td className="p-2.5 align-top max-w-xs">
                        <p className="font-semibold text-[#00026E]">{b.title}</p>
                        {b.subtitle && <p className="text-[11px] text-slate-600 mt-0.5">{b.subtitle}</p>}
                        <p className="text-[10px] text-slate-500 uppercase mt-0.5">
                          {b.bookingType} · {b.origin ? `${b.origin} → ` : ''}{b.destination} · {b.checkInDate}{b.checkOutDate ? ` → ${b.checkOutDate}` : ''} · {b.travelersCount} Pax
                        </p>
                      </td>
                      <td className="p-2.5 font-extrabold tabular-nums align-top">{formatPrice(b.totalAmount, b.currency)}</td>
                      <td className="p-2.5 align-top">
                        <AnimatedSelectField
                          ariaLabel={`Status for ${b.bookingRef}`}
                          size="sm"
                          showDescriptionInTrigger={false}
                          className="w-[132px]"
                          dropdownMinWidth={165}
                          value={b.status}
                          onChange={(val) =>
                            void updateBookingAdmin(b.id, { status: val as BookingStatus })
                              .then(loadAll)
                              .catch((err) => setError(formatUserFacingError(err, 'Failed to update booking status.')))
                          }
                          options={[
                            { value: 'pending', label: 'Pending' },
                            { value: 'confirmed', label: 'Confirmed' },
                            { value: 'checked_in', label: 'Checked In' },
                            { value: 'completed', label: 'Completed' },
                            { value: 'cancelled', label: 'Cancelled' },
                          ]}
                        />
                      </td>
                      <td className="p-2.5 align-top space-y-1.5">
                        <AnimatedSelectField
                          ariaLabel={`Payment status for ${b.bookingRef}`}
                          size="sm"
                          showDescriptionInTrigger={false}
                          className="w-[125px]"
                          dropdownMinWidth={155}
                          value={b.paymentStatus}
                          onChange={(val) =>
                            void updateBookingAdmin(b.id, { paymentStatus: val as Booking['paymentStatus'] })
                              .then(loadAll)
                              .catch((err) => setError(formatUserFacingError(err, 'Failed to update payment status.')))
                          }
                          options={[
                            { value: 'unpaid', label: 'Unpaid' },
                            { value: 'paid', label: 'Paid' },
                            { value: 'refunded', label: 'Refunded' },
                          ]}
                        />
                        <div className="flex items-center gap-1.5">
                          <PaymentLogo id={resolvePaymentBrandKey(b.paymentMethod)} size="sm" />
                        </div>
                        {b.paymentMethod && (
                          <span className="block text-[10px] font-semibold text-slate-600 max-w-[140px] truncate" title={b.paymentMethod}>
                            {b.paymentMethod}
                          </span>
                        )}
                        {extractPaymentTransactionRef(b.notes) && (
                          <span className="block text-[10px] font-mono text-emerald-700 font-bold">
                            {extractPaymentTransactionRef(b.notes)}
                          </span>
                        )}
                        {b.promoCode && (
                          <span className="inline-block rounded bg-amber-100 px-1.5 py-0.5 text-[9px] font-extrabold text-amber-900 uppercase">
                            Promo: {b.promoCode}
                          </span>
                        )}
                      </td>
                      <td className="p-2.5 text-right space-x-2 whitespace-nowrap align-top">
                        <button
                          type="button"
                          onClick={() => openDeliveryModal(b)}
                          className="rounded-md bg-[#00026E] hover:bg-[#0B1D8F] text-white px-2.5 py-1 text-[11px] font-bold cursor-pointer inline-flex items-center gap-1"
                          title="Enter Reservation PNR, Airline PNR & Ticket Number and Deliver"
                        >
                          <Send className="h-3 w-3" /> {b.ticketNumber || b.reservationPnr ? 'Update PNR' : 'Deliver Ticket'}
                        </button>
                        {b.paymentStatus === 'unpaid' && (
                          <button
                            type="button"
                            onClick={() =>
                              void updateBookingAdmin(b.id, { status: 'confirmed', paymentStatus: 'paid' })
                                .then(loadAll)
                                .catch((err) => setError(formatUserFacingError(err, 'Failed to approve booking.')))
                            }
                            className="text-emerald-700 font-bold hover:underline cursor-pointer"
                          >
                            Approve
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => setEditingBooking({ ...b })}
                          className="text-blue-700 font-bold hover:underline cursor-pointer inline-flex items-center gap-0.5"
                          title="Edit Booking"
                        >
                          <Edit3 className="h-3.5 w-3.5" /> Edit
                        </button>
                        <button
                          type="button"
                          onClick={() => setTicketBooking(b)}
                          className="text-slate-700 font-bold hover:underline cursor-pointer inline-flex items-center gap-0.5"
                          title="Print E-Ticket"
                        >
                          <Printer className="h-3.5 w-3.5" /> Ticket
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            void downloadETicketPdf(b, settings, {
                              withPrice: true,
                              forceShowUnmasked: true,
                              displayCurrency: currency,
                              exchangeRateBdt: settings.exchangeRateBdt || 120,
                            })
                          }
                          className="rounded bg-[#FCCD03]/30 hover:bg-[#FCCD03]/55 px-2 py-0.5 text-[10px] font-bold text-[#00026E] cursor-pointer"
                          title="Download PDF With Price"
                        >
                          PDF Price
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            void downloadETicketPdf(b, settings, {
                              withPrice: false,
                              forceShowUnmasked: true,
                              displayCurrency: currency,
                              exchangeRateBdt: settings.exchangeRateBdt || 120,
                            })
                          }
                          className="rounded border border-slate-200 hover:bg-slate-50 px-2 py-0.5 text-[10px] font-bold text-slate-600 cursor-pointer"
                          title="Download PDF Without Price"
                        >
                          PDF No-Price
                        </button>
                        {isAdmin && (
                          <button
                            type="button"
                            onClick={() =>
                              void deleteBookingAdmin(b.id)
                                .then(loadAll)
                                .catch((err) => setError(formatUserFacingError(err, 'Failed to delete booking.')))
                            }
                            className="text-rose-600 cursor-pointer"
                            aria-label="Delete booking"
                          >
                            <Trash2 className="h-3.5 w-3.5 inline" />
                          </button>
                        )}
                      </td>
                    </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            <div className="flex items-center justify-between text-xs text-slate-500 pt-2">
              <span>Showing page {pagedBookings.currentPage} of {pagedBookings.totalPages} ({pagedBookings.totalItems} total)</span>
              <div className="flex gap-1.5">
                <button type="button" disabled={pagedBookings.currentPage <= 1} onClick={() => setBkPage((p) => p - 1)} className="rounded border px-2.5 py-1 disabled:opacity-40 cursor-pointer">Prev</button>
                <button type="button" disabled={pagedBookings.currentPage >= pagedBookings.totalPages} onClick={() => setBkPage((p) => p + 1)} className="rounded border px-2.5 py-1 disabled:opacity-40 cursor-pointer">Next</button>
              </div>
            </div>
          </div>
        )}

        {/* TAB 2C: PAYMENTS, TRANSACTIONS LEDGER & GATEWAY RECONCILIATION */}
        {tab === 'payments' && (
          <div className="mti-panel-enter space-y-5">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              <button
                type="button"
                onClick={() => { setPayStatusFilter('paid'); setPayPage(1); }}
                className={`mti-feature-card mti-stagger-1 text-left rounded-xl bg-white border p-5 cursor-pointer ${
                  payStatusFilter === 'paid' ? 'border-[#00026E] ring-2 ring-[#00026E]/10' : 'border-slate-200'
                }`}
              >
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-slate-400">Settled Revenue</span>
                  <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                </div>
                <p className="text-2xl font-extrabold text-emerald-700 mt-1 tabular-nums">{formatPrice(paymentSummary.paidRevenue)}</p>
                <span className="text-[11px] text-slate-500">{paymentSummary.paidCount} paid settlements</span>
              </button>
              <button
                type="button"
                onClick={() => { setPayStatusFilter('unpaid'); setPayPage(1); }}
                className={`mti-feature-card mti-stagger-2 text-left rounded-xl bg-white border p-5 cursor-pointer ${
                  payStatusFilter === 'unpaid' ? 'border-[#00026E] ring-2 ring-[#00026E]/10' : 'border-slate-200'
                }`}
              >
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-slate-400">Pending Receivables</span>
                  <Wallet className="h-4 w-4 text-amber-600" />
                </div>
                <p className="text-2xl font-extrabold text-amber-700 mt-1 tabular-nums">{formatPrice(paymentSummary.unpaidDue)}</p>
                <span className="text-[11px] text-slate-500">{paymentSummary.unpaidCount} awaiting payment</span>
              </button>
              <button
                type="button"
                onClick={() => { setPayStatusFilter('refunded'); setPayPage(1); }}
                className={`mti-feature-card mti-stagger-3 text-left rounded-xl bg-white border p-5 cursor-pointer ${
                  payStatusFilter === 'refunded' ? 'border-[#00026E] ring-2 ring-[#00026E]/10' : 'border-slate-200'
                }`}
              >
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-slate-400">Refunded Volume</span>
                  <RotateCcw className="h-4 w-4 text-rose-600" />
                </div>
                <p className="text-2xl font-extrabold text-rose-700 mt-1 tabular-nums">{formatPrice(paymentSummary.refundedAmount)}</p>
                <span className="text-[11px] text-slate-500">{paymentSummary.refundedCount} refunded orders</span>
              </button>
              <button
                type="button"
                onClick={() => { setPayStatusFilter('all'); setPayPage(1); }}
                className={`mti-feature-card mti-stagger-4 text-left rounded-xl bg-white border p-5 cursor-pointer ${
                  payStatusFilter === 'all' ? 'border-[#00026E] ring-2 ring-[#00026E]/10' : 'border-slate-200'
                }`}
              >
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-slate-400">Promo Savings Granted</span>
                  <Tag className="h-4 w-4 text-[#00026E]" />
                </div>
                <p className="text-2xl font-extrabold text-[#00026E] mt-1 tabular-nums">{formatPrice(paymentSummary.totalDiscountsSaved)}</p>
                <span className="text-[11px] text-slate-500">{paymentSummary.totalTransactions} total ledger records</span>
              </button>
            </div>

            {/* Channel Analytics & Quick Gateway Control */}
            <div className="rounded-xl bg-white border border-slate-200 p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="text-sm font-extrabold text-[#00026E]">Payment Channel Performance &amp; Gateway Controls</h2>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Real-time settlement distribution across Cards, bKash, Nagad, Bank/NPSB, and 0% EMI.
                  </p>
                </div>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={handleExportPaymentsCsv}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 px-3 py-1.5 text-xs font-bold text-[#00026E] cursor-pointer"
                  >
                    <Download className="h-3.5 w-3.5" /> Export Payments CSV
                  </button>
                  <button
                    type="button"
                    onClick={() => setTab('settings')}
                    className="mti-cta-sheen inline-flex items-center gap-1.5 rounded-lg bg-[#00026E] hover:bg-[#0B1D8F] px-3.5 py-1.5 text-xs font-extrabold text-white cursor-pointer"
                  >
                    <CreditCard className="h-3.5 w-3.5 text-[#FCCD03]" /> Configure Gateways &amp; Card Networks
                  </button>
                </div>
              </div>

              {paymentSummary.channelBreakdown.length === 0 ? (
                <p className="text-xs text-slate-500 py-2">No payment records recorded yet.</p>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                  {paymentSummary.channelBreakdown.map((ch) => {
                    const sharePct = paymentSummary.paidRevenue > 0
                      ? Math.min(100, Math.max(8, Math.round((ch.amount / paymentSummary.paidRevenue) * 100)))
                      : 12;
                    return (
                      <div key={ch.channel} className="rounded-xl bg-[#F5F7FA] border border-slate-200 p-3.5 space-y-2">
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-2 min-w-0">
                            <PaymentLogo id={ch.brandKey} size="sm" />
                            <div className="min-w-0">
                              <strong className="text-xs font-extrabold text-[#00026E] block truncate">{ch.channel}</strong>
                              <span className="text-[10px] text-slate-500">{ch.count} transaction{ch.count === 1 ? '' : 's'}</span>
                            </div>
                          </div>
                          <span className="text-xs font-extrabold text-[#00026E] tabular-nums">{formatPrice(ch.amount)}</span>
                        </div>
                        <div className="h-1.5 w-full rounded-full bg-slate-200 overflow-hidden">
                          <div
                            className="mti-step-fill h-full rounded-full bg-gradient-to-r from-[#00026E] to-blue-600"
                            style={{ width: `${sharePct}%` }}
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Searchable Ledger Table */}
            <div className="rounded-xl bg-white border border-slate-200 p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-2">
                  <div className="relative">
                    <Search className="h-4 w-4 text-slate-400 absolute left-3 top-2.5" />
                    <input
                      type="text"
                      value={paySearch}
                      onChange={(e) => { setPaySearch(e.target.value); setPayPage(1); }}
                      placeholder="Search TrxID, ref, method, promo, traveler..."
                      className="mti-search-box rounded-lg border border-slate-200 bg-white pl-9 pr-3 py-1.5 text-xs w-64"
                    />
                  </div>
                  <AnimatedSelectField
                    ariaLabel="Filter ledger by payment status"
                    size="sm"
                    showDescriptionInTrigger={false}
                    className="w-[185px]"
                    dropdownMinWidth={210}
                    value={payStatusFilter}
                    onChange={(val) => { setPayStatusFilter(val as 'all' | 'paid' | 'unpaid' | 'refunded'); setPayPage(1); }}
                    options={[
                      { value: 'all', label: 'All Payment Statuses' },
                      { value: 'paid', label: 'Paid' },
                      { value: 'unpaid', label: 'Unpaid' },
                      { value: 'refunded', label: 'Refunded' },
                    ]}
                  />
                  <AnimatedSelectField
                    ariaLabel="Filter ledger by payment channel"
                    size="sm"
                    showDescriptionInTrigger={false}
                    className="w-[235px]"
                    dropdownMinWidth={260}
                    value={payChannelFilter}
                    onChange={(val) => { setPayChannelFilter(val); setPayPage(1); }}
                    options={[
                      { value: 'all', label: 'All Channels' },
                      { value: 'card', label: 'Cards (VISA / MC / AMEX / Any Card)' },
                      { value: 'bkash', label: 'bKash' },
                      { value: 'nagad', label: 'Nagad' },
                      { value: 'other_mfs', label: 'Other MFS (Rocket / Upay / Tap)' },
                      { value: 'bank', label: 'Bank / NPSB / Net Banking' },
                      { value: 'emi', label: '0% EMI' },
                    ]}
                  />
                </div>
                <span className="text-[11px] font-semibold text-slate-500">
                  {pagedPayments.totalItems} matching transaction{pagedPayments.totalItems === 1 ? '' : 's'}
                </span>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-xs text-left">
                  <thead className="bg-[#F5F7FA] text-slate-500">
                    <tr>
                      <th className="p-2.5">Ref &amp; Date</th>
                      <th className="p-2.5">Traveler</th>
                      <th className="p-2.5">Gateway &amp; Trx Reference</th>
                      <th className="p-2.5">Fare &amp; Promo</th>
                      <th className="p-2.5">Settlement</th>
                      <th className="p-2.5 text-right">Ledger Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {pagedPayments.items.map((b) => {
                      const brandKey = resolvePaymentBrandKey(b.paymentMethod);
                      const trxRef = extractPaymentTransactionRef(b.notes);
                      return (
                        <tr key={b.id}>
                          <td className="p-2.5 align-top">
                            <span className="font-mono font-bold text-[#00026E] block">{b.bookingRef}</span>
                            <span className="text-[10px] text-slate-500 block mt-0.5">{b.checkInDate}</span>
                            <span className="text-[10px] uppercase font-bold text-slate-400">{b.bookingType}</span>
                          </td>
                          <td className="p-2.5 align-top">
                            <p className="font-bold text-slate-900">{b.customerName}</p>
                            <p className="text-[11px] text-slate-500">{b.customerEmail}</p>
                          </td>
                          <td className="p-2.5 align-top">
                            <div className="flex items-center gap-2">
                              <PaymentLogo id={brandKey} size="sm" />
                              <div>
                                <p className="font-bold text-[#00026E]">{b.paymentMethod || 'Pending Selection'}</p>
                                {trxRef && <p className="font-mono text-[10px] font-bold text-emerald-700">{trxRef}</p>}
                              </div>
                            </div>
                          </td>
                          <td className="p-2.5 align-top tabular-nums">
                            <p className="font-extrabold text-[#00026E]">{formatPrice(b.totalAmount, b.currency)}</p>
                            <p className="text-[10px] text-slate-500">
                              Base {formatPrice(b.baseAmount, b.currency)} · Tax {formatPrice(b.taxAmount, b.currency)}
                            </p>
                            {(b.discountAmount ?? 0) > 0 && (
                              <p className="text-[10px] font-bold text-emerald-700">
                                -{formatPrice(b.discountAmount ?? 0, b.currency)} {b.promoCode ? `(${b.promoCode})` : ''}
                              </p>
                            )}
                          </td>
                          <td className="p-2.5 align-top">
                            <span
                              className={`inline-block px-2 py-0.5 rounded font-extrabold uppercase text-[10px] ${
                                b.paymentStatus === 'paid'
                                  ? 'bg-emerald-100 text-emerald-800'
                                  : b.paymentStatus === 'refunded'
                                    ? 'bg-rose-100 text-rose-800'
                                    : 'bg-amber-100 text-amber-800'
                              }`}
                            >
                              {b.paymentStatus}
                            </span>
                          </td>
                          <td className="p-2.5 text-right space-x-2 whitespace-nowrap align-top">
                            {b.paymentStatus === 'unpaid' && (
                              <button
                                type="button"
                                onClick={() =>
                                  void updateBookingAdmin(b.id, {
                                    paymentStatus: 'paid',
                                    status: b.status === 'pending' ? 'confirmed' : b.status,
                                  })
                                    .then(() => {
                                      setNotice(`Marked ${b.bookingRef} as Paid & Confirmed.`);
                                      return loadAll();
                                    })
                                    .catch((err) => setError(formatUserFacingError(err, 'Failed to mark booking paid.')))
                                }
                                className="rounded bg-emerald-600 hover:bg-emerald-700 text-white px-2.5 py-1 text-[11px] font-bold cursor-pointer"
                              >
                                Mark Paid
                              </button>
                            )}
                            {b.paymentStatus === 'paid' && (
                              <button
                                type="button"
                                onClick={() =>
                                  void updateBookingAdmin(b.id, { paymentStatus: 'refunded' })
                                    .then(() => {
                                      setNotice(`Marked ${b.bookingRef} as Refunded.`);
                                      return loadAll();
                                    })
                                    .catch((err) => setError(formatUserFacingError(err, 'Failed to refund booking.')))
                                }
                                className="rounded border border-rose-200 bg-rose-50 hover:bg-rose-100 text-rose-700 px-2 py-1 text-[11px] font-bold cursor-pointer"
                              >
                                Refund
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => setEditingBooking({ ...b })}
                              className="text-blue-700 font-bold hover:underline cursor-pointer inline-flex items-center gap-0.5"
                            >
                              <Edit3 className="h-3.5 w-3.5" /> Edit
                            </button>
                            <button
                              type="button"
                              onClick={() => setTicketBooking(b)}
                              className="text-slate-700 font-bold hover:underline cursor-pointer inline-flex items-center gap-0.5"
                            >
                              <Printer className="h-3.5 w-3.5" /> Receipt
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              <div className="flex items-center justify-between text-xs text-slate-500 pt-2">
                <span>Showing page {pagedPayments.currentPage} of {pagedPayments.totalPages} ({pagedPayments.totalItems} total)</span>
                <div className="flex gap-1.5">
                  <button type="button" disabled={pagedPayments.currentPage <= 1} onClick={() => setPayPage((p) => p - 1)} className="rounded border px-2.5 py-1 disabled:opacity-40 cursor-pointer">Prev</button>
                  <button type="button" disabled={pagedPayments.currentPage >= pagedPayments.totalPages} onClick={() => setPayPage((p) => p + 1)} className="rounded border px-2.5 py-1 disabled:opacity-40 cursor-pointer">Next</button>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* TAB 2B: MANUAL FLIGHT INVENTORY (DOMESTIC & INTERNATIONAL, FILTER BY AIRLINE) */}
        {tab === 'flights' && (
          <div className="rounded-xl bg-white border border-slate-200 p-5 space-y-4">
            <div className="rounded-xl bg-[#F5F7FA] border border-slate-200 p-3.5 flex flex-wrap items-center justify-between gap-3 text-xs">
              <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
                <span className="font-extrabold text-[#00026E]">
                  Multi-City Search: {settings.enableMultiCityFlights !== false ? `Enabled (Max ${settings.multiCityMaxLegs ?? 4} Legs)` : 'Disabled'}
                </span>
                <span className="text-slate-300">|</span>
                <span className="font-bold text-slate-700">
                  GDS RBD Matrix: {settings.enableGdsClassMatrix !== false ? `Active (${settings.gdsDefaultSortOrder === 'cabin_order' ? 'Cabin Order' : 'Lowest Fare First'})` : 'Hidden'}
                </span>
                <span className="text-slate-300">|</span>
                <span className="text-slate-600">
                  Active Schedules: <strong>{manualFlights.filter((f) => f.active).length}</strong> / {manualFlights.length}
                </span>
              </div>
              <button
                type="button"
                onClick={() => setTab('settings')}
                className="rounded-lg bg-white border border-slate-200 hover:border-[#00026E] px-3 py-1.5 text-[11px] font-bold text-[#00026E] cursor-pointer"
              >
                Configure Multi-City &amp; GDS Settings →
              </button>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-2">
                <div className="inline-flex rounded-lg bg-[#F5F7FA] p-1 border border-slate-200">
                  {(
                    [
                      ['all', 'All Routes'],
                      ['domestic', 'Domestic'],
                      ['international', 'International'],
                    ] as const
                  ).map(([val, lbl]) => (
                    <button
                      key={val}
                      type="button"
                      onClick={() => {
                        setFltScope(val);
                        setFltAirline('all');
                        setFltPage(1);
                      }}
                      className={`px-3 py-1 rounded-md text-xs font-bold cursor-pointer ${
                        fltScope === val ? 'bg-[#00026E] text-white' : 'text-slate-600 hover:bg-white'
                      }`}
                    >
                      {lbl}
                    </button>
                  ))}
                </div>

                <AnimatedSelectField
                  ariaLabel="Filter manual flights by airline"
                  size="sm"
                  showDescriptionInTrigger={false}
                  className="w-[175px]"
                  dropdownMinWidth={220}
                  value={fltAirline}
                  onChange={(val) => {
                    setFltAirline(val);
                    setFltPage(1);
                  }}
                  options={[
                    { value: 'all', label: 'All Airlines' },
                    ...airlineOptions.map((air) => ({ value: air, label: air })),
                  ]}
                />

                <AnimatedSelectField
                  ariaLabel="Filter manual flights by cabin"
                  size="sm"
                  showDescriptionInTrigger={false}
                  className="w-[165px]"
                  dropdownMinWidth={205}
                  value={fltCabin}
                  onChange={(val) => {
                    setFltCabin(val);
                    setFltPage(1);
                  }}
                  options={[
                    { value: 'all', label: 'All Cabins' },
                    { value: 'ECO', label: 'Economy (ECO)' },
                    { value: 'PEC', label: 'Premium Economy (PEC)' },
                    { value: 'BUS', label: 'Business (BUS)' },
                    { value: 'FST', label: 'First Class (FST)' },
                  ]}
                />

                <input
                  type="text"
                  value={fltSearch}
                  onChange={(e) => {
                    setFltSearch(e.target.value);
                    setFltPage(1);
                  }}
                  placeholder="Search flight #, route, city..."
                  className="mti-search-box rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs"
                />
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setShowIataExplorer((v) => !v)}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 px-3 py-2 text-xs font-bold text-[#00026E] cursor-pointer"
                >
                  <Globe className="h-3.5 w-3.5" />
                  IATA Directory ({IATA_AIRLINES.length} Airlines · {airportCount.toLocaleString()} Airports)
                  {showIataExplorer ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setFlightForm({
                      id: '',
                      flightScope: fltScope === 'international' ? 'international' : 'domestic',
                      airline: fltScope === 'international' ? 'Emirates' : 'US-Bangla Airlines',
                      airlineCode: fltScope === 'international' ? 'EK' : 'BS',
                      flightNumber: '',
                      aircraft: fltScope === 'international' ? 'Boeing 777-300ER' : 'Boeing 737-800',
                      origin: 'DAC',
                      originCity: 'Dhaka',
                      originAirport: 'Hazrat Shahjalal International Airport',
                      destination: fltScope === 'international' ? 'DXB' : 'CXB',
                      destinationCity: fltScope === 'international' ? 'Dubai' : "Cox's Bazar",
                      destinationAirport: fltScope === 'international' ? 'Dubai International Airport' : "Cox's Bazar Airport",
                      departureTime: '09:30',
                      arrivalTime: fltScope === 'international' ? '13:00' : '10:35',
                      durationMinutes: fltScope === 'international' ? 330 : 65,
                      stops: 0,
                      cabinClass: 'ECO',
                      basePrice: fltScope === 'international' ? 460 : 42,
                      baggageAllowance: fltScope === 'international' ? '30kg Checked + 7kg Cabin' : '20kg Checked + 7kg Cabin',
                      availableSeats: 30,
                      refundable: true,
                      active: true,
                    });
                    setShowFlightForm(true);
                  }}
                  className="inline-flex items-center gap-1 rounded-lg bg-[#FCCD03] px-3.5 py-2 text-xs font-extrabold text-[#00026E] cursor-pointer"
                >
                  <Plus className="h-3.5 w-3.5" /> Add Manual Flight
                </button>
              </div>
            </div>

            {showIataExplorer && (
              <div className="mti-dropdown-enter rounded-xl bg-[#F5F7FA] border border-slate-200 p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h3 className="text-xs font-extrabold text-[#00026E]">
                      Global IATA Airlines &amp; Member Airports Reference
                    </h3>
                    <p className="text-[11px] text-slate-500">
                      Click any airline or airport below when adding flights to pre-populate official codes, flags, and logos.
                    </p>
                  </div>
                  <div className="relative w-full sm:w-72">
                    <Search className="h-3.5 w-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 z-10" />
                    <input
                      type="text"
                      value={iataExplorerQuery}
                      onChange={(e) => setIataExplorerQuery(e.target.value)}
                      placeholder="Filter airline code (EK), city, country..."
                      className="mti-search-box w-full rounded-lg border border-slate-200 bg-white pl-8 pr-3 py-1.5 text-xs"
                    />
                  </div>
                </div>
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                  <div className="rounded-lg bg-white border border-slate-200 p-3">
                    <p className="text-[11px] font-extrabold text-[#00026E] uppercase mb-2">
                      IATA Airlines ({searchIataAirlines(iataExplorerQuery, 1000).length})
                    </p>
                    <div className="max-h-56 overflow-y-auto divide-y divide-slate-100">
                      {searchIataAirlines(iataExplorerQuery, 150).map((al) => (
                        <div key={`${al.code}-${al.icao}-${al.name}`} className="py-1.5 flex items-center justify-between gap-2">
                          <div className="flex items-center gap-2 min-w-0">
                            <AirlineLogo code={al.code} name={al.name} size="sm" />
                            <div className="min-w-0">
                              <p className="font-bold text-slate-800 truncate">{al.name}</p>
                              <p className="text-[10px] text-slate-500 flex items-center gap-1">
                                <CountryFlag countryCode={al.countryCode} countryName={al.country} size="sm" />
                                <span>{al.country} · ICAO {al.icao}{al.prefix3 ? ` · #${al.prefix3}` : ''}</span>
                              </p>
                            </div>
                          </div>
                          <button
                            type="button"
                            onClick={() => {
                              setFlightForm((prev) => ({
                                ...prev,
                                airline: al.name,
                                airlineCode: al.code,
                                flightNumber: prev.flightNumber || `${al.code}-`,
                              }));
                              setShowFlightForm(true);
                            }}
                            className="rounded bg-slate-100 hover:bg-[#FCCD03] px-2 py-0.5 font-mono text-[11px] font-extrabold text-[#00026E] cursor-pointer shrink-0"
                          >
                            Use {al.code}
                          </button>
                        </div>
                      ))}
                    </div>
                  </div>

                  <div className="rounded-lg bg-white border border-slate-200 p-3">
                    <p className="text-[11px] font-extrabold text-[#00026E] uppercase mb-2">
                      IATA Airports ({searchIataAirportsAndAirlines(iataExplorerQuery, 1000).airports.length})
                    </p>
                    <div className="max-h-56 overflow-y-auto divide-y divide-slate-100">
                      {searchIataAirportsAndAirlines(iataExplorerQuery, 150).airports.map((ap) => (
                        <div key={ap.code} className="py-1.5 flex items-center justify-between gap-2">
                          <div className="flex items-center gap-2 min-w-0">
                            <CountryFlag countryCode={ap.countryCode} countryName={ap.country} size="md" />
                            <div className="min-w-0">
                              <p className="font-bold text-slate-800 truncate">{ap.city}, {ap.country}</p>
                              <p className="text-[10px] text-slate-500 truncate">{ap.name}</p>
                            </div>
                          </div>
                          <div className="flex items-center gap-1 shrink-0">
                            <button
                              type="button"
                              onClick={() => {
                                setFlightForm((prev) => ({
                                  ...prev,
                                  origin: ap.code,
                                  originCity: ap.city,
                                  originAirport: ap.name,
                                  flightScope: ap.countryCode === 'BD' && prev.destinationCity ? prev.flightScope : ap.countryCode === 'BD' ? prev.flightScope : 'international',
                                }));
                                setShowFlightForm(true);
                              }}
                              className="rounded bg-slate-100 hover:bg-[#00026E] hover:text-white px-2 py-0.5 font-mono text-[10px] font-bold text-[#00026E] cursor-pointer"
                            >
                              From {ap.code}
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setFlightForm((prev) => ({
                                  ...prev,
                                  destination: ap.code,
                                  destinationCity: ap.city,
                                  destinationAirport: ap.name,
                                  flightScope: prev.origin === 'DAC' && ap.countryCode === 'BD' ? 'domestic' : 'international',
                                }));
                                setShowFlightForm(true);
                              }}
                              className="rounded bg-[#FCCD03]/40 hover:bg-[#FCCD03] px-2 py-0.5 font-mono text-[10px] font-bold text-[#00026E] cursor-pointer"
                            >
                              To {ap.code}
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              </div>
            )}

            {showFlightForm && (
              <form onSubmit={handleSaveFlight} className="mti-panel-enter rounded-xl bg-[#F5F7FA] p-4 grid grid-cols-1 sm:grid-cols-4 gap-3 text-xs border border-slate-200">
                <div>
                  <label className="block font-semibold text-slate-600 mb-1">Route Scope</label>
                  <AnimatedSelectField
                    ariaLabel="Route scope"
                    showDescriptionInTrigger={false}
                    dropdownMinWidth={205}
                    value={flightForm.flightScope}
                    onChange={(val) => setFlightForm({ ...flightForm, flightScope: val as FlightScope })}
                    options={[
                      { value: 'domestic', label: 'Domestic Flight' },
                      { value: 'international', label: 'International Flight' },
                    ]}
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="block font-semibold text-slate-600 mb-1">IATA Airline (Official Logo &amp; Code)</label>
                  <AirlineCombobox
                    airlineCode={flightForm.airlineCode}
                    airlineName={flightForm.airline}
                    onSelect={(al) =>
                      setFlightForm((prev) => ({
                        ...prev,
                        airline: al.name,
                        airlineCode: al.code,
                        flightNumber: prev.flightNumber || `${al.code}-`,
                      }))
                    }
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-600 mb-1">Flight Number</label>
                  <input required placeholder="BS-157" value={flightForm.flightNumber} onChange={(e) => setFlightForm({ ...flightForm, flightNumber: e.target.value.toUpperCase() })} className="w-full rounded border border-slate-200 px-3 py-2.5 bg-white font-mono uppercase" />
                </div>

                <div className="sm:col-span-2">
                  <label className="block font-semibold text-slate-600 mb-1">Origin IATA Airport</label>
                  <FlightLocationCombobox
                    value={flightForm.origin}
                    excludeCode={flightForm.destination}
                    variant="compact"
                    placeholder="Search origin airport, city, country or airline..."
                    onChange={(code, ap) =>
                      setFlightForm((prev) => {
                        const destAp = findAirportByCode(prev.destination);
                        const bothBd = ap?.countryCode === 'BD' && destAp?.countryCode === 'BD';
                        return {
                          ...prev,
                          origin: code,
                          originCity: ap?.city || prev.originCity,
                          originAirport: ap?.name || prev.originAirport,
                          flightScope: bothBd ? 'domestic' : 'international',
                        };
                      })
                    }
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="block font-semibold text-slate-600 mb-1">Destination IATA Airport</label>
                  <FlightLocationCombobox
                    value={flightForm.destination}
                    excludeCode={flightForm.origin}
                    variant="compact"
                    placeholder="Search destination airport, city, country or airline..."
                    onChange={(code, ap) =>
                      setFlightForm((prev) => {
                        const origAp = findAirportByCode(prev.origin);
                        const bothBd = origAp?.countryCode === 'BD' && ap?.countryCode === 'BD';
                        return {
                          ...prev,
                          destination: code,
                          destinationCity: ap?.city || prev.destinationCity,
                          destinationAirport: ap?.name || prev.destinationAirport,
                          flightScope: bothBd ? 'domestic' : 'international',
                        };
                      })
                    }
                  />
                </div>

                <div>
                  <label className="block font-semibold text-slate-600 mb-1">Departure Time</label>
                  <input required placeholder="09:30" value={flightForm.departureTime} onChange={(e) => setFlightForm({ ...flightForm, departureTime: e.target.value })} className="w-full rounded border border-slate-200 px-3 py-2 bg-white font-mono" />
                </div>
                <div>
                  <label className="block font-semibold text-slate-600 mb-1">Arrival Time</label>
                  <input required placeholder="10:35" value={flightForm.arrivalTime} onChange={(e) => setFlightForm({ ...flightForm, arrivalTime: e.target.value })} className="w-full rounded border border-slate-200 px-3 py-2 bg-white font-mono" />
                </div>
                <div>
                  <label className="block font-semibold text-slate-600 mb-1">Duration (mins)</label>
                  <input required type="number" min={20} max={2400} value={flightForm.durationMinutes} onChange={(e) => setFlightForm({ ...flightForm, durationMinutes: Number(e.target.value) })} className="w-full rounded border border-slate-200 px-3 py-2 bg-white" />
                </div>
                <div>
                  <label className="block font-semibold text-slate-600 mb-1">Stops</label>
                  <input required type="number" min={0} max={5} value={flightForm.stops} onChange={(e) => setFlightForm({ ...flightForm, stops: Number(e.target.value) })} className="w-full rounded border border-slate-200 px-3 py-2 bg-white" />
                </div>

                <div>
                  <label className="block font-semibold text-slate-600 mb-1">Cabin Class</label>
                  <AnimatedSelectField
                    ariaLabel="Flight cabin class"
                    showDescriptionInTrigger={false}
                    dropdownMinWidth={210}
                    value={flightForm.cabinClass}
                    onChange={(val) => setFlightForm({ ...flightForm, cabinClass: val })}
                    options={[
                      { value: 'ECO', label: 'Economy (ECO)' },
                      { value: 'PEC', label: 'Premium Economy (PEC)' },
                      { value: 'BUS', label: 'Business (BUS)' },
                      { value: 'FST', label: 'First Class (FST)' },
                    ]}
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-600 mb-1">Base Fare (USD)</label>
                  <input required type="number" min={5} step="0.5" value={flightForm.basePrice} onChange={(e) => setFlightForm({ ...flightForm, basePrice: Number(e.target.value) })} className="w-full rounded border border-slate-200 px-3 py-2 bg-white" />
                </div>
                <div>
                  <label className="block font-semibold text-slate-600 mb-1">Aircraft Model</label>
                  <input placeholder="Boeing 737-800" value={flightForm.aircraft} onChange={(e) => setFlightForm({ ...flightForm, aircraft: e.target.value })} className="w-full rounded border border-slate-200 px-3 py-2 bg-white" />
                </div>
                <div>
                  <label className="block font-semibold text-slate-600 mb-1">Available Seats</label>
                  <input required type="number" min={0} max={600} value={flightForm.availableSeats} onChange={(e) => setFlightForm({ ...flightForm, availableSeats: Number(e.target.value) })} className="w-full rounded border border-slate-200 px-3 py-2 bg-white" />
                </div>

                <div className="sm:col-span-2">
                  <label className="block font-semibold text-slate-600 mb-1">Baggage Allowance</label>
                  <input placeholder="20kg Checked + 7kg Cabin" value={flightForm.baggageAllowance} onChange={(e) => setFlightForm({ ...flightForm, baggageAllowance: e.target.value })} className="w-full rounded border border-slate-200 px-3 py-2 bg-white" />
                </div>
                <div className="sm:col-span-2 flex flex-wrap items-end justify-between gap-3">
                  <div className="flex flex-wrap gap-4 pb-2">
                    <label className="inline-flex items-center gap-2 font-bold">
                      <input type="checkbox" checked={flightForm.refundable} onChange={(e) => setFlightForm({ ...flightForm, refundable: e.target.checked })} /> Refundable Fare
                    </label>
                    <label className="inline-flex items-center gap-2 font-bold">
                      <input type="checkbox" checked={flightForm.active} onChange={(e) => setFlightForm({ ...flightForm, active: e.target.checked })} /> Live in Search
                    </label>
                  </div>
                  <div className="flex gap-2">
                    <button type="button" onClick={() => setShowFlightForm(false)} className="rounded border border-slate-300 bg-white px-3 py-1.5 cursor-pointer">Cancel</button>
                    <button type="submit" disabled={saving} className="inline-flex items-center gap-1.5 rounded bg-[#00026E] px-4 py-1.5 font-bold text-white cursor-pointer disabled:opacity-60">
                      {saving && <InlineSpinner size="xs" tone="gold" />}
                      <span>{saving ? 'Saving...' : 'Save Manual Flight'}</span>
                    </button>
                  </div>
                </div>
                <div className="sm:col-span-4 rounded-xl bg-white border border-slate-200 p-3 space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-[11px] font-extrabold uppercase tracking-wider text-[#00026E]">
                      Live GDS Booking-Class (RBD) &amp; Multi-City Fare Preview
                    </span>
                    <span className="text-[11px] text-slate-500">
                      Automatically generated for One-Way, Round-Trip &amp; Multi-City search results
                    </span>
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-6 gap-2">
                    {buildGdsClassesForFlight({
                      aircraft: flightForm.aircraft || 'Boeing 737-800',
                      airlineCode: (flightForm.airlineCode || 'BS').toUpperCase(),
                      searchedCabin: flightForm.cabinClass || 'ECO',
                      searchedPrice: Math.max(5, Number(flightForm.basePrice) || 45),
                      searchedSeats: Math.max(1, Number(flightForm.availableSeats) || 36),
                      isDomestic: flightForm.flightScope === 'domestic',
                      isRoundWay: false,
                      refundable: flightForm.refundable,
                      baggage: {
                        carryOn: '7kg Cabin',
                        checked: flightForm.baggageAllowance || '20kg Checked',
                      },
                    })
                      .slice(0, 6)
                      .map((gds) => (
                        <div key={gds.rbd} className="rounded-lg bg-[#F5F7FA] border border-slate-200 px-2.5 py-1.5 tabular-nums">
                          <div className="flex items-center justify-between font-mono text-[11px] font-extrabold text-[#00026E]">
                            <span>{gds.rbd}{gds.seatsAvailable}</span>
                            <span className="text-[9px] text-slate-500">{gds.cabinCode}</span>
                          </div>
                          <div className="text-[11px] font-bold text-emerald-700 mt-0.5">
                            {formatPrice(gds.totalPrice, 'USD')}
                          </div>
                          <div className="text-[9px] font-mono text-slate-400 truncate">{gds.fareBasis}</div>
                        </div>
                      ))}
                  </div>
                </div>
              </form>
            )}

            <div className="overflow-x-auto">
              <table className="w-full text-xs text-left">
                <thead className="bg-[#F5F7FA] text-slate-500">
                  <tr>
                    <th className="p-2.5">Flight #</th>
                    <th className="p-2.5">Airline</th>
                    <th className="p-2.5">Scope</th>
                    <th className="p-2.5">Route</th>
                    <th className="p-2.5">Schedule</th>
                    <th className="p-2.5">Cabin &amp; Base</th>
                    <th className="p-2.5">Seats</th>
                    <th className="p-2.5">Status</th>
                    <th className="p-2.5 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {pagedFlights.items.length === 0 ? (
                    <tr>
                      <td colSpan={9} className="p-6 text-center text-slate-500">
                        No manual flights match the selected airline or route filters.
                      </td>
                    </tr>
                  ) : (
                    pagedFlights.items.map((f) => (
                      <tr key={f.id}>
                        <td className="p-2.5 font-mono font-bold text-[#00026E]">{f.flightNumber}</td>
                        <td className="p-2.5">
                          <div className="flex items-center gap-2">
                            <AirlineLogo code={f.airlineCode} name={f.airline} size="sm" />
                            <div>
                              <p className="font-bold">{f.airline}</p>
                              <p className="text-[11px] text-slate-500">{f.airlineCode} · {f.aircraft || 'Jet'}</p>
                            </div>
                          </div>
                        </td>
                        <td className="p-2.5">
                          <span className={`px-2 py-0.5 rounded font-bold uppercase text-[10px] ${
                            f.flightScope === 'domestic'
                              ? 'bg-emerald-100 text-emerald-800'
                              : 'bg-blue-100 text-[#00026E]'
                          }`}>
                            {f.flightScope}
                          </span>
                        </td>
                        <td className="p-2.5 font-bold">
                          {f.origin} → {f.destination}
                          <span className="block text-[11px] font-normal text-slate-500">
                            {f.originCity || f.origin} to {f.destinationCity || f.destination}
                          </span>
                        </td>
                        <td className="p-2.5 font-mono">
                          {f.departureTime} → {f.arrivalTime}
                          <span className="block font-sans text-[11px] text-slate-500">
                            {f.durationMinutes}m · {f.stops === 0 ? 'Non-Stop' : `${f.stops} Stop`}
                          </span>
                        </td>
                        <td className="p-2.5">
                          <span className="font-extrabold text-[#00026E] tabular-nums">{formatPrice(f.basePrice, f.currency)}</span>
                          <span className="block text-[11px] text-slate-500">{f.cabinClass}</span>
                        </td>
                        <td className="p-2.5 font-bold tabular-nums">{f.availableSeats}</td>
                        <td className="p-2.5">
                          <button
                            type="button"
                            onClick={() =>
                              void updateManualFlightDoc(f.id, { active: !f.active })
                                .then(() => Promise.all([loadAll(), refreshCatalog()]))
                                .catch((err) => setError(formatUserFacingError(err, 'Failed to toggle flight status.')))
                            }
                            className={`px-2 py-0.5 rounded font-bold cursor-pointer ${f.active ? 'bg-emerald-100 text-emerald-800' : 'bg-slate-100 text-slate-500'}`}
                          >
                            {f.active ? 'Active' : 'Paused'}
                          </button>
                        </td>
                        <td className="p-2.5 text-right space-x-2 whitespace-nowrap">
                          <button
                            type="button"
                            onClick={() => {
                              setFlightForm({
                                id: f.id,
                                flightScope: f.flightScope,
                                airline: f.airline,
                                airlineCode: f.airlineCode,
                                flightNumber: f.flightNumber,
                                aircraft: f.aircraft || '',
                                origin: f.origin,
                                originCity: f.originCity || '',
                                originAirport: f.originAirport || '',
                                destination: f.destination,
                                destinationCity: f.destinationCity || '',
                                destinationAirport: f.destinationAirport || '',
                                departureTime: f.departureTime,
                                arrivalTime: f.arrivalTime,
                                durationMinutes: f.durationMinutes,
                                stops: f.stops,
                                cabinClass: f.cabinClass,
                                basePrice: f.basePrice,
                                baggageAllowance: f.baggageAllowance || '',
                                availableSeats: f.availableSeats,
                                refundable: f.refundable,
                                active: f.active,
                              });
                              setShowFlightForm(true);
                            }}
                            className="text-blue-700 font-bold hover:underline cursor-pointer"
                          >
                            Edit
                          </button>
                          {isAdmin && (
                            <button
                              type="button"
                              onClick={() =>
                                void deleteManualFlightDoc(f.id)
                                  .then(() => Promise.all([loadAll(), refreshCatalog()]))
                                  .catch((err) => setError(formatUserFacingError(err, 'Failed to delete manual flight.')))
                              }
                              className="text-rose-600 cursor-pointer"
                              aria-label="Delete manual flight"
                            >
                              <Trash2 className="h-3.5 w-3.5 inline" />
                            </button>
                          )}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>

            <div className="flex items-center justify-between text-xs text-slate-500 pt-2">
              <span>Showing page {pagedFlights.currentPage} of {pagedFlights.totalPages} ({pagedFlights.totalItems} total)</span>
              <div className="flex gap-1.5">
                <button type="button" disabled={pagedFlights.currentPage <= 1} onClick={() => setFltPage((p) => p - 1)} className="rounded border px-2.5 py-1 disabled:opacity-40 cursor-pointer">Prev</button>
                <button type="button" disabled={pagedFlights.currentPage >= pagedFlights.totalPages} onClick={() => setFltPage((p) => p + 1)} className="rounded border px-2.5 py-1 disabled:opacity-40 cursor-pointer">Next</button>
              </div>
            </div>
          </div>
        )}

        {/* TAB 3: TOURS & PACKAGES */}
        {tab === 'packages' && (
          <div className="mti-panel-enter rounded-xl bg-white border border-slate-200 p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap gap-2">
                <input
                  type="text"
                  value={pkgSearch}
                  onChange={(e) => { setPkgSearch(e.target.value); setPkgPage(1); }}
                  placeholder="Search tours & packages..."
                  className="mti-search-box rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs"
                />
                <AnimatedSelectField
                  ariaLabel="Filter packages by category"
                  size="sm"
                  showDescriptionInTrigger={false}
                  className="w-[170px]"
                  dropdownMinWidth={205}
                  value={pkgCategory}
                  onChange={(val) => { setPkgCategory(val); setPkgPage(1); }}
                  options={[
                    { value: 'all', label: 'All Categories' },
                    { value: 'honeymoon', label: 'Honeymoon' },
                    { value: 'tour_attraction', label: 'Tour Attraction' },
                    { value: 'tour_adventure', label: 'Tour Adventure' },
                    { value: 'tour_dayout', label: 'Tour Day Out' },
                    { value: 'corporate_retreat', label: 'Corporate Retreat' },
                    { value: 'flight_bundle', label: 'Flight Bundle' },
                    { value: 'hotel_stay', label: 'Hotel Stay' },
                  ]}
                />
                <AnimatedSelectField
                  ariaLabel="Filter packages by visibility"
                  size="sm"
                  showDescriptionInTrigger={false}
                  className="w-[155px]"
                  dropdownMinWidth={180}
                  value={pkgStatusFilter}
                  onChange={(val) => { setPkgStatusFilter(val); setPkgPage(1); }}
                  options={[
                    { value: 'all', label: 'All Visibility' },
                    { value: 'active', label: 'Active Only' },
                    { value: 'hidden', label: 'Hidden Only' },
                  ]}
                />
              </div>
              <button
                type="button"
                onClick={() => {
                  setPkgForm({
                    id: '',
                    code: '',
                    title: '',
                    category: 'tour_dayout',
                    origin: 'DAC',
                    destination: '',
                    durationDays: 3,
                    basePrice: 120,
                    availableSlots: 20,
                    featured: true,
                    active: true,
                    imageUrl: PRESET_GALLERY_IMAGES[1].url,
                    description: '',
                    inclusions: '',
                    exclusions: '',
                    timingInfo: '',
                  });
                  setShowPkgForm(true);
                }}
                className="inline-flex items-center gap-1 rounded-lg bg-[#FCCD03] px-3.5 py-2 text-xs font-extrabold text-[#00026E] cursor-pointer"
              >
                <Plus className="h-3.5 w-3.5" /> Add Tour / Package
              </button>
            </div>

            {showPkgForm && (
              <form onSubmit={handleSavePackage} className="mti-panel-enter rounded-xl bg-[#F5F7FA] p-4 grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs border border-slate-200">
                <input required placeholder="Code (e.g. CXB-3D)" value={pkgForm.code} onChange={(e) => setPkgForm({ ...pkgForm, code: e.target.value })} className="rounded border border-slate-200 px-3 py-2 bg-white uppercase" />
                <input required placeholder="Title" value={pkgForm.title} onChange={(e) => setPkgForm({ ...pkgForm, title: e.target.value })} className="rounded border border-slate-200 px-3 py-2 bg-white sm:col-span-2" />
                <AnimatedSelectField
                  ariaLabel="Package category"
                  showDescriptionInTrigger={false}
                  dropdownMinWidth={210}
                  value={pkgForm.category}
                  onChange={(val) => setPkgForm({ ...pkgForm, category: val as PackageCategory })}
                  options={[
                    { value: 'honeymoon', label: 'Honeymoon' },
                    { value: 'tour_attraction', label: 'Tour Attraction' },
                    { value: 'tour_adventure', label: 'Tour Adventure' },
                    { value: 'tour_dayout', label: 'Tour Day Out' },
                    { value: 'corporate_retreat', label: 'Corporate Retreat' },
                    { value: 'flight_bundle', label: 'Flight Bundle' },
                    { value: 'hotel_stay', label: 'Hotel Stay' },
                  ]}
                />
                <input placeholder="Origin (e.g. DAC)" value={pkgForm.origin} onChange={(e) => setPkgForm({ ...pkgForm, origin: e.target.value })} className="rounded border border-slate-200 px-3 py-2 bg-white" />
                <input required placeholder="Destination" value={pkgForm.destination} onChange={(e) => setPkgForm({ ...pkgForm, destination: e.target.value })} className="rounded border border-slate-200 px-3 py-2 bg-white" />
                <input required type="number" min={1} placeholder="Duration Days" value={pkgForm.durationDays} onChange={(e) => setPkgForm({ ...pkgForm, durationDays: Number(e.target.value) })} className="rounded border border-slate-200 px-3 py-2 bg-white" />
                <input required type="number" min={0} placeholder="USD Base Price" value={pkgForm.basePrice} onChange={(e) => setPkgForm({ ...pkgForm, basePrice: Number(e.target.value) })} className="rounded border border-slate-200 px-3 py-2 bg-white" />
                <input required type="number" min={0} placeholder="Available Slots" value={pkgForm.availableSlots} onChange={(e) => setPkgForm({ ...pkgForm, availableSlots: Number(e.target.value) })} className="rounded border border-slate-200 px-3 py-2 bg-white" />
                <input placeholder="Timing Info (e.g. 9:00 AM - 6:00 PM)" value={pkgForm.timingInfo} onChange={(e) => setPkgForm({ ...pkgForm, timingInfo: e.target.value })} className="rounded border border-slate-200 px-3 py-2 bg-white" />
                <AnimatedSelectField
                  ariaLabel="Preset gallery image"
                  showDescriptionInTrigger={false}
                  dropdownMinWidth={240}
                  placeholder="Choose Preset Gallery Image..."
                  value={PRESET_GALLERY_IMAGES.some((g) => g.url === pkgForm.imageUrl) ? pkgForm.imageUrl : ''}
                  onChange={(val) => {
                    if (val) setPkgForm({ ...pkgForm, imageUrl: val });
                  }}
                  options={[
                    { value: '', label: 'Choose Preset Gallery Image...' },
                    ...PRESET_GALLERY_IMAGES.map((g) => ({ value: g.url, label: g.label })),
                  ]}
                />
                <input placeholder="Custom Image URL" value={pkgForm.imageUrl} onChange={(e) => setPkgForm({ ...pkgForm, imageUrl: e.target.value })} className="rounded border border-slate-200 px-3 py-2 bg-white" />
                <textarea rows={2} placeholder="Description" value={pkgForm.description} onChange={(e) => setPkgForm({ ...pkgForm, description: e.target.value })} className="rounded border border-slate-200 px-3 py-2 bg-white sm:col-span-3" />
                <input placeholder="Inclusions (comma-separated)" value={pkgForm.inclusions} onChange={(e) => setPkgForm({ ...pkgForm, inclusions: e.target.value })} className="rounded border border-slate-200 px-3 py-2 bg-white sm:col-span-3" />
                <input placeholder="Exclusions (comma-separated)" value={pkgForm.exclusions} onChange={(e) => setPkgForm({ ...pkgForm, exclusions: e.target.value })} className="rounded border border-slate-200 px-3 py-2 bg-white sm:col-span-3" />
                <div className="sm:col-span-3 flex flex-wrap items-center justify-between gap-3">
                  <div className="flex flex-wrap gap-4">
                    <label className="inline-flex items-center gap-2 font-bold">
                      <input type="checkbox" checked={pkgForm.active} onChange={(e) => setPkgForm({ ...pkgForm, active: e.target.checked })} /> Active on Storefront
                    </label>
                    <label className="inline-flex items-center gap-2 font-bold">
                      <input type="checkbox" checked={pkgForm.featured} onChange={(e) => setPkgForm({ ...pkgForm, featured: e.target.checked })} /> Featured Package
                    </label>
                  </div>
                  <div className="flex gap-2">
                    <button type="button" onClick={() => setShowPkgForm(false)} className="rounded border border-slate-300 bg-white px-3 py-1.5 cursor-pointer">Cancel</button>
                    <button type="submit" disabled={saving} className="inline-flex items-center gap-1.5 rounded bg-[#00026E] px-4 py-1.5 font-bold text-white cursor-pointer disabled:opacity-60">
                      {saving && <InlineSpinner size="xs" tone="gold" />}
                      <span>{saving ? 'Saving...' : 'Save Tour'}</span>
                    </button>
                  </div>
                </div>
              </form>
            )}

            <div className="overflow-x-auto">
              <table className="w-full text-xs text-left">
                <thead className="bg-[#F5F7FA] text-slate-500">
                  <tr>
                    <th className="p-2.5">Code</th>
                    <th className="p-2.5">Tour / Package</th>
                    <th className="p-2.5">Destination</th>
                    <th className="p-2.5">Price</th>
                    <th className="p-2.5">Featured</th>
                    <th className="p-2.5">Active</th>
                    <th className="p-2.5 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {pagedPackages.items.map((p) => (
                    <tr key={p.id}>
                      <td className="p-2.5 font-mono font-bold text-[#00026E]">{p.code}</td>
                      <td className="p-2.5">
                        <p className="font-bold">{p.title}</p>
                        <p className="text-[11px] text-slate-500">{p.category} · {p.availableSlots} slots</p>
                      </td>
                      <td className="p-2.5">{p.destination} ({p.durationDays}d)</td>
                      <td className="p-2.5 font-extrabold tabular-nums">{formatPrice(p.basePrice, p.currency)}</td>
                      <td className="p-2.5">
                        <button
                          type="button"
                          onClick={() =>
                            void updatePackageDoc(p.id, { featured: !p.featured })
                              .then(() => Promise.all([loadAll(), refreshCatalog()]))
                              .catch((err) => setError(formatUserFacingError(err, 'Failed to toggle featured state.')))
                          }
                          className={`px-2 py-0.5 rounded font-bold cursor-pointer ${p.featured ? 'bg-amber-100 text-amber-800' : 'bg-slate-100 text-slate-500'}`}
                        >
                          {p.featured ? 'Featured' : 'Standard'}
                        </button>
                      </td>
                      <td className="p-2.5">
                        <button
                          type="button"
                          onClick={() =>
                            void updatePackageDoc(p.id, { active: !p.active })
                              .then(() => Promise.all([loadAll(), refreshCatalog()]))
                              .catch((err) => setError(formatUserFacingError(err, 'Failed to toggle package visibility.')))
                          }
                          className={`px-2 py-0.5 rounded font-bold cursor-pointer ${p.active ? 'bg-emerald-100 text-emerald-800' : 'bg-slate-100 text-slate-500'}`}
                        >
                          {p.active ? 'Active' : 'Hidden'}
                        </button>
                      </td>
                      <td className="p-2.5 text-right space-x-2 whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => {
                            setPkgForm({
                              id: p.id,
                              code: p.code,
                              title: p.title,
                              category: p.category,
                              origin: p.origin || 'DAC',
                              destination: p.destination,
                              durationDays: p.durationDays,
                              basePrice: p.basePrice,
                              availableSlots: p.availableSlots,
                              featured: p.featured,
                              active: p.active,
                              imageUrl: p.imageUrl || PRESET_GALLERY_IMAGES[1].url,
                              description: p.description || '',
                              inclusions: p.inclusions || '',
                              exclusions: p.exclusions || '',
                              timingInfo: p.timingInfo || '',
                            });
                            setShowPkgForm(true);
                          }}
                          className="text-blue-700 font-bold hover:underline cursor-pointer"
                        >
                          Edit
                        </button>
                        {isAdmin && (
                          <button
                            type="button"
                            onClick={() =>
                              void deletePackageDoc(p.id)
                                .then(() => Promise.all([loadAll(), refreshCatalog()]))
                                .catch((err) => setError(formatUserFacingError(err, 'Failed to delete package.')))
                            }
                            className="text-rose-600 cursor-pointer"
                          >
                            <Trash2 className="h-3.5 w-3.5 inline" />
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="flex items-center justify-between text-xs text-slate-500 pt-2">
              <span>Showing page {pagedPackages.currentPage} of {pagedPackages.totalPages} ({pagedPackages.totalItems} total)</span>
              <div className="flex gap-1.5">
                <button type="button" disabled={pagedPackages.currentPage <= 1} onClick={() => setPkgPage((p) => p - 1)} className="rounded border px-2.5 py-1 disabled:opacity-40 cursor-pointer">Prev</button>
                <button type="button" disabled={pagedPackages.currentPage >= pagedPackages.totalPages} onClick={() => setPkgPage((p) => p + 1)} className="rounded border px-2.5 py-1 disabled:opacity-40 cursor-pointer">Next</button>
              </div>
            </div>
          </div>
        )}

        {/* TAB 4: DEALS & COUPONS */}
        {tab === 'promotions' && (
          <div className="mti-panel-enter rounded-xl bg-white border border-slate-200 p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap gap-2">
                <input
                  type="text"
                  value={promoSearch}
                  onChange={(e) => { setPromoSearch(e.target.value); setPromoPage(1); }}
                  placeholder="Search promo code or title..."
                  className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs"
                />
                <AnimatedSelectField
                  ariaLabel="Filter promotions by section"
                  size="sm"
                  showDescriptionInTrigger={false}
                  className="w-[155px]"
                  dropdownMinWidth={185}
                  value={promoSection}
                  onChange={(val) => { setPromoSection(val); setPromoPage(1); }}
                  options={[
                    { value: 'all', label: 'All Sections' },
                    { value: 'hot_deal', label: 'Hot Deal' },
                    { value: 'special_offer', label: 'Special Offer' },
                  ]}
                />
                <AnimatedSelectField
                  ariaLabel="Filter promotions by category"
                  size="sm"
                  showDescriptionInTrigger={false}
                  className="w-[160px]"
                  dropdownMinWidth={185}
                  value={promoCategory}
                  onChange={(val) => { setPromoCategory(val); setPromoPage(1); }}
                  options={[
                    { value: 'all', label: 'All Categories' },
                    { value: 'flight', label: 'Flight' },
                    { value: 'hotel', label: 'Hotel' },
                    { value: 'tour', label: 'Tour' },
                    { value: 'visa', label: 'Visa' },
                    { value: 'other', label: 'Other' },
                  ]}
                />
                <AnimatedSelectField
                  ariaLabel="Filter promotions by visibility"
                  size="sm"
                  showDescriptionInTrigger={false}
                  className="w-[175px]"
                  dropdownMinWidth={205}
                  value={promoVisibility}
                  onChange={(val) => { setPromoVisibility(val as 'all' | 'public' | 'secret'); setPromoPage(1); }}
                  options={[
                    { value: 'all', label: 'All Visibility' },
                    { value: 'public', label: 'Public Storefront' },
                    { value: 'secret', label: 'Secret VIP Only' },
                  ]}
                />
              </div>
              <button
                type="button"
                onClick={() => {
                  setPromoForm({
                    id: '',
                    code: '',
                    title: '',
                    subtitle: '',
                    badgeText: '7% Discount',
                    category: 'flight',
                    section: 'hot_deal',
                    discountType: 'percent',
                    discountValue: 7,
                    minSpend: 20,
                    maxDiscount: 50,
                    validUntil: '31 Dec 2026',
                    imageUrl: PRESET_GALLERY_IMAGES[0].url,
                    terms: '',
                    secret: false,
                    active: true,
                  });
                  setShowPromoForm(true);
                }}
                className="inline-flex items-center gap-1 rounded-lg bg-[#FCCD03] px-3.5 py-2 text-xs font-extrabold text-[#00026E] cursor-pointer"
              >
                <Plus className="h-3.5 w-3.5" /> Add Deal / Coupon
              </button>
            </div>

            {showPromoForm && (
              <form onSubmit={handleSavePromo} className="mti-panel-enter rounded-xl bg-[#F5F7FA] p-4 grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs border border-slate-200">
                <input required placeholder="Promo Code (MTIINTL)" value={promoForm.code} onChange={(e) => setPromoForm({ ...promoForm, code: e.target.value })} className="rounded border border-slate-200 px-3 py-2 bg-white font-mono uppercase" />
                <input required placeholder="Title" value={promoForm.title} onChange={(e) => setPromoForm({ ...promoForm, title: e.target.value })} className="rounded border border-slate-200 px-3 py-2 bg-white sm:col-span-2" />
                <AnimatedSelectField
                  ariaLabel="Promotion section"
                  showDescriptionInTrigger={false}
                  dropdownMinWidth={190}
                  value={promoForm.section}
                  onChange={(val) => setPromoForm({ ...promoForm, section: val as Promotion['section'] })}
                  options={[
                    { value: 'hot_deal', label: 'Hot Deal' },
                    { value: 'special_offer', label: 'Special Offer' },
                  ]}
                />
                <AnimatedSelectField
                  ariaLabel="Promotion category"
                  showDescriptionInTrigger={false}
                  dropdownMinWidth={180}
                  value={promoForm.category}
                  onChange={(val) => setPromoForm({ ...promoForm, category: val as Promotion['category'] })}
                  options={[
                    { value: 'flight', label: 'Flight' },
                    { value: 'hotel', label: 'Hotel' },
                    { value: 'tour', label: 'Tour' },
                    { value: 'visa', label: 'Visa' },
                    { value: 'other', label: 'Other' },
                  ]}
                />
                <AnimatedSelectField
                  ariaLabel="Promotion discount type"
                  showDescriptionInTrigger={false}
                  dropdownMinWidth={180}
                  value={promoForm.discountType}
                  onChange={(val) => setPromoForm({ ...promoForm, discountType: val as Promotion['discountType'] })}
                  options={[
                    { value: 'percent', label: 'Percent (%)' },
                    { value: 'flat', label: 'Flat (USD)' },
                  ]}
                />
                <input required type="number" step="0.1" placeholder="Discount Value" value={promoForm.discountValue} onChange={(e) => setPromoForm({ ...promoForm, discountValue: Number(e.target.value) })} className="rounded border border-slate-200 px-3 py-2 bg-white" />
                <input type="number" placeholder="Min Spend USD" value={promoForm.minSpend} onChange={(e) => setPromoForm({ ...promoForm, minSpend: Number(e.target.value) })} className="rounded border border-slate-200 px-3 py-2 bg-white" />
                <input type="number" placeholder="Max Discount USD" value={promoForm.maxDiscount} onChange={(e) => setPromoForm({ ...promoForm, maxDiscount: Number(e.target.value) })} className="rounded border border-slate-200 px-3 py-2 bg-white" />
                <input placeholder="Badge Label" value={promoForm.badgeText} onChange={(e) => setPromoForm({ ...promoForm, badgeText: e.target.value })} className="rounded border border-slate-200 px-3 py-2 bg-white" />
                <input placeholder="Valid Until (e.g. 31 Dec 2026)" value={promoForm.validUntil} onChange={(e) => setPromoForm({ ...promoForm, validUntil: e.target.value })} className="rounded border border-slate-200 px-3 py-2 bg-white" />
                <div className="flex flex-col gap-1.5 justify-center px-2">
                  <label className="inline-flex items-center gap-2 font-bold">
                    <input type="checkbox" checked={promoForm.active} onChange={(e) => setPromoForm({ ...promoForm, active: e.target.checked })} /> Active Coupon
                  </label>
                  <label className="inline-flex items-center gap-2 font-bold text-[#00026E]">
                    <input type="checkbox" checked={promoForm.secret} onChange={(e) => setPromoForm({ ...promoForm, secret: e.target.checked })} /> Secret VIP (Coupon input only)
                  </label>
                </div>
                <input placeholder="Subtitle" value={promoForm.subtitle} onChange={(e) => setPromoForm({ ...promoForm, subtitle: e.target.value })} className="rounded border border-slate-200 px-3 py-2 bg-white sm:col-span-3" />

                {/* Offer Card Visual Photo URL + Preset Picker */}
                <div className="sm:col-span-3 rounded-xl bg-white border border-slate-200 p-3 space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 font-extrabold text-[#00026E]">
                      <ImageIcon className="h-3.5 w-3.5" /> Deal / Special Offer Card Photo
                    </span>
                    {promoForm.imageUrl && (
                      <span className="text-[10px] font-semibold text-emerald-700">Visual card active on storefront</span>
                    )}
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-center">
                    <div className="sm:col-span-4 aspect-[16/9] rounded-lg overflow-hidden bg-slate-100 border border-slate-200">
                      {promoForm.imageUrl ? (
                        <img
                          src={promoForm.imageUrl}
                          alt={promoForm.title || 'Offer preview'}
                          className="h-full w-full object-cover"
                          referrerPolicy="no-referrer"
                        />
                      ) : (
                        <div className="h-full w-full flex items-center justify-center text-slate-400">No Image</div>
                      )}
                    </div>
                    <div className="sm:col-span-8 space-y-2">
                      <input
                        placeholder="Image URL (e.g. /src/assets/images/... or https://...)"
                        value={promoForm.imageUrl}
                        onChange={(e) => setPromoForm({ ...promoForm, imageUrl: e.target.value })}
                        className="w-full rounded border border-slate-200 px-3 py-2 bg-white"
                      />
                      <div className="grid grid-cols-4 sm:grid-cols-6 gap-1.5">
                        {PRESET_GALLERY_IMAGES.map((img) => {
                          const selected = promoForm.imageUrl === img.url;
                          return (
                            <button
                              key={img.url}
                              type="button"
                              title={img.label}
                              onClick={() => setPromoForm({ ...promoForm, imageUrl: img.url })}
                              className={`group relative aspect-[16/10] rounded-md overflow-hidden border-2 cursor-pointer transition-all ${
                                selected ? 'border-[#00026E] ring-2 ring-[#FCCD03]' : 'border-slate-200 hover:border-[#00026E]/50'
                              }`}
                            >
                              <img
                                src={img.url}
                                alt={img.label}
                                className="h-full w-full object-cover"
                                referrerPolicy="no-referrer"
                              />
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  </div>
                </div>

                <textarea rows={2} placeholder="Terms & Conditions" value={promoForm.terms} onChange={(e) => setPromoForm({ ...promoForm, terms: e.target.value })} className="rounded border border-slate-200 px-3 py-2 bg-white sm:col-span-3" />
                <div className="sm:col-span-3 flex justify-end gap-2">
                  <button type="button" onClick={() => setShowPromoForm(false)} className="rounded border border-slate-300 bg-white px-3 py-1.5 cursor-pointer">Cancel</button>
                  <button type="submit" disabled={saving} className="inline-flex items-center gap-1.5 rounded bg-[#00026E] px-4 py-1.5 font-bold text-white cursor-pointer disabled:opacity-60">
                    {saving && <InlineSpinner size="xs" tone="gold" />}
                    <span>{saving ? 'Saving...' : 'Save Promo'}</span>
                  </button>
                </div>
              </form>
            )}

            <div className="overflow-x-auto">
              <table className="w-full text-xs text-left">
                <thead className="bg-[#F5F7FA] text-slate-500">
                  <tr>
                    <th className="p-2.5">Code</th>
                    <th className="p-2.5">Offer Photo &amp; Title</th>
                    <th className="p-2.5">Section / Category</th>
                    <th className="p-2.5">Visibility</th>
                    <th className="p-2.5">Discount</th>
                    <th className="p-2.5">Valid Until</th>
                    <th className="p-2.5">Active</th>
                    <th className="p-2.5 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {pagedPromotions.items.map((p) => (
                    <tr key={p.id}>
                      <td className="p-2.5 font-mono font-bold text-[#00026E]">{p.code}</td>
                      <td className="p-2.5">
                        <div className="flex items-center gap-2.5">
                          {p.imageUrl ? (
                            <img
                              src={p.imageUrl}
                              alt={p.title}
                              className="h-10 w-16 rounded-md object-cover border border-slate-200 shrink-0"
                              referrerPolicy="no-referrer"
                            />
                          ) : (
                            <div className="h-10 w-16 rounded-md bg-slate-100 border border-slate-200 flex items-center justify-center text-[10px] text-slate-400 shrink-0">
                              No Photo
                            </div>
                          )}
                          <div className="min-w-0">
                            <p className="font-bold">{p.title}</p>
                            <p className="text-[11px] text-slate-500 truncate max-w-xs">{p.subtitle}</p>
                          </div>
                        </div>
                      </td>
                      <td className="p-2.5 uppercase">{p.section.replace('_', ' ')} · {p.category}</td>
                      <td className="p-2.5">
                        <span className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase ${
                          p.secret ? 'bg-amber-100 text-amber-800' : 'bg-slate-100 text-slate-600'
                        }`}>
                          {p.secret ? 'Secret VIP' : 'Public'}
                        </span>
                      </td>
                      <td className="p-2.5 font-bold">
                        {p.discountValue}{p.discountType === 'percent' ? '%' : ' USD'}
                        {p.maxDiscount ? ` (cap $${p.maxDiscount})` : ''}
                      </td>
                      <td className="p-2.5 text-slate-500">{p.validUntil || 'Ongoing'}</td>
                      <td className="p-2.5">
                        <button
                          type="button"
                          onClick={() =>
                            void updatePromotionDoc(p.id, { active: !p.active })
                              .then(() => Promise.all([loadAll(), refreshCatalog()]))
                              .catch((err) => setError(formatUserFacingError(err, 'Failed to toggle promotion status.')))
                          }
                          className={`px-2 py-0.5 rounded font-bold cursor-pointer ${p.active ? 'bg-emerald-100 text-emerald-800' : 'bg-slate-100 text-slate-500'}`}
                        >
                          {p.active ? 'Active' : 'Paused'}
                        </button>
                      </td>
                      <td className="p-2.5 text-right space-x-2 whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => {
                            setPromoForm({
                              id: p.id,
                              code: p.code,
                              title: p.title,
                              subtitle: p.subtitle || '',
                              badgeText: p.badgeText || '',
                              category: p.category,
                              section: p.section,
                              discountType: p.discountType,
                              discountValue: p.discountValue,
                              minSpend: p.minSpend ?? 0,
                              maxDiscount: p.maxDiscount ?? 0,
                              validUntil: p.validUntil || '',
                              imageUrl: p.imageUrl || PRESET_GALLERY_IMAGES[0].url,
                              terms: p.terms || '',
                              secret: Boolean(p.secret),
                              active: p.active,
                            });
                            setShowPromoForm(true);
                          }}
                          className="text-blue-700 font-bold hover:underline cursor-pointer"
                        >
                          Edit
                        </button>
                        {isAdmin && (
                          <button
                            type="button"
                            onClick={() =>
                              void deletePromotionDoc(p.id)
                                .then(() => Promise.all([loadAll(), refreshCatalog()]))
                                .catch((err) => setError(formatUserFacingError(err, 'Failed to delete promotion.')))
                            }
                            className="text-rose-600 cursor-pointer"
                          >
                            <Trash2 className="h-3.5 w-3.5 inline" />
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="flex items-center justify-between text-xs text-slate-500 pt-2">
              <span>Showing page {pagedPromotions.currentPage} of {pagedPromotions.totalPages} ({pagedPromotions.totalItems} total)</span>
              <div className="flex gap-1.5">
                <button type="button" disabled={pagedPromotions.currentPage <= 1} onClick={() => setPromoPage((p) => p - 1)} className="rounded border px-2.5 py-1 disabled:opacity-40 cursor-pointer">Prev</button>
                <button type="button" disabled={pagedPromotions.currentPage >= pagedPromotions.totalPages} onClick={() => setPromoPage((p) => p + 1)} className="rounded border px-2.5 py-1 disabled:opacity-40 cursor-pointer">Next</button>
              </div>
            </div>
          </div>
        )}

        {/* TAB 5: VISA DIRECTORY */}
        {tab === 'visa' && (
          <div className="rounded-xl bg-white border border-slate-200 p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap gap-2">
                <input
                  type="text"
                  value={visaSearch}
                  onChange={(e) => { setVisaSearch(e.target.value); setVisaPage(1); }}
                  placeholder="Search country or visa type..."
                  className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs"
                />
                <AnimatedSelectField
                  ariaLabel="Filter visa countries by status"
                  size="sm"
                  showDescriptionInTrigger={false}
                  className="w-[155px]"
                  dropdownMinWidth={185}
                  value={visaStatusFilter}
                  onChange={(val) => { setVisaStatusFilter(val); setVisaPage(1); }}
                  options={[
                    { value: 'all', label: 'All Countries' },
                    { value: 'active', label: 'Active Only' },
                    { value: 'paused', label: 'Paused Only' },
                  ]}
                />
              </div>
              <button
                type="button"
                onClick={() => {
                  setVisaForm({
                    id: '',
                    countryCode: '',
                    countryName: '',
                    visaType: 'Tourist Visa (E-Visa)',
                    processingTime: '10 to 12 working days',
                    processingFee: 45,
                    requirementsSummary: '',
                    importantNotes: '',
                    active: true,
                  });
                  setShowVisaForm(true);
                }}
                className="inline-flex items-center gap-1 rounded-lg bg-[#FCCD03] px-3.5 py-2 text-xs font-extrabold text-[#00026E] cursor-pointer"
              >
                <Plus className="h-3.5 w-3.5" /> Add Visa Country
              </button>
            </div>

            {showVisaForm && (
              <form onSubmit={handleSaveVisa} className="rounded-xl bg-[#F5F7FA] p-4 grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs border border-slate-200">
                <input required placeholder="Code (e.g. MY)" maxLength={4} value={visaForm.countryCode} onChange={(e) => setVisaForm({ ...visaForm, countryCode: e.target.value })} className="rounded border border-slate-200 px-3 py-2 bg-white uppercase" />
                <input required placeholder="Country Name" value={visaForm.countryName} onChange={(e) => setVisaForm({ ...visaForm, countryName: e.target.value })} className="rounded border border-slate-200 px-3 py-2 bg-white" />
                <input required placeholder="Visa Type" value={visaForm.visaType} onChange={(e) => setVisaForm({ ...visaForm, visaType: e.target.value })} className="rounded border border-slate-200 px-3 py-2 bg-white" />
                <input required placeholder="Processing Time" value={visaForm.processingTime} onChange={(e) => setVisaForm({ ...visaForm, processingTime: e.target.value })} className="rounded border border-slate-200 px-3 py-2 bg-white sm:col-span-2" />
                <input required type="number" min={0} placeholder="Fee USD" value={visaForm.processingFee} onChange={(e) => setVisaForm({ ...visaForm, processingFee: Number(e.target.value) })} className="rounded border border-slate-200 px-3 py-2 bg-white" />
                <textarea rows={3} placeholder="Requirements Summary (one section per line)" value={visaForm.requirementsSummary} onChange={(e) => setVisaForm({ ...visaForm, requirementsSummary: e.target.value })} className="rounded border border-slate-200 px-3 py-2 bg-white sm:col-span-3" />
                <textarea rows={2} placeholder="Important Embassy & Processing Notes" value={visaForm.importantNotes} onChange={(e) => setVisaForm({ ...visaForm, importantNotes: e.target.value })} className="rounded border border-slate-200 px-3 py-2 bg-white sm:col-span-3" />
                <div className="sm:col-span-3 flex flex-wrap items-center justify-between gap-2">
                  <label className="inline-flex items-center gap-2 font-bold">
                    <input type="checkbox" checked={visaForm.active} onChange={(e) => setVisaForm({ ...visaForm, active: e.target.checked })} /> Active in Storefront Directory
                  </label>
                  <div className="flex gap-2">
                    <button type="button" onClick={() => setShowVisaForm(false)} className="rounded border border-slate-300 bg-white px-3 py-1.5 cursor-pointer">Cancel</button>
                    <button type="submit" disabled={saving} className="inline-flex items-center gap-1.5 rounded bg-[#00026E] px-4 py-1.5 font-bold text-white cursor-pointer disabled:opacity-60">
                      {saving && <InlineSpinner size="xs" tone="gold" />}
                      <span>{saving ? 'Saving...' : 'Save Country'}</span>
                    </button>
                  </div>
                </div>
              </form>
            )}

            <div className="overflow-x-auto">
              <table className="w-full text-xs text-left">
                <thead className="bg-[#F5F7FA] text-slate-500">
                  <tr>
                    <th className="p-2.5">Code</th>
                    <th className="p-2.5">Country</th>
                    <th className="p-2.5">Visa Type</th>
                    <th className="p-2.5">Processing</th>
                    <th className="p-2.5">Fee</th>
                    <th className="p-2.5">Active</th>
                    <th className="p-2.5 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {pagedVisa.items.map((v) => (
                    <tr key={v.id}>
                      <td className="p-2.5 font-mono font-bold text-[#00026E]">{v.countryCode}</td>
                      <td className="p-2.5 font-bold">{v.countryName}</td>
                      <td className="p-2.5">{v.visaType}</td>
                      <td className="p-2.5">{v.processingTime}</td>
                      <td className="p-2.5 font-extrabold tabular-nums">{formatPrice(v.processingFee, v.currency)}</td>
                      <td className="p-2.5">
                        <button
                          type="button"
                          onClick={() =>
                            void saveVisaCountryDoc({ ...v, active: !v.active })
                              .then(() => Promise.all([loadAll(), refreshCatalog()]))
                              .catch((err) => setError(formatUserFacingError(err, 'Failed to toggle visa country.')))
                          }
                          className={`px-2 py-0.5 rounded font-bold cursor-pointer ${v.active ? 'bg-emerald-100 text-emerald-800' : 'bg-slate-100 text-slate-500'}`}
                        >
                          {v.active ? 'Active' : 'Paused'}
                        </button>
                      </td>
                      <td className="p-2.5 text-right space-x-2 whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => {
                            setVisaForm({
                              id: v.id,
                              countryCode: v.countryCode,
                              countryName: v.countryName,
                              visaType: v.visaType,
                              processingTime: v.processingTime,
                              processingFee: v.processingFee,
                              requirementsSummary: v.requirementsSummary || '',
                              importantNotes: v.importantNotes || '',
                              active: v.active,
                            });
                            setShowVisaForm(true);
                          }}
                          className="text-blue-700 font-bold hover:underline cursor-pointer"
                        >
                          Edit
                        </button>
                        {isAdmin && (
                          <button
                            type="button"
                            onClick={() =>
                              void deleteVisaCountryDoc(v.id)
                                .then(() => Promise.all([loadAll(), refreshCatalog()]))
                                .catch((err) => setError(formatUserFacingError(err, 'Failed to delete visa country.')))
                            }
                            className="text-rose-600 cursor-pointer"
                          >
                            <Trash2 className="h-3.5 w-3.5 inline" />
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="flex items-center justify-between text-xs text-slate-500 pt-2">
              <span>Showing page {pagedVisa.currentPage} of {pagedVisa.totalPages} ({pagedVisa.totalItems} total)</span>
              <div className="flex gap-1.5">
                <button type="button" disabled={pagedVisa.currentPage <= 1} onClick={() => setVisaPage((p) => p - 1)} className="rounded border px-2.5 py-1 disabled:opacity-40 cursor-pointer">Prev</button>
                <button type="button" disabled={pagedVisa.currentPage >= pagedVisa.totalPages} onClick={() => setVisaPage((p) => p + 1)} className="rounded border px-2.5 py-1 disabled:opacity-40 cursor-pointer">Next</button>
              </div>
            </div>
          </div>
        )}

        {/* TAB 6: INQUIRIES & SUPPORT LEADS */}
        {tab === 'inquiries' && (
          <div className="rounded-xl bg-white border border-slate-200 p-5 space-y-4">
            <div className="flex flex-wrap gap-2">
              <input
                type="text"
                value={inqSearch}
                onChange={(e) => { setInqSearch(e.target.value); setInqPage(1); }}
                placeholder="Search customer, phone, country, or message..."
                className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs"
              />
              <AnimatedSelectField
                ariaLabel="Filter inquiries by status"
                size="sm"
                showDescriptionInTrigger={false}
                className="w-[150px]"
                dropdownMinWidth={180}
                value={inqStatus}
                onChange={(val) => { setInqStatus(val); setInqPage(1); }}
                options={[
                  { value: 'all', label: 'All Leads' },
                  { value: 'new', label: 'New' },
                  { value: 'contacted', label: 'Contacted' },
                  { value: 'in_progress', label: 'In Progress' },
                  { value: 'resolved', label: 'Resolved' },
                ]}
              />
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-xs text-left">
                <thead className="bg-[#F5F7FA] text-slate-500">
                  <tr>
                    <th className="p-2.5">Type</th>
                    <th className="p-2.5">Applicant / Customer</th>
                    <th className="p-2.5">Target &amp; Date</th>
                    <th className="p-2.5">Message</th>
                    <th className="p-2.5">Status</th>
                    <th className="p-2.5 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {pagedInquiries.items.map((inq) => (
                    <tr key={inq.id}>
                      <td className="p-2.5 uppercase font-bold text-[#00026E]">{inq.inquiryType.replace(/_/g, ' ')}</td>
                      <td className="p-2.5">
                        <p className="font-bold">{inq.name}</p>
                        <p className="text-[11px] text-slate-500">{inq.email} {inq.phone ? `· ${inq.phone}` : ''}</p>
                      </td>
                      <td className="p-2.5">
                        <p className="font-semibold">{inq.countryOrDestination || 'General'}</p>
                        {inq.preferredDate && <p className="text-[11px] text-slate-500">{inq.preferredDate}</p>}
                      </td>
                      <td className="p-2.5 max-w-xs">
                        <p className="truncate">{inq.message}</p>
                        {inq.adminNotes && <p className="text-[10px] text-emerald-700 truncate">Staff Note: {inq.adminNotes}</p>}
                      </td>
                      <td className="p-2.5">
                        <AnimatedSelectField
                          ariaLabel={`Lead status for ${inq.name}`}
                          size="sm"
                          showDescriptionInTrigger={false}
                          className="w-[140px]"
                          dropdownMinWidth={175}
                          value={inq.status}
                          onChange={(val) =>
                            void updateInquiryAdmin(inq.id, { status: val as Inquiry['status'] })
                              .then(loadAll)
                              .catch((err) => setError(formatUserFacingError(err, 'Failed to update lead status.')))
                          }
                          options={[
                            { value: 'new', label: 'New' },
                            { value: 'contacted', label: 'Contacted' },
                            { value: 'in_progress', label: 'In Progress' },
                            { value: 'resolved', label: 'Resolved' },
                          ]}
                        />
                      </td>
                      <td className="p-2.5 text-right space-x-2 whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => {
                            setInspectingInquiry(inq);
                            setInquiryStatusDraft(inq.status);
                            setInquiryNotesDraft(inq.adminNotes || '');
                          }}
                          className="text-blue-700 font-bold hover:underline cursor-pointer inline-flex items-center gap-0.5"
                        >
                          <Eye className="h-3.5 w-3.5" /> Inspect
                        </button>
                        {isAdmin && (
                          <button
                            type="button"
                            onClick={() =>
                              void deleteInquiryAdmin(inq.id)
                                .then(loadAll)
                                .catch((err) => setError(formatUserFacingError(err, 'Failed to delete lead.')))
                            }
                            className="text-rose-600 cursor-pointer"
                          >
                            <Trash2 className="h-3.5 w-3.5 inline" />
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="flex items-center justify-between text-xs text-slate-500 pt-2">
              <span>Showing page {pagedInquiries.currentPage} of {pagedInquiries.totalPages} ({pagedInquiries.totalItems} total)</span>
              <div className="flex gap-1.5">
                <button type="button" disabled={pagedInquiries.currentPage <= 1} onClick={() => setInqPage((p) => p - 1)} className="rounded border px-2.5 py-1 disabled:opacity-40 cursor-pointer">Prev</button>
                <button type="button" disabled={pagedInquiries.currentPage >= pagedInquiries.totalPages} onClick={() => setInqPage((p) => p + 1)} className="rounded border px-2.5 py-1 disabled:opacity-40 cursor-pointer">Next</button>
              </div>
            </div>
          </div>
        )}

        {/* TAB 7: REVIEWS MODERATION */}
        {tab === 'reviews' && (
          <div className="rounded-xl bg-white border border-slate-200 p-5 space-y-4">
            <div className="flex flex-wrap gap-2 justify-between items-center">
              <div className="flex flex-wrap gap-2">
                <input
                  type="text"
                  value={revSearch}
                  onChange={(e) => { setRevSearch(e.target.value); setRevPage(1); }}
                  placeholder="Search reviewer, property, comment..."
                  className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs"
                />
                <AnimatedSelectField
                  ariaLabel="Filter reviews by visibility"
                  size="sm"
                  showDescriptionInTrigger={false}
                  className="w-[155px]"
                  dropdownMinWidth={185}
                  value={revStatus}
                  onChange={(val) => { setRevStatus(val); setRevPage(1); }}
                  options={[
                    { value: 'all', label: 'All Reviews' },
                    { value: 'published', label: 'Published' },
                    { value: 'hidden', label: 'Hidden' },
                  ]}
                />
              </div>
              <span className="text-xs font-bold text-slate-500">Customer Review Moderation Queue</span>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-xs text-left">
                <thead className="bg-[#F5F7FA] text-slate-500">
                  <tr>
                    <th className="p-2.5">Traveler</th>
                    <th className="p-2.5">Service Target</th>
                    <th className="p-2.5">Rating</th>
                    <th className="p-2.5">Comment</th>
                    <th className="p-2.5">Visibility</th>
                    <th className="p-2.5 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {pagedReviews.items.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="p-6 text-center text-slate-500">No traveler reviews submitted yet.</td>
                    </tr>
                  ) : (
                    pagedReviews.items.map((r) => (
                      <tr key={r.id}>
                        <td className="p-2.5 font-bold text-[#00026E]">{r.authorName}</td>
                        <td className="p-2.5">
                          <span className="uppercase text-[10px] font-bold text-slate-400 mr-1">{r.targetType}</span>
                          <span className="font-semibold">{r.targetTitle}</span>
                        </td>
                        <td className="p-2.5 font-bold text-amber-600">{r.rating} / 5 ★</td>
                        <td className="p-2.5 max-w-md text-slate-600">{r.comment}</td>
                        <td className="p-2.5">
                          <button
                            type="button"
                            onClick={() =>
                              void updateReviewStatusAdmin(r.id, r.status === 'published' ? 'hidden' : 'published')
                                .then(loadAll)
                                .catch((err) => setError(formatUserFacingError(err, 'Failed to moderate review.')))
                            }
                            className={`px-2 py-0.5 rounded font-bold cursor-pointer ${
                              r.status === 'published' ? 'bg-emerald-100 text-emerald-800' : 'bg-slate-200 text-slate-600'
                            }`}
                          >
                            {r.status}
                          </button>
                        </td>
                        <td className="p-2.5 text-right">
                          {isAdmin && (
                            <button
                              type="button"
                              onClick={() =>
                                void deleteReviewDoc(r.id)
                                  .then(loadAll)
                                  .catch((err) => setError(formatUserFacingError(err, 'Failed to delete review.')))
                              }
                              className="text-rose-600 cursor-pointer"
                            >
                              <Trash2 className="h-3.5 w-3.5 inline" />
                            </button>
                          )}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>

            <div className="flex items-center justify-between text-xs text-slate-500 pt-2">
              <span>Showing page {pagedReviews.currentPage} of {pagedReviews.totalPages} ({pagedReviews.totalItems} total)</span>
              <div className="flex gap-1.5">
                <button type="button" disabled={pagedReviews.currentPage <= 1} onClick={() => setRevPage((p) => p - 1)} className="rounded border px-2.5 py-1 disabled:opacity-40 cursor-pointer">Prev</button>
                <button type="button" disabled={pagedReviews.currentPage >= pagedReviews.totalPages} onClick={() => setRevPage((p) => p + 1)} className="rounded border px-2.5 py-1 disabled:opacity-40 cursor-pointer">Next</button>
              </div>
            </div>
          </div>
        )}

        {/* TAB 8: USERS & RBAC + ADMIN-ONLY STAFF/MANAGER PROVISIONING */}
        {tab === 'users' && (
          <div className="space-y-5">
            <div className="rounded-xl bg-white border border-slate-200 p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="text-sm font-extrabold text-[#00026E]">
                    Admin-Only Staff &amp; Manager Account Provisioning
                  </h3>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Create pre-authorized Staff Desk or Operations Manager roles here. Self sign-ups always open as Customer; invited emails automatically unlock their Staff/Manager workspace when signing in with Google or verified email.
                  </p>
                </div>
                <span className="rounded-full bg-[#00026E]/8 px-3 py-1 text-[11px] font-bold text-[#00026E]">
                  {staffInvites.length} Provisioned Accounts
                </span>
              </div>

              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  setError('');
                  setNotice('');
                  setSaving(true);
                  try {
                    const key = await saveStaffInviteAdmin(inviteForm);
                    setInviteForm({
                      email: '',
                      displayName: '',
                      role: 'staff',
                      department: '',
                      active: true,
                    });
                    await loadAll();
                    setNotice(`Provisioned ${inviteForm.role} account invite for ${key}.`);
                  } catch (err) {
                    setError(formatUserFacingError(err, 'Failed to create staff/manager invite.'));
                  } finally {
                    setSaving(false);
                  }
                }}
                className="rounded-xl bg-[#F5F7FA] border border-slate-200 p-4 grid grid-cols-1 sm:grid-cols-6 gap-3 text-xs"
              >
                <div className="sm:col-span-2">
                  <label className="block font-semibold text-slate-600 mb-1">Work Email *</label>
                  <input
                    type="email"
                    required
                    value={inviteForm.email}
                    onChange={(e) => setInviteForm({ ...inviteForm, email: e.target.value })}
                    placeholder="desk@malihatravels.com"
                    className="w-full rounded border border-slate-200 px-3 py-2 bg-white"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-600 mb-1">Full Name *</label>
                  <input
                    type="text"
                    required
                    value={inviteForm.displayName}
                    onChange={(e) => setInviteForm({ ...inviteForm, displayName: e.target.value })}
                    placeholder="Ayesha Rahman"
                    className="w-full rounded border border-slate-200 px-3 py-2 bg-white"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-600 mb-1">Assigned Role</label>
                  <AnimatedSelectField
                    ariaLabel="Assigned staff or manager role"
                    showDescriptionInTrigger={false}
                    dropdownMinWidth={240}
                    value={inviteForm.role}
                    onChange={(val) => setInviteForm({ ...inviteForm, role: val as 'staff' | 'manager' })}
                    options={[
                      { value: 'staff', label: 'Staff', description: 'Ticketing & Support Desk' },
                      { value: 'manager', label: 'Manager', description: 'Operations & Catalog' },
                    ]}
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-600 mb-1">Branch / Dept</label>
                  <input
                    type="text"
                    maxLength={80}
                    value={inviteForm.department}
                    onChange={(e) => setInviteForm({ ...inviteForm, department: e.target.value })}
                    placeholder="Dhaka GDS Desk"
                    className="w-full rounded border border-slate-200 px-3 py-2 bg-white"
                  />
                </div>
                <div className="flex items-end gap-2">
                  <button
                    type="submit"
                    disabled={saving}
                    className="mti-cta-sheen w-full inline-flex items-center justify-center gap-1.5 rounded-lg bg-[#00026E] hover:bg-[#0B1D8F] px-3.5 py-2 font-extrabold text-white cursor-pointer disabled:opacity-60"
                  >
                    <Plus className="h-3.5 w-3.5" /> Provision
                  </button>
                </div>
              </form>

              {staffInvites.length > 0 && (
                <div className="overflow-x-auto">
                  <table className="w-full text-xs text-left">
                    <thead className="bg-[#F5F7FA] text-slate-500">
                      <tr>
                        <th className="p-2.5">Invited Email</th>
                        <th className="p-2.5">Name &amp; Department</th>
                        <th className="p-2.5">Role</th>
                        <th className="p-2.5">Status</th>
                        <th className="p-2.5 text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {staffInvites.map((inv) => (
                        <tr key={inv.id}>
                          <td className="p-2.5 font-mono font-bold text-[#00026E]">{inv.email}</td>
                          <td className="p-2.5">
                            <p className="font-bold text-slate-900">{inv.displayName}</p>
                            {inv.department && <p className="text-[11px] text-slate-500">{inv.department}</p>}
                          </td>
                          <td className="p-2.5">
                            <span className={`px-2 py-0.5 rounded font-bold uppercase text-[10px] ${
                              inv.role === 'manager' ? 'bg-indigo-100 text-indigo-800' : 'bg-blue-100 text-blue-800'
                            }`}>
                              {inv.role}
                            </span>
                          </td>
                          <td className="p-2.5">
                            <button
                              type="button"
                              onClick={() =>
                                void saveStaffInviteAdmin({
                                  email: inv.email,
                                  displayName: inv.displayName,
                                  role: inv.role,
                                  department: inv.department,
                                  active: !inv.active,
                                }).then(loadAll)
                              }
                              className={`px-2 py-0.5 rounded font-bold cursor-pointer ${
                                inv.active ? 'bg-emerald-100 text-emerald-800' : 'bg-slate-200 text-slate-600'
                              }`}
                            >
                              {inv.active ? 'Active' : 'Paused'}
                            </button>
                          </td>
                          <td className="p-2.5 text-right">
                            <button
                              type="button"
                              onClick={() =>
                                void deleteStaffInviteAdmin(inv.id)
                                  .then(() => {
                                    setNotice(`Revoked invite for ${inv.email}.`);
                                    return loadAll();
                                  })
                                  .catch((err) => setError(formatUserFacingError(err, 'Failed to revoke invite.')))
                              }
                              className="text-rose-600 font-bold hover:underline cursor-pointer"
                            >
                              Revoke
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>

            <div className="rounded-xl bg-white border border-slate-200 p-5 space-y-4">
              <div className="flex flex-wrap gap-2">
              <input
                type="text"
                value={usrSearch}
                onChange={(e) => { setUsrSearch(e.target.value); setUsrPage(1); }}
                placeholder="Search users by name, email, role..."
                className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs"
              />
              <AnimatedSelectField
                ariaLabel="Filter users by role"
                size="sm"
                showDescriptionInTrigger={false}
                className="w-[150px]"
                dropdownMinWidth={180}
                value={usrRoleFilter}
                onChange={(val) => { setUsrRoleFilter(val); setUsrPage(1); }}
                options={[
                  { value: 'all', label: 'All Roles' },
                  { value: 'customer', label: 'Customer' },
                  { value: 'staff', label: 'Staff' },
                  { value: 'manager', label: 'Manager' },
                  { value: 'admin', label: 'Admin' },
                ]}
              />
              <AnimatedSelectField
                ariaLabel="Filter users by status"
                size="sm"
                showDescriptionInTrigger={false}
                className="w-[155px]"
                dropdownMinWidth={180}
                value={usrStatusFilter}
                onChange={(val) => { setUsrStatusFilter(val); setUsrPage(1); }}
                options={[
                  { value: 'all', label: 'All Statuses' },
                  { value: 'active', label: 'Active' },
                  { value: 'suspended', label: 'Suspended' },
                ]}
              />
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-xs text-left">
                <thead className="bg-[#F5F7FA] text-slate-500">
                  <tr>
                    <th className="p-2.5">User</th>
                    <th className="p-2.5">Club Limitless Tier</th>
                    <th className="p-2.5">Loyalty Points</th>
                    <th className="p-2.5">Role</th>
                    <th className="p-2.5">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {pagedUsers.items.map((u) => (
                    <tr key={u.uid}>
                      <td className="p-2.5">
                        <p className="font-bold text-[#00026E]">{u.displayName}</p>
                        <p className="text-[11px] text-slate-500">{u.email}</p>
                      </td>
                      <td className="p-2.5">
                        {isAdmin ? (
                          <AnimatedSelectField
                            ariaLabel={`Loyalty tier for ${u.displayName}`}
                            size="sm"
                            showDescriptionInTrigger={false}
                            className="w-[125px]"
                            dropdownMinWidth={155}
                            value={u.loyaltyTier || 'Bronze'}
                            onChange={(val) =>
                              void updateUserRoleAndStatusAdmin(u, { loyaltyTier: val as LoyaltyTier })
                                .then(loadAll)
                                .catch((err) => setError(formatUserFacingError(err, 'Failed to update loyalty tier.')))
                            }
                            options={[
                              { value: 'Bronze', label: 'Bronze' },
                              { value: 'Silver', label: 'Silver' },
                              { value: 'Gold', label: 'Gold' },
                              { value: 'Platinum', label: 'Platinum' },
                            ]}
                          />
                        ) : (
                          <span className="font-bold text-slate-700">{u.loyaltyTier || 'Bronze'}</span>
                        )}
                      </td>
                      <td className="p-2.5">
                        <div className="inline-flex items-center gap-1.5">
                          <input
                            type="number"
                            min={0}
                            disabled={!isAdmin}
                            value={pointsDrafts[u.uid] ?? u.loyaltyPoints ?? 120}
                            onChange={(e) => setPointsDrafts({ ...pointsDrafts, [u.uid]: Number(e.target.value) })}
                            className="w-20 rounded border border-slate-200 px-2 py-1 text-xs font-bold tabular-nums"
                          />
                          {isAdmin && (
                            <button
                              type="button"
                              onClick={() =>
                                void updateUserRoleAndStatusAdmin(u, {
                                  loyaltyPoints: pointsDrafts[u.uid] ?? u.loyaltyPoints ?? 120,
                                })
                                  .then(() => {
                                    setNotice(`Updated loyalty points for ${u.displayName}.`);
                                    return loadAll();
                                  })
                                  .catch((err) => setError(formatUserFacingError(err, 'Failed to save loyalty points.')))
                              }
                              className="rounded bg-[#00026E] px-2 py-1 text-[11px] font-bold text-white cursor-pointer"
                            >
                              Save
                            </button>
                          )}
                        </div>
                      </td>
                      <td className="p-2.5">
                        {isAdmin ? (
                          <AnimatedSelectField
                            ariaLabel={`Role for ${u.displayName}`}
                            size="sm"
                            showDescriptionInTrigger={false}
                            className="w-[130px]"
                            dropdownMinWidth={160}
                            value={u.role}
                            onChange={(val) =>
                              void updateUserRoleAndStatusAdmin(u, { role: val as UserRole })
                                .then(loadAll)
                                .catch((err) => setError(formatUserFacingError(err, 'Failed to update user role.')))
                            }
                            options={[
                              { value: 'customer', label: 'Customer' },
                              { value: 'staff', label: 'Staff' },
                              { value: 'manager', label: 'Manager' },
                              { value: 'admin', label: 'Admin' },
                            ]}
                          />
                        ) : (
                          <span className="font-bold uppercase text-slate-700">{u.role}</span>
                        )}
                      </td>
                      <td className="p-2.5">
                        <button
                          type="button"
                          disabled={!isAdmin}
                          onClick={() =>
                            void updateUserRoleAndStatusAdmin(u, {
                              accountStatus: u.accountStatus === 'active' ? 'suspended' : 'active',
                            })
                              .then(loadAll)
                              .catch((err) => setError(formatUserFacingError(err, 'Failed to update account status.')))
                          }
                          className={`px-2.5 py-1 rounded font-bold cursor-pointer ${
                            u.accountStatus === 'active' ? 'bg-emerald-100 text-emerald-800' : 'bg-rose-100 text-rose-800'
                          }`}
                        >
                          {u.accountStatus}
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="flex items-center justify-between text-xs text-slate-500 pt-2">
              <span>Showing page {pagedUsers.currentPage} of {pagedUsers.totalPages} ({pagedUsers.totalItems} total)</span>
              <div className="flex gap-1.5">
                <button type="button" disabled={pagedUsers.currentPage <= 1} onClick={() => setUsrPage((p) => p - 1)} className="rounded border px-2.5 py-1 disabled:opacity-40 cursor-pointer">Prev</button>
                <button type="button" disabled={pagedUsers.currentPage >= pagedUsers.totalPages} onClick={() => setUsrPage((p) => p + 1)} className="rounded border px-2.5 py-1 disabled:opacity-40 cursor-pointer">Next</button>
              </div>
            </div>
            </div>
          </div>
        )}

        {/* TAB 9: SETTINGS, STOREFRONT CMS & AUDIT LOGS */}
        {tab === 'settings' && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <form onSubmit={handleSaveSettings} className="lg:col-span-7 space-y-5 text-xs">
              {/* Brand & Contact */}
              <div className="rounded-xl bg-white border border-slate-200 p-5 space-y-3">
                <div className="flex items-center gap-2 text-[#00026E]">
                  <Globe className="h-4 w-4" />
                  <h2 className="text-sm font-extrabold">Brand Identity, Contact &amp; Bank Details</h2>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block font-semibold text-slate-600 mb-1">Company Full Name</label>
                    <input type="text" value={settingsDraft.companyName} onChange={(e) => setSettingsDraft({ ...settingsDraft, companyName: e.target.value })} className="w-full rounded border border-slate-200 px-3 py-2" />
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-600 mb-1">Short Brand Name (Logo Lockup)</label>
                    <input type="text" maxLength={24} value={settingsDraft.brandShortName || 'MTI'} onChange={(e) => setSettingsDraft({ ...settingsDraft, brandShortName: e.target.value })} className="w-full rounded border border-slate-200 px-3 py-2" />
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-600 mb-1">Support Email</label>
                    <input type="email" value={settingsDraft.supportEmail} onChange={(e) => setSettingsDraft({ ...settingsDraft, supportEmail: e.target.value })} className="w-full rounded border border-slate-200 px-3 py-2" />
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-600 mb-1">Support Hotline</label>
                    <input type="text" value={settingsDraft.supportPhone || ''} onChange={(e) => setSettingsDraft({ ...settingsDraft, supportPhone: e.target.value })} className="w-full rounded border border-slate-200 px-3 py-2" />
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-600 mb-1">WhatsApp Desk Number</label>
                    <input type="text" value={settingsDraft.whatsappNumber || ''} onChange={(e) => setSettingsDraft({ ...settingsDraft, whatsappNumber: e.target.value })} className="w-full rounded border border-slate-200 px-3 py-2" />
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-600 mb-1">Experience Center 1</label>
                    <input type="text" value={settingsDraft.officeAddress1 || ''} onChange={(e) => setSettingsDraft({ ...settingsDraft, officeAddress1: e.target.value })} className="w-full rounded border border-slate-200 px-3 py-2" />
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-600 mb-1">Experience Center 2</label>
                    <input type="text" value={settingsDraft.officeAddress2 || ''} onChange={(e) => setSettingsDraft({ ...settingsDraft, officeAddress2: e.target.value })} className="w-full rounded border border-slate-200 px-3 py-2" />
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-600 mb-1">Experience Center 3</label>
                    <input type="text" value={settingsDraft.officeAddress3 || ''} onChange={(e) => setSettingsDraft({ ...settingsDraft, officeAddress3: e.target.value })} className="w-full rounded border border-slate-200 px-3 py-2" />
                  </div>
                  <div className="sm:col-span-2">
                    <label className="block font-semibold text-slate-600 mb-1">NPSB / Bank Transfer Account Details</label>
                    <textarea rows={3} value={settingsDraft.bankAccountInfo || ''} onChange={(e) => setSettingsDraft({ ...settingsDraft, bankAccountInfo: e.target.value })} className="w-full rounded border border-slate-200 px-3 py-2" />
                  </div>
                </div>
              </div>

              {/* Storefront CMS */}
              <div className="rounded-xl bg-white border border-slate-200 p-5 space-y-3">
                <div className="flex items-center gap-2 text-[#00026E]">
                  <Sliders className="h-4 w-4" />
                  <h2 className="text-sm font-extrabold">Storefront CMS Copy &amp; Feature Toggles</h2>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="sm:col-span-2">
                    <label className="block font-semibold text-slate-600 mb-1">Top Announcement Banner</label>
                    <input type="text" value={settingsDraft.announcementBanner || ''} onChange={(e) => setSettingsDraft({ ...settingsDraft, announcementBanner: e.target.value })} placeholder="Optional alert strip across storefront..." className="w-full rounded border border-slate-200 px-3 py-2" />
                  </div>
                  <div className="sm:col-span-2">
                    <label className="block font-semibold text-slate-600 mb-1">Hero Headline</label>
                    <input type="text" value={settingsDraft.heroHeadline || ''} onChange={(e) => setSettingsDraft({ ...settingsDraft, heroHeadline: e.target.value })} className="w-full rounded border border-slate-200 px-3 py-2" />
                  </div>
                  <div className="sm:col-span-2">
                    <label className="block font-semibold text-slate-600 mb-1">Hero Subtitle</label>
                    <textarea rows={2} value={settingsDraft.heroSubtitle || ''} onChange={(e) => setSettingsDraft({ ...settingsDraft, heroSubtitle: e.target.value })} className="w-full rounded border border-slate-200 px-3 py-2" />
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-600 mb-1">Story Tag</label>
                    <input type="text" value={settingsDraft.storyTag || ''} onChange={(e) => setSettingsDraft({ ...settingsDraft, storyTag: e.target.value })} className="w-full rounded border border-slate-200 px-3 py-2" />
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-600 mb-1">Story Showcase Title</label>
                    <input type="text" value={settingsDraft.storyTitle || ''} onChange={(e) => setSettingsDraft({ ...settingsDraft, storyTitle: e.target.value })} className="w-full rounded border border-slate-200 px-3 py-2" />
                  </div>
                  <div className="sm:col-span-2">
                    <label className="block font-semibold text-slate-600 mb-1">Story Showcase Subtitle</label>
                    <input type="text" value={settingsDraft.storySubtitle || ''} onChange={(e) => setSettingsDraft({ ...settingsDraft, storySubtitle: e.target.value })} className="w-full rounded border border-slate-200 px-3 py-2" />
                  </div>
                </div>

                <div className="pt-2 border-t border-slate-100">
                  <p className="font-bold text-slate-700 mb-2">Active Storefront Service Modules</p>
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                    {(
                      [
                        ['enableFlights', 'Flights Engine'],
                        ['enableHotels', 'Hotels Engine'],
                        ['enableTours', 'Tours & Packages'],
                        ['enableVisa', 'Visa Assistance'],
                        ['enableGiftCards', 'Gift Cards'],
                      ] as const
                    ).map(([key, label]) => (
                      <label key={key} className="inline-flex items-center gap-2 rounded-lg bg-[#F5F7FA] px-3 py-2 font-bold text-[#00026E] cursor-pointer">
                        <input
                          type="checkbox"
                          checked={settingsDraft[key] !== false}
                          onChange={(e) => setSettingsDraft({ ...settingsDraft, [key]: e.target.checked })}
                        />
                        {label}
                      </label>
                    ))}
                  </div>
                </div>
              </div>

              {/* Flight Search, Multi-City & GDS Controls */}
              <div className="rounded-xl bg-white border border-slate-200 p-5 space-y-3">
                <div className="flex items-center gap-2 text-[#00026E]">
                  <Plane className="h-4 w-4" />
                  <h2 className="text-sm font-extrabold">Flight Search, Multi-City &amp; GDS Engine Controls</h2>
                </div>
                <p className="text-[11px] text-slate-500">
                  Maintain Multi-City search availability, maximum flight legs, and GDS booking-class (RBD) matrix display across the storefront.
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <label className="inline-flex items-center gap-2 rounded-lg bg-[#F5F7FA] px-3 py-2.5 font-bold text-[#00026E] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={settingsDraft.enableMultiCityFlights !== false}
                      onChange={(e) => setSettingsDraft({ ...settingsDraft, enableMultiCityFlights: e.target.checked })}
                    />
                    Enable Multi-City Flight Search
                  </label>
                  <label className="inline-flex items-center gap-2 rounded-lg bg-[#F5F7FA] px-3 py-2.5 font-bold text-[#00026E] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={settingsDraft.enableGdsClassMatrix !== false}
                      onChange={(e) => setSettingsDraft({ ...settingsDraft, enableGdsClassMatrix: e.target.checked })}
                    />
                    Show GDS Booking-Class (RBD) Matrix
                  </label>
                  <div>
                    <label className="block font-semibold text-slate-600 mb-1">Max Multi-City Flight Legs</label>
                    <AnimatedSelectField
                      ariaLabel="Max Multi-City Flight Legs"
                      showDescriptionInTrigger={false}
                      dropdownMinWidth={220}
                      value={String(settingsDraft.multiCityMaxLegs ?? 4)}
                      onChange={(val) => setSettingsDraft({ ...settingsDraft, multiCityMaxLegs: Number(val) })}
                      options={[
                        { value: '2', label: '2 Legs (1 Extra City)' },
                        { value: '3', label: '3 Legs (2 Extra Cities)' },
                        { value: '4', label: '4 Legs (3 Extra Cities)' },
                      ]}
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-600 mb-1">Default GDS RBD Sort Order</label>
                    <AnimatedSelectField
                      ariaLabel="Default GDS RBD Sort Order"
                      showDescriptionInTrigger={false}
                      dropdownMinWidth={260}
                      value={settingsDraft.gdsDefaultSortOrder ?? 'lowest_first'}
                      onChange={(val) =>
                        setSettingsDraft({
                          ...settingsDraft,
                          gdsDefaultSortOrder: val as 'lowest_first' | 'cabin_order',
                        })
                      }
                      options={[
                        { value: 'lowest_first', label: 'Lowest Fare First (Recommended)' },
                        { value: 'cabin_order', label: 'Cabin Order (ECO → PEC → BUS → FST)' },
                      ]}
                    />
                  </div>
                </div>
              </div>

              {/* Payment Gateway & Checkout Methods Control */}
              <div className="rounded-xl bg-white border border-slate-200 p-5 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-[#00026E]">
                    <CreditCard className="h-4 w-4" />
                    <h2 className="text-sm font-extrabold">Payment Gateways &amp; Checkout Channels</h2>
                  </div>
                  <span className="text-[11px] font-bold text-slate-500">
                    {(settingsDraft.enabledPaymentMethods ?? DEFAULT_BUSINESS_SETTINGS.enabledPaymentMethods ?? []).length} / {PAYMENT_METHODS.length} Active
                  </span>
                </div>
                <p className="text-[11px] text-slate-500">
                  Choose which live payment channels appear at MTI Checkout (bKash, Nagad, upay, Rocket, Tap, Cards, NPSB, Net Banking, EMI).
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  {PAYMENT_METHODS.map((pm) => {
                    const currentEnabled =
                      settingsDraft.enabledPaymentMethods ??
                      DEFAULT_BUSINESS_SETTINGS.enabledPaymentMethods ??
                      [];
                    const checked = currentEnabled.includes(pm.id);
                    return (
                      <label
                        key={pm.id}
                        className={`flex items-center gap-2.5 rounded-xl border p-2.5 cursor-pointer transition-colors ${
                          checked
                            ? 'border-[#00026E] bg-blue-50/40'
                            : 'border-slate-200 bg-[#F5F7FA] opacity-75'
                        }`}
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={(e) => {
                            const next = e.target.checked
                              ? Array.from(new Set([...currentEnabled, pm.id]))
                              : currentEnabled.filter((id) => id !== pm.id);
                            setSettingsDraft({
                              ...settingsDraft,
                              enabledPaymentMethods: next.length > 0 ? next : [pm.id],
                            });
                          }}
                        />
                        <PaymentLogo id={pm.brandId} size="sm" />
                        <div className="min-w-0">
                          <span className="block font-bold text-[#00026E] truncate">{pm.label}</span>
                          <span className="block text-[10px] text-slate-500 truncate">{pm.sub}</span>
                        </div>
                      </label>
                    );
                  })}
                </div>
                <div className="rounded-xl border border-slate-200 bg-[#F5F7FA] p-3.5 space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <div>
                      <h3 className="text-xs font-extrabold text-[#00026E]">Accepted Card Networks (Card &amp; 0% EMI Checkout)</h3>
                      <p className="text-[10px] text-slate-500">
                        Allow Visa, Mastercard, American Express, DBBL Nexus, or Any Bank / International Card at checkout.
                      </p>
                    </div>
                    <span className="text-[10px] font-bold text-[#00026E]">
                      {(settingsDraft.enabledCardNetworks ?? DEFAULT_BUSINESS_SETTINGS.enabledCardNetworks ?? []).length} / {CARD_NETWORK_OPTIONS.length} Enabled
                    </span>
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
                    {CARD_NETWORK_OPTIONS.map((cn) => {
                      const currentCards =
                        settingsDraft.enabledCardNetworks ??
                        DEFAULT_BUSINESS_SETTINGS.enabledCardNetworks ??
                        [];
                      const checked = currentCards.includes(cn.id);
                      return (
                        <label
                          key={cn.id}
                          className={`flex items-center gap-2 rounded-xl border p-2 cursor-pointer transition-colors ${
                            checked
                              ? 'border-[#00026E] bg-white shadow-xs'
                              : 'border-slate-200 bg-slate-100/70 opacity-70'
                          }`}
                        >
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={(e) => {
                              const next = e.target.checked
                                ? Array.from(new Set([...currentCards, cn.id]))
                                : currentCards.filter((id) => id !== cn.id);
                              setSettingsDraft({
                                ...settingsDraft,
                                enabledCardNetworks: next.length > 0 ? next : [cn.id],
                              });
                            }}
                          />
                          <PaymentLogo id={cn.id} size="sm" />
                          <span className="text-[11px] font-bold text-[#00026E] truncate">{cn.label}</span>
                        </label>
                      );
                    })}
                  </div>
                </div>
                <div>
                  <label className="block font-semibold text-slate-600 mb-1">Checkout Payment Gateway Note</label>
                  <input
                    type="text"
                    maxLength={350}
                    value={settingsDraft.paymentGatewayNote || ''}
                    onChange={(e) => setSettingsDraft({ ...settingsDraft, paymentGatewayNote: e.target.value })}
                    placeholder="Instant SSLCommerz / MFS / NPSB verification banner note..."
                    className="w-full rounded border border-slate-200 px-3 py-2"
                  />
                </div>
              </div>

              {/* Pricing, Currency & System Controls */}
              <div className="rounded-xl bg-white border border-slate-200 p-5 space-y-3">
                <h2 className="text-sm font-extrabold text-[#00026E]">Pricing, Currency, Markups &amp; System Access</h2>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="block font-semibold text-slate-600 mb-1">Default Currency</label>
                    <AnimatedSelectField
                      ariaLabel="Default Currency"
                      showDescriptionInTrigger={false}
                      dropdownMinWidth={160}
                      value={settingsDraft.defaultCurrency}
                      onChange={(val) => setSettingsDraft({ ...settingsDraft, defaultCurrency: val })}
                      options={[
                        { value: 'BDT', label: 'BDT' },
                        { value: 'USD', label: 'USD' },
                      ]}
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-600 mb-1">1 USD = ? BDT</label>
                    <input type="number" min={1} value={settingsDraft.exchangeRateBdt ?? 120} onChange={(e) => setSettingsDraft({ ...settingsDraft, exchangeRateBdt: Number(e.target.value) })} className="w-full rounded border border-slate-200 px-3 py-2" />
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-600 mb-1">Tax Rate (%)</label>
                    <input type="number" step="0.1" min={0} value={settingsDraft.taxPercent} onChange={(e) => setSettingsDraft({ ...settingsDraft, taxPercent: Number(e.target.value) })} className="w-full rounded border border-slate-200 px-3 py-2" />
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-600 mb-1">Flight Markup (%)</label>
                    <input type="number" step="0.1" min={0} value={settingsDraft.flightMarkupPercent} onChange={(e) => setSettingsDraft({ ...settingsDraft, flightMarkupPercent: Number(e.target.value) })} className="w-full rounded border border-slate-200 px-3 py-2" />
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-600 mb-1">Hotel Markup (%)</label>
                    <input type="number" step="0.1" min={0} value={settingsDraft.hotelMarkupPercent} onChange={(e) => setSettingsDraft({ ...settingsDraft, hotelMarkupPercent: Number(e.target.value) })} className="w-full rounded border border-slate-200 px-3 py-2" />
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-600 mb-1">Flat Service Fee (USD)</label>
                    <input type="number" step="0.5" min={0} value={settingsDraft.serviceFeeFlat} onChange={(e) => setSettingsDraft({ ...settingsDraft, serviceFeeFlat: Number(e.target.value) })} className="w-full rounded border border-slate-200 px-3 py-2" />
                  </div>
                </div>
                <div className="flex flex-wrap gap-5 pt-2">
                  <label className="inline-flex items-center gap-2 font-bold text-rose-700 cursor-pointer">
                    <input type="checkbox" checked={settingsDraft.maintenanceMode} onChange={(e) => setSettingsDraft({ ...settingsDraft, maintenanceMode: e.target.checked })} /> Maintenance Mode
                  </label>
                  <label className="inline-flex items-center gap-2 font-bold text-[#00026E] cursor-pointer">
                    <input type="checkbox" checked={settingsDraft.allowNewRegistrations} onChange={(e) => setSettingsDraft({ ...settingsDraft, allowNewRegistrations: e.target.checked })} /> Allow New Traveler Signups
                  </label>
                </div>
                <div className="rounded-xl bg-[#F5F7FA] border border-slate-200 p-4 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <h3 className="text-xs font-extrabold text-[#00026E]">
                        UI Animation &amp; Motion Engine (Search Boxes, Airlines, Flags &amp; Loaders)
                      </h3>
                      <p className="text-[11px] text-slate-500">
                        Control live animation energy across airline emblems, silk flags, search inputs, CTA sheen, and loaders.
                      </p>
                    </div>
                    <div className="flex items-center gap-2 bg-white border border-slate-200 rounded-lg px-2.5 py-1.5">
                      <AirlineLogo code="EK" name="Emirates" size="xs" />
                      <CountryFlag countryCode="BD" countryName="Bangladesh" size="sm" />
                      <InlineSpinner size="xs" tone="navy" />
                      <span className="text-[10px] font-bold text-[#00026E]">Live Preview</span>
                    </div>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                    {(
                      [
                        ['dynamic', 'Dynamic Aviation', 'Full airline sheen, flag wave, radar loader & CTA sweep'],
                        ['balanced', 'Balanced Studio', 'Gentle cadence with subtle hover lift & crisp transitions'],
                        ['calm', 'Calm / Accessible', 'Static crests & badges, keeps progress spinners active'],
                      ] as const
                    ).map(([modeVal, modeTitle, modeDesc]) => {
                      const activeMode = motionMode === modeVal;
                      return (
                        <button
                          key={modeVal}
                          type="button"
                          onClick={() => {
                            setMotionModeState(modeVal);
                            applyMotionMode(modeVal);
                            setNotice(`UI Motion preset updated to "${modeTitle}".`);
                          }}
                          className={`mti-card-interactive text-left rounded-lg border p-2.5 cursor-pointer ${
                            activeMode
                              ? 'bg-[#00026E] text-white border-[#00026E]'
                              : 'bg-white text-slate-700 border-slate-200'
                          }`}
                        >
                          <span className={`block text-xs font-extrabold ${activeMode ? 'text-[#FCCD03]' : 'text-[#00026E]'}`}>
                            {modeTitle}
                          </span>
                          <span className={`block text-[10px] mt-0.5 ${activeMode ? 'text-blue-100' : 'text-slate-500'}`}>
                            {modeDesc}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {isAdmin && (
                  <button
                    type="submit"
                    disabled={saving}
                    className="mti-cta-sheen w-full rounded-xl bg-[#00026E] hover:bg-[#0B1D8F] py-3 text-xs font-extrabold text-white inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
                  >
                    {saving && <InlineSpinner size="sm" tone="gold" />}
                    <span>{saving ? 'Saving Controls...' : 'Save Brand, CMS, Service Toggles & Pricing'}</span>
                  </button>
                )}
              </div>
            </form>

            {/* Immutable Audit Logs */}
            <div className="lg:col-span-5 rounded-xl bg-white border border-slate-200 p-5 space-y-3 h-fit">
              <h2 className="text-sm font-extrabold text-[#00026E]">Immutable Audit Logs</h2>
              <div className="max-h-[680px] overflow-y-auto divide-y divide-slate-100 text-xs">
                {auditLogs.length === 0 ? (
                  <p className="text-slate-500 py-4">No audit events recorded yet.</p>
                ) : (
                  auditLogs.map((log) => (
                    <div key={log.id} className="py-2.5">
                      <div className="flex justify-between font-bold text-[#00026E]">
                        <span>{log.action}</span>
                        <span className="text-[11px] font-normal text-slate-400">{new Date(log.createdAt).toLocaleString()}</span>
                      </div>
                      <p className="text-slate-600 mt-0.5">{log.summary}</p>
                      <p className="text-[11px] text-slate-400">By {log.actorEmail}</p>
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>
        )}

        {/* MODAL: ISSUE & DELIVER PNR / E-TICKET NUMBER */}
        {deliveringBooking && (
          <div className="fixed inset-0 z-50 bg-slate-950/60 flex items-center justify-center p-4 overflow-y-auto">
            <form
              onSubmit={handleDeliverTicket}
              className="mti-modal-enter w-full max-w-2xl rounded-2xl bg-white border border-slate-200 p-6 space-y-4 text-xs shadow-2xl my-8"
            >
              <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                <div className="flex items-center gap-2.5">
                  <span className="h-9 w-9 rounded-xl bg-[#00026E] text-[#FCCD03] flex items-center justify-center">
                    <Ticket className="h-5 w-5" />
                  </span>
                  <div>
                    <span className="text-[11px] font-bold text-slate-400 uppercase">Flight Ticket Issuance &amp; Delivery</span>
                    <h3 className="text-base font-extrabold text-[#00026E]">
                      {deliveringBooking.bookingRef} · {deliveringBooking.customerName}
                    </h3>
                  </div>
                </div>
                <button type="button" onClick={() => setDeliveringBooking(null)} className="text-slate-400 hover:text-slate-700 cursor-pointer">
                  <X className="h-5 w-5" />
                </button>
              </div>

              <div className="rounded-xl bg-[#F5F7FA] border border-slate-200 p-3.5 grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <span className="text-[10px] font-bold uppercase text-slate-400 block">Itinerary &amp; Segment Details</span>
                  <p className="font-extrabold text-[#00026E] text-sm mt-0.5">{deliveringBooking.title}</p>
                  {deliveringBooking.subtitle && <p className="text-slate-600 mt-0.5">{deliveringBooking.subtitle}</p>}
                  <p className="text-slate-600 mt-0.5">
                    {deliveringBooking.origin ? `${deliveringBooking.origin} → ` : ''}{deliveringBooking.destination} · Date: {deliveringBooking.checkInDate}{deliveringBooking.checkOutDate ? ` → ${deliveringBooking.checkOutDate}` : ''}
                  </p>
                </div>
                <div>
                  <span className="text-[10px] font-bold uppercase text-slate-400 block">Traveler &amp; Billing</span>
                  <p className="font-bold text-slate-900 mt-0.5">{deliveringBooking.customerEmail}</p>
                  {deliveringBooking.customerPhone && <p className="text-slate-600">{deliveringBooking.customerPhone}</p>}
                  <p className="text-slate-700 mt-0.5">
                    {deliveringBooking.travelersCount} Traveler(s) · <strong>{formatPrice(deliveringBooking.totalAmount, deliveringBooking.currency)}</strong> ({deliveringBooking.paymentStatus.toUpperCase()})
                  </p>
                </div>
              </div>

              <div className="flex items-center justify-between gap-2">
                <span className="font-bold text-[#00026E]">Enter GDS / Airline Credentials to Deliver</span>
                <button
                  type="button"
                  onClick={() => {
                    const randCode = (len: number) =>
                      Array.from({ length: len }, () => 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'[Math.floor(Math.random() * 32)]).join('');
                    const randDigits = (len: number) =>
                      Array.from({ length: len }, () => Math.floor(Math.random() * 10)).join('');
                    const nextAirPnr = deliveryForm.airlinePnr || randCode(6);
                    const nextTicket = deliveryForm.ticketNumber || `176-${randDigits(10)}`;
                    const resolved = resolveAirlineOfficialLinks({
                      ...deliveringBooking,
                      airlinePnr: nextAirPnr,
                      ticketNumber: nextTicket,
                    });
                    setDeliveryForm((prev) => ({
                      ...prev,
                      reservationPnr: prev.reservationPnr || randCode(6),
                      airlinePnr: nextAirPnr,
                      ticketNumber: nextTicket,
                      ticketDeliveryStatus: 'delivered',
                      status: 'confirmed',
                      airlineManageUrl: prev.airlineManageUrl || resolved.manageBookingUrl,
                      airlineTicketUrl: prev.airlineTicketUrl || resolved.ticketReceiptUrl,
                    }));
                  }}
                  className="rounded-lg border border-slate-200 bg-slate-50 hover:bg-slate-100 px-2.5 py-1 text-[11px] font-bold text-[#00026E] cursor-pointer"
                >
                  Auto-Generate Sample PNR &amp; Ticket #
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block font-semibold text-slate-600 mb-1">Reservation PNR (GDS)</label>
                  <input
                    required
                    value={deliveryForm.reservationPnr}
                    onChange={(e) => setDeliveryForm({ ...deliveryForm, reservationPnr: e.target.value.toUpperCase() })}
                    placeholder="e.g. Q7K9LM"
                    className="w-full rounded border border-slate-200 px-3 py-2 font-mono font-bold uppercase text-[#00026E]"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-600 mb-1">Airline PNR</label>
                  <input
                    required
                    value={deliveryForm.airlinePnr}
                    onChange={(e) => setDeliveryForm({ ...deliveryForm, airlinePnr: e.target.value.toUpperCase() })}
                    placeholder="e.g. EK4B8P"
                    className="w-full rounded border border-slate-200 px-3 py-2 font-mono font-bold uppercase text-[#00026E]"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-600 mb-1">E-Ticket Number(s)</label>
                  <input
                    required
                    value={deliveryForm.ticketNumber}
                    onChange={(e) => setDeliveryForm({ ...deliveryForm, ticketNumber: e.target.value })}
                    placeholder="e.g. 176-2489103452"
                    className="w-full rounded border border-slate-200 px-3 py-2 font-mono font-bold text-emerald-700"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-600 mb-1">Ticket Delivery Status</label>
                  <AnimatedSelectField
                    ariaLabel="Ticket delivery status"
                    showDescriptionInTrigger={false}
                    dropdownMinWidth={220}
                    value={deliveryForm.ticketDeliveryStatus}
                    onChange={(val) =>
                      setDeliveryForm({
                        ...deliveryForm,
                        ticketDeliveryStatus: val as NonNullable<Booking['ticketDeliveryStatus']>,
                      })
                    }
                    options={[
                      { value: 'pending', label: 'Pending' },
                      { value: 'issued', label: 'PNR Issued' },
                      { value: 'delivered', label: 'Delivered', description: 'Visible to traveler' },
                    ]}
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-600 mb-1">Booking Status</label>
                  <AnimatedSelectField
                    ariaLabel="Booking status"
                    showDescriptionInTrigger={false}
                    dropdownMinWidth={190}
                    value={deliveryForm.status}
                    onChange={(val) => setDeliveryForm({ ...deliveryForm, status: val as BookingStatus })}
                    options={[
                      { value: 'pending', label: 'Pending' },
                      { value: 'confirmed', label: 'Confirmed' },
                      { value: 'checked_in', label: 'Checked In' },
                      { value: 'completed', label: 'Completed' },
                      { value: 'cancelled', label: 'Cancelled' },
                    ]}
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-600 mb-1">Payment Status</label>
                  <AnimatedSelectField
                    ariaLabel="Payment status"
                    showDescriptionInTrigger={false}
                    dropdownMinWidth={180}
                    value={deliveryForm.paymentStatus}
                    onChange={(val) =>
                      setDeliveryForm({ ...deliveryForm, paymentStatus: val as Booking['paymentStatus'] })
                    }
                    options={[
                      { value: 'unpaid', label: 'Unpaid' },
                      { value: 'paid', label: 'Paid' },
                      { value: 'refunded', label: 'Refunded' },
                    ]}
                  />
                </div>
                <div className="sm:col-span-3 rounded-xl border border-blue-200 bg-blue-50/40 p-3 space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 font-extrabold text-[#00026E]">
                      <Globe2 className="h-3.5 w-3.5 text-blue-700" /> Official Airline PNR Check &amp; E-Ticket PDF Links
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        const resolved = resolveAirlineOfficialLinks({
                          ...deliveringBooking,
                          reservationPnr: deliveryForm.reservationPnr || deliveringBooking.reservationPnr,
                          airlinePnr: deliveryForm.airlinePnr || deliveringBooking.airlinePnr,
                          ticketNumber: deliveryForm.ticketNumber || deliveringBooking.ticketNumber,
                        });
                        setDeliveryForm((prev) => ({
                          ...prev,
                          airlineManageUrl: resolved.manageBookingUrl,
                          airlineTicketUrl: resolved.ticketReceiptUrl,
                        }));
                      }}
                      className="rounded-lg bg-[#00026E] text-white px-2.5 py-1 text-[10px] font-bold cursor-pointer"
                    >
                      Auto-Fill Official Carrier Links
                    </button>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <div>
                      <div className="flex items-center justify-between mb-1">
                        <label className="font-semibold text-slate-600">Official PNR Check URL</label>
                        {deliveryForm.airlineManageUrl && (
                          <a href={deliveryForm.airlineManageUrl} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-0.5 text-[10px] font-bold text-blue-700 hover:underline">
                            Test <ExternalLink className="h-2.5 w-2.5" />
                          </a>
                        )}
                      </div>
                      <input
                        type="url"
                        value={deliveryForm.airlineManageUrl}
                        onChange={(e) => setDeliveryForm({ ...deliveryForm, airlineManageUrl: e.target.value })}
                        placeholder="https://airline.com/manage-booking"
                        className="w-full rounded border border-slate-200 bg-white px-2.5 py-1.5 font-mono text-[11px]"
                      />
                    </div>
                    <div>
                      <div className="flex items-center justify-between mb-1">
                        <label className="font-semibold text-slate-600">Airline E-Ticket / PDF Link</label>
                        {deliveryForm.airlineTicketUrl && (
                          <a href={deliveryForm.airlineTicketUrl} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-0.5 text-[10px] font-bold text-emerald-700 hover:underline">
                            Test <ExternalLink className="h-2.5 w-2.5" />
                          </a>
                        )}
                      </div>
                      <input
                        type="url"
                        value={deliveryForm.airlineTicketUrl}
                        onChange={(e) => setDeliveryForm({ ...deliveryForm, airlineTicketUrl: e.target.value })}
                        placeholder="https://airline.com/e-ticket-receipt"
                        className="w-full rounded border border-slate-200 bg-white px-2.5 py-1.5 font-mono text-[11px]"
                      />
                    </div>
                  </div>
                </div>
                <div className="sm:col-span-3">
                  <label className="block font-semibold text-slate-600 mb-1">Delivery Remarks / Check-in Instructions</label>
                  <textarea
                    rows={2}
                    value={deliveryForm.notes}
                    onChange={(e) => setDeliveryForm({ ...deliveryForm, notes: e.target.value })}
                    placeholder="Baggage allowance, terminal gate instructions, or reissue policy..."
                    className="w-full rounded border border-slate-200 px-3 py-2"
                  />
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
                <button type="button" onClick={() => setDeliveringBooking(null)} className="rounded-lg border border-slate-300 px-4 py-2 font-bold cursor-pointer">
                  Cancel
                </button>
                <button type="submit" disabled={saving} className="mti-cta-sheen inline-flex items-center gap-1.5 rounded-lg bg-[#00026E] hover:bg-[#0B1D8F] px-5 py-2 font-extrabold text-white cursor-pointer disabled:opacity-60">
                  {saving ? <InlineSpinner size="xs" tone="gold" /> : <Send className="h-3.5 w-3.5" />}
                  <span>{saving ? 'Delivering Ticket...' : 'Save & Deliver Ticket'}</span>
                </button>
              </div>
            </form>
          </div>
        )}

        {/* MODAL: FULL EDIT BOOKING */}
        {editingBooking && (
          <div className="fixed inset-0 z-50 bg-slate-950/60 flex items-center justify-center p-4 overflow-y-auto">
            <form
              onSubmit={handleSaveBookingEdit}
              className="mti-modal-enter w-full max-w-2xl rounded-2xl bg-white border border-slate-200 p-6 space-y-4 text-xs shadow-2xl my-8"
            >
              <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                <div>
                  <span className="text-[11px] font-bold text-slate-400 uppercase">Edit Booking Record</span>
                  <h3 className="text-base font-extrabold text-[#00026E]">{editingBooking.bookingRef}</h3>
                </div>
                <button type="button" onClick={() => setEditingBooking(null)} className="text-slate-400 hover:text-slate-700 cursor-pointer">
                  <X className="h-5 w-5" />
                </button>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block font-semibold text-slate-600 mb-1">Traveler Name</label>
                  <input required value={editingBooking.customerName} onChange={(e) => setEditingBooking({ ...editingBooking, customerName: e.target.value })} className="w-full rounded border border-slate-200 px-2.5 py-1.5" />
                </div>
                <div>
                  <label className="block font-semibold text-slate-600 mb-1">Email</label>
                  <input required type="email" value={editingBooking.customerEmail} onChange={(e) => setEditingBooking({ ...editingBooking, customerEmail: e.target.value })} className="w-full rounded border border-slate-200 px-2.5 py-1.5" />
                </div>
                <div>
                  <label className="block font-semibold text-slate-600 mb-1">Phone</label>
                  <input value={editingBooking.customerPhone || ''} onChange={(e) => setEditingBooking({ ...editingBooking, customerPhone: e.target.value })} className="w-full rounded border border-slate-200 px-2.5 py-1.5" />
                </div>
                <div className="sm:col-span-2">
                  <label className="block font-semibold text-slate-600 mb-1">Booking Title</label>
                  <input required value={editingBooking.title} onChange={(e) => setEditingBooking({ ...editingBooking, title: e.target.value })} className="w-full rounded border border-slate-200 px-2.5 py-1.5" />
                </div>
                <div>
                  <label className="block font-semibold text-slate-600 mb-1">Combined External Ref</label>
                  <input value={editingBooking.externalRef || ''} placeholder="e.g. Q7K9LM / EK4B8P" onChange={(e) => setEditingBooking({ ...editingBooking, externalRef: e.target.value })} className="w-full rounded border border-slate-200 px-2.5 py-1.5 font-mono" />
                </div>
                <div>
                  <label className="block font-semibold text-slate-600 mb-1">Reservation PNR</label>
                  <input value={editingBooking.reservationPnr || ''} placeholder="e.g. Q7K9LM" onChange={(e) => setEditingBooking({ ...editingBooking, reservationPnr: e.target.value.toUpperCase() })} className="w-full rounded border border-slate-200 px-2.5 py-1.5 font-mono uppercase" />
                </div>
                <div>
                  <label className="block font-semibold text-slate-600 mb-1">Airline PNR</label>
                  <input value={editingBooking.airlinePnr || ''} placeholder="e.g. EK4B8P" onChange={(e) => setEditingBooking({ ...editingBooking, airlinePnr: e.target.value.toUpperCase() })} className="w-full rounded border border-slate-200 px-2.5 py-1.5 font-mono uppercase" />
                </div>
                <div>
                  <label className="block font-semibold text-slate-600 mb-1">Ticket Number</label>
                  <input value={editingBooking.ticketNumber || ''} placeholder="e.g. 176-2489103452" onChange={(e) => setEditingBooking({ ...editingBooking, ticketNumber: e.target.value })} className="w-full rounded border border-slate-200 px-2.5 py-1.5 font-mono" />
                </div>
                <div className="sm:col-span-2">
                  <label className="block font-semibold text-slate-600 mb-1">Flight / Fare Subtitle</label>
                  <input value={editingBooking.subtitle || ''} onChange={(e) => setEditingBooking({ ...editingBooking, subtitle: e.target.value })} className="w-full rounded border border-slate-200 px-2.5 py-1.5" />
                </div>
                <div>
                  <label className="block font-semibold text-slate-600 mb-1">Delivery Status</label>
                  <AnimatedSelectField
                    ariaLabel="Edit delivery status"
                    size="sm"
                    showDescriptionInTrigger={false}
                    dropdownMinWidth={185}
                    value={editingBooking.ticketDeliveryStatus || 'pending'}
                    onChange={(val) =>
                      setEditingBooking({
                        ...editingBooking,
                        ticketDeliveryStatus: val as NonNullable<Booking['ticketDeliveryStatus']>,
                      })
                    }
                    options={[
                      { value: 'pending', label: 'Pending' },
                      { value: 'issued', label: 'PNR Issued' },
                      { value: 'delivered', label: 'Delivered' },
                    ]}
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-600 mb-1">Origin</label>
                  <input value={editingBooking.origin || ''} onChange={(e) => setEditingBooking({ ...editingBooking, origin: e.target.value })} className="w-full rounded border border-slate-200 px-2.5 py-1.5" />
                </div>
                <div>
                  <label className="block font-semibold text-slate-600 mb-1">Destination</label>
                  <input required value={editingBooking.destination} onChange={(e) => setEditingBooking({ ...editingBooking, destination: e.target.value })} className="w-full rounded border border-slate-200 px-2.5 py-1.5" />
                </div>
                <div>
                  <label className="block font-semibold text-slate-600 mb-1">Check-in / Departure</label>
                  <FieldDatePicker
                    variant="travel"
                    required
                    value={editingBooking.checkInDate.slice(0, 10)}
                    onChange={(iso) => setEditingBooking({ ...editingBooking, checkInDate: iso })}
                    placeholder="Check-in / Departure"
                    ariaLabel="Edit booking travel date"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-600 mb-1">Travelers</label>
                  <input type="number" min={1} max={20} value={editingBooking.travelersCount} onChange={(e) => setEditingBooking({ ...editingBooking, travelersCount: Number(e.target.value) })} className="w-full rounded border border-slate-200 px-2.5 py-1.5" />
                </div>
                <div>
                  <label className="block font-semibold text-slate-600 mb-1">Base (USD)</label>
                  <input type="number" step="0.01" min={0} value={editingBooking.baseAmount} onChange={(e) => setEditingBooking({ ...editingBooking, baseAmount: Number(e.target.value) })} className="w-full rounded border border-slate-200 px-2.5 py-1.5" />
                </div>
                <div>
                  <label className="block font-semibold text-slate-600 mb-1">Markup (USD)</label>
                  <input type="number" step="0.01" min={0} value={editingBooking.markupAmount} onChange={(e) => setEditingBooking({ ...editingBooking, markupAmount: Number(e.target.value) })} className="w-full rounded border border-slate-200 px-2.5 py-1.5" />
                </div>
                <div>
                  <label className="block font-semibold text-slate-600 mb-1">Tax (USD)</label>
                  <input type="number" step="0.01" min={0} value={editingBooking.taxAmount} onChange={(e) => setEditingBooking({ ...editingBooking, taxAmount: Number(e.target.value) })} className="w-full rounded border border-slate-200 px-2.5 py-1.5" />
                </div>
                <div>
                  <label className="block font-semibold text-slate-600 mb-1">Discount (USD)</label>
                  <input type="number" step="0.01" min={0} value={editingBooking.discountAmount ?? 0} onChange={(e) => setEditingBooking({ ...editingBooking, discountAmount: Number(e.target.value) })} className="w-full rounded border border-slate-200 px-2.5 py-1.5" />
                </div>
                <div>
                  <label className="block font-semibold text-slate-600 mb-1">Total Amount (USD)</label>
                  <input type="number" step="0.01" min={0} value={editingBooking.totalAmount} onChange={(e) => setEditingBooking({ ...editingBooking, totalAmount: Number(e.target.value) })} className="w-full rounded border border-slate-200 px-2.5 py-1.5 font-bold text-[#00026E]" />
                </div>
                <div>
                  <label className="block font-semibold text-slate-600 mb-1">Booking Status</label>
                  <AnimatedSelectField
                    ariaLabel="Edit booking status"
                    size="sm"
                    showDescriptionInTrigger={false}
                    dropdownMinWidth={185}
                    value={editingBooking.status}
                    onChange={(val) => setEditingBooking({ ...editingBooking, status: val as BookingStatus })}
                    options={[
                      { value: 'pending', label: 'Pending' },
                      { value: 'confirmed', label: 'Confirmed' },
                      { value: 'checked_in', label: 'Checked In' },
                      { value: 'completed', label: 'Completed' },
                      { value: 'cancelled', label: 'Cancelled' },
                    ]}
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-600 mb-1">Payment Status</label>
                  <AnimatedSelectField
                    ariaLabel="Edit payment status"
                    size="sm"
                    showDescriptionInTrigger={false}
                    dropdownMinWidth={175}
                    value={editingBooking.paymentStatus}
                    onChange={(val) => setEditingBooking({ ...editingBooking, paymentStatus: val as Booking['paymentStatus'] })}
                    options={[
                      { value: 'unpaid', label: 'Unpaid' },
                      { value: 'paid', label: 'Paid' },
                      { value: 'refunded', label: 'Refunded' },
                    ]}
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-600 mb-1">Payment Method</label>
                  <input value={editingBooking.paymentMethod || ''} onChange={(e) => setEditingBooking({ ...editingBooking, paymentMethod: e.target.value })} placeholder="e.g. bKash, Cards (Visa)" className="w-full rounded border border-slate-200 px-2.5 py-1.5" />
                </div>
                <div>
                  <label className="block font-semibold text-slate-600 mb-1">Promo Code</label>
                  <input value={editingBooking.promoCode || ''} onChange={(e) => setEditingBooking({ ...editingBooking, promoCode: e.target.value.toUpperCase() })} placeholder="e.g. MTI10" className="w-full rounded border border-slate-200 px-2.5 py-1.5 font-mono uppercase" />
                </div>
                <div className="sm:col-span-3 rounded-xl border border-blue-200 bg-blue-50/40 p-3 space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 font-extrabold text-[#00026E]">
                      <Globe2 className="h-3.5 w-3.5 text-blue-700" /> Official Airline PNR Check &amp; E-Ticket PDF Links
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        const resolved = resolveAirlineOfficialLinks(editingBooking);
                        setEditingBooking({
                          ...editingBooking,
                          airlineManageUrl: resolved.manageBookingUrl,
                          airlineTicketUrl: resolved.ticketReceiptUrl,
                        });
                      }}
                      className="rounded-lg bg-[#00026E] text-white px-2.5 py-1 text-[10px] font-bold cursor-pointer"
                    >
                      Auto-Fill Official Carrier Links
                    </button>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <div>
                      <div className="flex items-center justify-between mb-1">
                        <label className="font-semibold text-slate-600">Official PNR Check URL</label>
                        {editingBooking.airlineManageUrl && (
                          <a href={editingBooking.airlineManageUrl} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-0.5 text-[10px] font-bold text-blue-700 hover:underline">
                            Test <ExternalLink className="h-2.5 w-2.5" />
                          </a>
                        )}
                      </div>
                      <input
                        type="url"
                        value={editingBooking.airlineManageUrl || ''}
                        onChange={(e) => setEditingBooking({ ...editingBooking, airlineManageUrl: e.target.value })}
                        placeholder="https://airline.com/manage-booking"
                        className="w-full rounded border border-slate-200 bg-white px-2.5 py-1.5 font-mono text-[11px]"
                      />
                    </div>
                    <div>
                      <div className="flex items-center justify-between mb-1">
                        <label className="font-semibold text-slate-600">Airline E-Ticket / PDF Link</label>
                        {editingBooking.airlineTicketUrl && (
                          <a href={editingBooking.airlineTicketUrl} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-0.5 text-[10px] font-bold text-emerald-700 hover:underline">
                            Test <ExternalLink className="h-2.5 w-2.5" />
                          </a>
                        )}
                      </div>
                      <input
                        type="url"
                        value={editingBooking.airlineTicketUrl || ''}
                        onChange={(e) => setEditingBooking({ ...editingBooking, airlineTicketUrl: e.target.value })}
                        placeholder="https://airline.com/e-ticket-receipt"
                        className="w-full rounded border border-slate-200 bg-white px-2.5 py-1.5 font-mono text-[11px]"
                      />
                    </div>
                  </div>
                </div>
                <div className="sm:col-span-3">
                  <label className="block font-semibold text-slate-600 mb-1">Admin / Ticket Notes</label>
                  <textarea rows={2} value={editingBooking.notes || ''} onChange={(e) => setEditingBooking({ ...editingBooking, notes: e.target.value })} className="w-full rounded border border-slate-200 px-2.5 py-1.5" />
                </div>
              </div>
              <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
                <button type="button" onClick={() => setEditingBooking(null)} className="rounded-lg border border-slate-300 px-4 py-2 font-bold cursor-pointer">Cancel</button>
                <button type="submit" disabled={saving} className="inline-flex items-center gap-1.5 rounded-lg bg-[#00026E] px-5 py-2 font-bold text-white cursor-pointer disabled:opacity-60">
                  {saving && <InlineSpinner size="xs" tone="gold" />}
                  <span>{saving ? 'Saving...' : 'Save Booking Changes'}</span>
                </button>
              </div>
            </form>
          </div>
        )}

        {/* MODAL: PRINTABLE E-TICKET / INVOICE */}
        {ticketBooking && (
          <div className="fixed inset-0 z-50 bg-slate-950/60 flex items-center justify-center p-4 overflow-y-auto">
            <div className="mti-modal-enter w-full max-w-2xl rounded-2xl bg-white border border-slate-200 p-6 space-y-4 text-xs shadow-2xl my-8">
              <div className="flex items-center justify-between border-b border-slate-200 pb-4">
                <MTILogo brandShortName={settings.brandShortName || 'MTI'} />
                <div className="text-right">
                  <p className="font-mono text-sm font-extrabold text-[#00026E]">{ticketBooking.bookingRef}</p>
                  <p className="text-[11px] text-slate-500 uppercase">
                    {ticketBooking.status} · {ticketBooking.paymentStatus} · {ticketBooking.ticketDeliveryStatus || 'pending'}
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 rounded-xl border border-[#00026E]/15 bg-blue-50/40 p-3.5">
                <div>
                  <span className="text-[10px] font-bold uppercase text-slate-400 block">Reservation PNR</span>
                  <strong className="font-mono text-sm text-[#00026E]">{ticketBooking.reservationPnr || ticketBooking.externalRef || 'Pending'}</strong>
                </div>
                <div>
                  <span className="text-[10px] font-bold uppercase text-slate-400 block">Airline PNR</span>
                  <strong className="font-mono text-sm text-blue-700">{ticketBooking.airlinePnr || 'Pending'}</strong>
                </div>
                <div className="sm:col-span-2">
                  <span className="text-[10px] font-bold uppercase text-slate-400 block">E-Ticket Number(s)</span>
                  <strong className="font-mono text-sm text-emerald-700">{ticketBooking.ticketNumber || 'Awaiting Issuance'}</strong>
                </div>
              </div>

              <AirlineVerificationPanel booking={ticketBooking} forceShowUnmasked compact />

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 bg-[#F5F7FA] rounded-xl p-4">
                <div className="space-y-1">
                  <span className="text-[10px] font-bold uppercase text-slate-400 block">Traveler Details</span>
                  <strong className="text-[#00026E] text-sm block">{ticketBooking.customerName}</strong>
                  <p className="text-slate-600">{ticketBooking.customerEmail}</p>
                  {ticketBooking.customerPhone && <p className="text-slate-600">{ticketBooking.customerPhone}</p>}
                  <p className="text-slate-600">Travelers: {ticketBooking.travelersCount}</p>
                </div>
                <div className="space-y-1">
                  <span className="text-[10px] font-bold uppercase text-slate-400 block">Itinerary &amp; Schedule</span>
                  <strong className="text-[#00026E] text-sm block">{ticketBooking.title}</strong>
                  {ticketBooking.subtitle && <p className="text-slate-700 font-medium">{ticketBooking.subtitle}</p>}
                  <p className="text-slate-600">{ticketBooking.origin ? `${ticketBooking.origin} → ` : ''}{ticketBooking.destination}</p>
                  <p className="text-slate-600">Dates: {ticketBooking.checkInDate}{ticketBooking.checkOutDate ? ` → ${ticketBooking.checkOutDate}` : ''}</p>
                </div>
              </div>

              {(ticketBooking.addonsSummary || ticketBooking.notes) && (
                <div className="rounded-xl border border-slate-200 p-3.5 space-y-1 text-slate-700">
                  {ticketBooking.addonsSummary && (
                    <p><strong>Add-ons:</strong> {ticketBooking.addonsSummary}</p>
                  )}
                  {ticketBooking.notes && (
                    <p><strong>Remarks &amp; Flight Timing:</strong> {ticketBooking.notes}</p>
                  )}
                </div>
              )}

              <div className="rounded-xl border border-slate-200 p-4 space-y-1.5">
                <div className="flex justify-between text-slate-600">
                  <span>Base Fare</span>
                  <span className="font-bold tabular-nums">{formatPrice(ticketBooking.baseAmount, ticketBooking.currency)}</span>
                </div>
                <div className="flex justify-between text-slate-600">
                  <span>Service &amp; Markup</span>
                  <span className="font-bold tabular-nums">{formatPrice(ticketBooking.markupAmount, ticketBooking.currency)}</span>
                </div>
                <div className="flex justify-between text-slate-600">
                  <span>Airport &amp; Gov. Taxes</span>
                  <span className="font-bold tabular-nums">{formatPrice(ticketBooking.taxAmount, ticketBooking.currency)}</span>
                </div>
                {(ticketBooking.discountAmount ?? 0) > 0 && (
                  <div className="flex justify-between text-emerald-700 font-bold">
                    <span>Promo Discount {ticketBooking.promoCode ? `(${ticketBooking.promoCode})` : ''}</span>
                    <span className="tabular-nums">-{formatPrice(ticketBooking.discountAmount ?? 0, ticketBooking.currency)}</span>
                  </div>
                )}
                <div className="border-t border-slate-200 pt-2 flex items-center justify-between">
                  <div>
                    <span className="text-slate-400 block">Supplier / Payment</span>
                    <strong className="font-mono text-[#00026E]">{ticketBooking.provider} · {ticketBooking.paymentMethod || ticketBooking.paymentStatus}</strong>
                  </div>
                  <div className="text-right">
                    <span className="text-slate-400 block">Total Billed</span>
                    <strong className="text-lg font-extrabold text-[#00026E] tabular-nums">{formatPrice(ticketBooking.totalAmount, ticketBooking.currency)}</strong>
                  </div>
                </div>
              </div>
              <p className="text-[11px] text-slate-500 border-t border-slate-100 pt-3">
                Issued by {settings.companyName || 'Maliha Travels International (MTI)'} · Hotline: {settings.supportPhone} · {settings.supportEmail}
              </p>
              <div className="flex flex-wrap justify-end gap-2 print:hidden">
                <button type="button" onClick={() => setTicketBooking(null)} className="rounded-lg border border-slate-300 px-4 py-2 font-bold cursor-pointer">Close</button>
                <button
                  type="button"
                  onClick={() =>
                    void downloadETicketPdf(ticketBooking, settings, {
                      withPrice: false,
                      forceShowUnmasked: true,
                      displayCurrency: currency,
                      exchangeRateBdt: settings.exchangeRateBdt || 120,
                    })
                  }
                  className="inline-flex items-center gap-1.5 rounded-lg border border-[#00026E] text-[#00026E] hover:bg-slate-50 px-3.5 py-2 font-bold cursor-pointer"
                >
                  <FileText className="h-3.5 w-3.5" /> PDF (Without Price)
                </button>
                <button
                  type="button"
                  onClick={() =>
                    void downloadETicketPdf(ticketBooking, settings, {
                      withPrice: true,
                      forceShowUnmasked: true,
                      displayCurrency: currency,
                      exchangeRateBdt: settings.exchangeRateBdt || 120,
                    })
                  }
                  className="inline-flex items-center gap-1.5 rounded-lg bg-[#FCCD03] hover:bg-[#eab308] text-[#00026E] px-3.5 py-2 font-extrabold cursor-pointer"
                >
                  <Download className="h-3.5 w-3.5" /> PDF (With Price)
                </button>
                <button type="button" onClick={() => window.print()} className="inline-flex items-center gap-1.5 rounded-lg bg-[#00026E] px-4 py-2 font-bold text-white cursor-pointer">
                  <Printer className="h-3.5 w-3.5" /> Print E-Ticket
                </button>
              </div>
            </div>
          </div>
        )}

        {/* MODAL: INSPECT & RESPOND INQUIRY */}
        {inspectingInquiry && (
          <div className="fixed inset-0 z-50 bg-slate-950/60 flex items-center justify-center p-4">
            <form
              onSubmit={handleSaveInquiryModal}
              className="mti-modal-enter w-full max-w-lg rounded-2xl bg-white border border-slate-200 p-6 space-y-4 text-xs shadow-2xl"
            >
              <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                <div>
                  <span className="text-[11px] font-bold uppercase text-slate-400">{inspectingInquiry.inquiryType.replace(/_/g, ' ')}</span>
                  <h3 className="text-base font-extrabold text-[#00026E]">{inspectingInquiry.name}</h3>
                </div>
                <button type="button" onClick={() => setInspectingInquiry(null)} className="text-slate-400 hover:text-slate-700 cursor-pointer">
                  <X className="h-5 w-5" />
                </button>
              </div>
              <div className="rounded-xl bg-[#F5F7FA] p-3.5 space-y-1.5">
                <p><strong>Email:</strong> {inspectingInquiry.email}</p>
                {inspectingInquiry.phone && <p><strong>Phone:</strong> {inspectingInquiry.phone}</p>}
                {inspectingInquiry.countryOrDestination && <p><strong>Destination / Country:</strong> {inspectingInquiry.countryOrDestination}</p>}
                {inspectingInquiry.preferredDate && <p><strong>Preferred Date:</strong> {inspectingInquiry.preferredDate}</p>}
                <p className="pt-1 text-slate-700 whitespace-pre-wrap"><strong>Customer Message:</strong>{'\n'}{inspectingInquiry.message || 'No message body.'}</p>
              </div>
              <div>
                <label className="block font-semibold text-slate-600 mb-1">Lead Status</label>
                <AnimatedSelectField
                  ariaLabel="Lead status"
                  showDescriptionInTrigger={false}
                  dropdownMinWidth={210}
                  value={inquiryStatusDraft}
                  onChange={(val) => setInquiryStatusDraft(val as Inquiry['status'])}
                  options={[
                    { value: 'new', label: 'New' },
                    { value: 'contacted', label: 'Contacted' },
                    { value: 'in_progress', label: 'In Progress' },
                    { value: 'resolved', label: 'Resolved' },
                  ]}
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-600 mb-1">Staff Response / Internal Handling Notes</label>
                <textarea rows={3} value={inquiryNotesDraft} onChange={(e) => setInquiryNotesDraft(e.target.value)} placeholder="Log quotation sent, visa document verification, or call notes..." className="w-full rounded border border-slate-200 px-3 py-2" />
              </div>
              <div className="flex justify-end gap-2">
                <button type="button" onClick={() => setInspectingInquiry(null)} className="rounded-lg border border-slate-300 px-4 py-2 font-bold cursor-pointer">Cancel</button>
                <button type="submit" disabled={saving} className="inline-flex items-center gap-1.5 rounded-lg bg-[#00026E] px-5 py-2 font-bold text-white cursor-pointer disabled:opacity-60">
                  {saving && <InlineSpinner size="xs" tone="gold" />}
                  <span>{saving ? 'Saving...' : 'Save Response'}</span>
                </button>
              </div>
            </form>
          </div>
        )}
      </div>
    </div>
  );
}
