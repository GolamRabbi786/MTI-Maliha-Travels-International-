import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Activity,
  Briefcase,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  CreditCard,
  Database,
  Download,
  Edit3,
  Eye,
  FileCheck2,
  Globe,
  Image as ImageIcon,
  Inbox,
  Map as MapIcon,
  Plane,
  Plus,
  Printer,
  RefreshCw,
  Search,
  Settings,
  ShieldCheck,
  Sliders,
  Star,
  Tag,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import { MTILogo } from './TopNav.tsx';
import { AirlineLogo, CountryFlag } from './AirlineLogo.tsx';
import { PaymentLogo } from './PaymentLogos.tsx';
import { PAYMENT_METHODS } from './PaymentGatewayView.tsx';
import { AirlineCombobox, FlightLocationCombobox } from './SearchControls.tsx';
import {
  IATA_AIRLINES,
  IATA_AIRPORTS,
  searchIataAirlines,
  searchIataAirportsAndAirlines,
} from '../lib/iataDirectory.ts';
import { useAuth } from '../context/AuthContext.tsx';
import {
  computeAdminMetrics,
  DEFAULT_BUSINESS_SETTINGS,
  filterAndPaginate,
  generateBookingRef,
  validateManualFlightInput,
  validatePackageInput,
  validateSettingsInput,
} from '../lib/businessLogic.ts';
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
  saveGlobalSettings,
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
  TravelPackage,
  UserProfile,
  UserRole,
  VisaCountry,
} from '../lib/types.ts';

type AdminTab =
  | 'overview'
  | 'bookings'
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
  const { isAdmin, isStaffOrAdmin, settings, refreshSettings, refreshCatalog, formatPrice } = useAuth();
  const [tab, setTab] = useState<AdminTab>('overview');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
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
  const [auditLogs, setAuditLogs] = useState<AuditLog[]>([]);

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
  const [bkPage, setBkPage] = useState(1);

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

  const loadAll = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [bks, flts, pkgs, promos, visas, inqs, revs, usrs, logs] = await Promise.all([
        fetchAllBookingsAdmin().catch(() => []),
        fetchAllManualFlightsAdmin().catch(() => []),
        fetchAllPackagesAdmin().catch(() => []),
        fetchAllPromotionsAdmin().catch(() => []),
        fetchAllVisaCountriesAdmin().catch(() => []),
        fetchAllInquiriesAdmin().catch(() => []),
        fetchAllReviewsAdmin().catch(() => []),
        fetchAllUsersAdmin().catch(() => []),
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
      setAuditLogs(logs);
      const pts: Record<string, number> = {};
      for (const u of usrs) {
        pts[u.uid] = u.loyaltyPoints ?? 120;
      }
      setPointsDrafts(pts);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load MTI admin console data.');
    } finally {
      setLoading(false);
    }
  }, [isAdmin]);

  useEffect(() => {
    if (isStaffOrAdmin) void loadAll();
  }, [isStaffOrAdmin, loadAll]);

  const metrics = useMemo(
    () => computeAdminMetrics(bookings, users, packages),
    [bookings, users, packages],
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
          b.destination,
          b.externalRef ?? '',
        ],
        filterFn: (b) =>
          (bkStatus === 'all' || b.status === bkStatus) &&
          (bkType === 'all' || b.bookingType === bkType) &&
          (bkPayStatus === 'all' || b.paymentStatus === bkPayStatus),
        page: bkPage,
        pageSize: 8,
      }),
    [bookings, bkSearch, bkStatus, bkType, bkPayStatus, bkPage],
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

  if (!isStaffOrAdmin) {
    return (
      <div className="max-w-xl mx-auto my-16 rounded-2xl bg-white border border-slate-200 p-8 text-center shadow-sm">
        <ShieldCheck className="h-12 w-12 text-rose-500 mx-auto" />
        <h2 className="text-xl font-extrabold text-[#00026E] mt-3">Admin Access Required</h2>
        <p className="text-xs text-slate-500 mt-1">
          Sign in with an authorized Maliha Travels International (MTI) admin or operations staff account to manage platform controls.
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
      setError(err instanceof Error ? err.message : 'Unable to probe live travel engines.');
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
      setError(err instanceof Error ? err.message : 'Seed failed.');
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

  const handleSaveBookingEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingBooking) return;
    setError('');
    setNotice('');
    setSaving(true);
    try {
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
        externalRef: editingBooking.externalRef ?? '',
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
      setError(err instanceof Error ? err.message : 'Failed to update booking.');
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
      setError(err instanceof Error ? err.message : 'Failed to save package.');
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
      setError(err instanceof Error ? err.message : 'Failed to save manual flight.');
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
      setError(err instanceof Error ? err.message : 'Failed to save promotion.');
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
      setError(err instanceof Error ? err.message : 'Failed to save visa country.');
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
      setError(err instanceof Error ? err.message : 'Failed to update lead.');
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
      setError(err instanceof Error ? err.message : 'Failed to save settings.');
    } finally {
      setSaving(false);
    }
  };

  const tabs: { id: AdminTab; label: string; icon: typeof Activity }[] = [
    { id: 'overview', label: 'Overview', icon: Activity },
    { id: 'bookings', label: `Bookings (${bookings.length})`, icon: Briefcase },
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
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#FCCD03] hover:bg-[#eab308] px-3.5 py-2 text-xs font-extrabold text-[#00026E] cursor-pointer disabled:opacity-60"
            >
              <Database className="h-3.5 w-3.5" /> Seed Starter Catalog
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
              <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} /> Refresh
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

        {/* TAB 1: OVERVIEW */}
        {tab === 'overview' && (
          <div className="space-y-5">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              <button
                type="button"
                onClick={() => setTab('bookings')}
                className="text-left rounded-xl bg-white border border-slate-200 hover:border-[#00026E]/40 p-5 transition-colors cursor-pointer"
              >
                <span className="text-xs font-bold text-slate-400">Gross Bookings</span>
                <p className="text-2xl font-extrabold text-[#00026E] mt-1 tabular-nums">{formatPrice(metrics.totalRevenue)}</p>
                <span className="text-[11px] text-slate-500">{metrics.totalBookings} total orders · Avg {formatPrice(metrics.avgBookingValue)}</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setBkStatus('pending');
                  setTab('bookings');
                }}
                className="text-left rounded-xl bg-white border border-slate-200 hover:border-[#00026E]/40 p-5 transition-colors cursor-pointer"
              >
                <span className="text-xs font-bold text-slate-400">Confirmed &amp; Pending</span>
                <p className="text-2xl font-extrabold text-[#00026E] mt-1 tabular-nums">{formatPrice(metrics.paidRevenue)}</p>
                <span className="text-[11px] text-slate-500">{metrics.confirmedCount} active · {metrics.pendingCount} pending review</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setInqStatus('new');
                  setTab('inquiries');
                }}
                className="text-left rounded-xl bg-white border border-slate-200 hover:border-[#00026E]/40 p-5 transition-colors cursor-pointer"
              >
                <span className="text-xs font-bold text-slate-400">Platform Markup &amp; Leads</span>
                <p className="text-2xl font-extrabold text-[#00026E] mt-1 tabular-nums">{formatPrice(metrics.markupRevenue)}</p>
                <span className="text-[11px] text-slate-500">{newLeadsCount} unread leads · {reviews.length} customer reviews</span>
              </button>
              <button
                type="button"
                onClick={() => setTab('settings')}
                className="text-left rounded-xl bg-white border border-slate-200 hover:border-[#00026E]/40 p-5 transition-colors cursor-pointer"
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
                <h2 className="text-sm font-extrabold text-[#00026E] mb-4">Revenue Breakdown by Service</h2>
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
                        <div className="w-full max-w-[44px] rounded-t-md bg-[#00026E]" style={{ height: `${hPct}%` }} />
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
                    className="rounded-lg bg-[#00026E] px-3 py-1.5 text-xs font-bold text-white cursor-pointer disabled:opacity-60"
                  >
                    {probingApis ? 'Testing...' : 'Test Live APIs'}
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
                </div>
              </div>
            </div>
          </div>
        )}

        {/* TAB 2: BOOKINGS */}
        {tab === 'bookings' && (
          <div className="rounded-xl bg-white border border-slate-200 p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-2">
                <div className="relative">
                  <Search className="h-4 w-4 text-slate-400 absolute left-3 top-2.5" />
                  <input
                    type="text"
                    value={bkSearch}
                    onChange={(e) => { setBkSearch(e.target.value); setBkPage(1); }}
                    placeholder="Search INVWE ref, PNR, traveler..."
                    className="rounded-lg border border-slate-200 pl-9 pr-3 py-1.5 text-xs"
                  />
                </div>
                <select
                  value={bkStatus}
                  onChange={(e) => { setBkStatus(e.target.value); setBkPage(1); }}
                  className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-bold"
                >
                  <option value="all">All Statuses</option>
                  <option value="pending">Pending</option>
                  <option value="confirmed">Confirmed</option>
                  <option value="checked_in">Checked In</option>
                  <option value="completed">Completed</option>
                  <option value="cancelled">Cancelled</option>
                </select>
                <select
                  value={bkType}
                  onChange={(e) => { setBkType(e.target.value); setBkPage(1); }}
                  className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-bold"
                >
                  <option value="all">All Services</option>
                  <option value="flight">Flight</option>
                  <option value="hotel">Hotel</option>
                  <option value="tour">Tour</option>
                  <option value="package">Package</option>
                  <option value="giftcard">Gift Card</option>
                </select>
                <select
                  value={bkPayStatus}
                  onChange={(e) => { setBkPayStatus(e.target.value); setBkPage(1); }}
                  className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-bold"
                >
                  <option value="all">All Payments</option>
                  <option value="unpaid">Unpaid</option>
                  <option value="paid">Paid</option>
                  <option value="refunded">Refunded</option>
                </select>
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
                    setError(err instanceof Error ? err.message : 'Failed to create booking.');
                  } finally {
                    setSaving(false);
                  }
                }}
                className="rounded-xl bg-[#F5F7FA] p-4 grid grid-cols-1 sm:grid-cols-4 gap-2.5 text-xs border border-slate-200"
              >
                <input required placeholder="Customer Name" value={newBk.customerName} onChange={(e) => setNewBk({ ...newBk, customerName: e.target.value })} className="rounded border border-slate-200 px-2.5 py-1.5 bg-white" />
                <input required type="email" placeholder="Customer Email" value={newBk.customerEmail} onChange={(e) => setNewBk({ ...newBk, customerEmail: e.target.value })} className="rounded border border-slate-200 px-2.5 py-1.5 bg-white" />
                <input placeholder="Phone (+880...)" value={newBk.customerPhone} onChange={(e) => setNewBk({ ...newBk, customerPhone: e.target.value })} className="rounded border border-slate-200 px-2.5 py-1.5 bg-white" />
                <select value={newBk.bookingType} onChange={(e) => setNewBk({ ...newBk, bookingType: e.target.value as Booking['bookingType'] })} className="rounded border border-slate-200 px-2.5 py-1.5 bg-white">
                  <option value="flight">Flight</option><option value="hotel">Hotel</option><option value="tour">Tour</option><option value="package">Package</option><option value="giftcard">Gift Card</option>
                </select>
                <input required placeholder="Booking Title" value={newBk.title} onChange={(e) => setNewBk({ ...newBk, title: e.target.value })} className="rounded border border-slate-200 px-2.5 py-1.5 bg-white sm:col-span-2" />
                <input placeholder="Origin (e.g. DAC)" value={newBk.origin} onChange={(e) => setNewBk({ ...newBk, origin: e.target.value })} className="rounded border border-slate-200 px-2.5 py-1.5 bg-white" />
                <input required placeholder="Destination" value={newBk.destination} onChange={(e) => setNewBk({ ...newBk, destination: e.target.value })} className="rounded border border-slate-200 px-2.5 py-1.5 bg-white" />
                <input required type="date" value={newBk.checkInDate} onChange={(e) => setNewBk({ ...newBk, checkInDate: e.target.value })} className="rounded border border-slate-200 px-2.5 py-1.5 bg-white" />
                <input required type="number" min={1} max={20} placeholder="Travelers" value={newBk.travelersCount} onChange={(e) => setNewBk({ ...newBk, travelersCount: Number(e.target.value) })} className="rounded border border-slate-200 px-2.5 py-1.5 bg-white" />
                <input required type="number" min={1} placeholder="USD Amount" value={newBk.baseAmount} onChange={(e) => setNewBk({ ...newBk, baseAmount: Number(e.target.value) })} className="rounded border border-slate-200 px-2.5 py-1.5 bg-white" />
                <input placeholder="Internal Notes" value={newBk.notes} onChange={(e) => setNewBk({ ...newBk, notes: e.target.value })} className="rounded border border-slate-200 px-2.5 py-1.5 bg-white" />
                <div className="sm:col-span-4 flex justify-end gap-2">
                  <button type="button" onClick={() => setShowNewBooking(false)} className="rounded border border-slate-300 px-3 py-1.5 cursor-pointer bg-white">Cancel</button>
                  <button type="submit" disabled={saving} className="rounded bg-[#00026E] text-white font-bold px-4 py-1.5 cursor-pointer">Save Booking</button>
                </div>
              </form>
            )}

            <div className="overflow-x-auto">
              <table className="w-full text-xs text-left">
                <thead className="bg-[#F5F7FA] text-slate-500">
                  <tr>
                    <th className="p-2.5">Ref / PNR</th>
                    <th className="p-2.5">Traveler</th>
                    <th className="p-2.5">Service &amp; Route</th>
                    <th className="p-2.5">Amount</th>
                    <th className="p-2.5">Status</th>
                    <th className="p-2.5">Payment</th>
                    <th className="p-2.5 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {pagedBookings.items.map((b) => (
                    <tr key={b.id}>
                      <td className="p-2.5">
                        <span className="font-mono font-bold text-[#00026E] block">{b.bookingRef}</span>
                        {b.externalRef && <span className="text-[10px] font-mono text-emerald-700">PNR: {b.externalRef}</span>}
                      </td>
                      <td className="p-2.5">
                        <p className="font-bold text-slate-900">{b.customerName}</p>
                        <p className="text-[11px] text-slate-500">{b.customerEmail}</p>
                      </td>
                      <td className="p-2.5">
                        <p className="font-semibold">{b.title}</p>
                        <p className="text-[11px] text-slate-500 uppercase">
                          {b.bookingType} · {b.origin ? `${b.origin} → ` : ''}{b.destination} · {b.paymentMethod || b.provider}
                        </p>
                      </td>
                      <td className="p-2.5 font-extrabold tabular-nums">{formatPrice(b.totalAmount, b.currency)}</td>
                      <td className="p-2.5">
                        <select
                          value={b.status}
                          onChange={(e) => void updateBookingAdmin(b.id, { status: e.target.value as BookingStatus }).then(loadAll)}
                          className="rounded border border-slate-200 px-2 py-1 font-bold"
                        >
                          <option value="pending">pending</option>
                          <option value="confirmed">confirmed</option>
                          <option value="checked_in">checked_in</option>
                          <option value="completed">completed</option>
                          <option value="cancelled">cancelled</option>
                        </select>
                      </td>
                      <td className="p-2.5">
                        <select
                          value={b.paymentStatus}
                          onChange={(e) => void updateBookingAdmin(b.id, { paymentStatus: e.target.value as Booking['paymentStatus'] }).then(loadAll)}
                          className="rounded border border-slate-200 px-2 py-1 font-bold"
                        >
                          <option value="unpaid">unpaid</option>
                          <option value="paid">paid</option>
                          <option value="refunded">refunded</option>
                        </select>
                      </td>
                      <td className="p-2.5 text-right space-x-2 whitespace-nowrap">
                        {b.paymentStatus === 'unpaid' && (
                          <button
                            type="button"
                            onClick={() => void updateBookingAdmin(b.id, { status: 'confirmed', paymentStatus: 'paid' }).then(loadAll)}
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
                        {isAdmin && (
                          <button
                            type="button"
                            onClick={() => void deleteBookingAdmin(b.id).then(loadAll)}
                            className="text-rose-600 cursor-pointer"
                            aria-label="Delete booking"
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
              <span>Showing page {pagedBookings.currentPage} of {pagedBookings.totalPages} ({pagedBookings.totalItems} total)</span>
              <div className="flex gap-1.5">
                <button type="button" disabled={pagedBookings.currentPage <= 1} onClick={() => setBkPage((p) => p - 1)} className="rounded border px-2.5 py-1 disabled:opacity-40 cursor-pointer">Prev</button>
                <button type="button" disabled={pagedBookings.currentPage >= pagedBookings.totalPages} onClick={() => setBkPage((p) => p + 1)} className="rounded border px-2.5 py-1 disabled:opacity-40 cursor-pointer">Next</button>
              </div>
            </div>
          </div>
        )}

        {/* TAB 2B: MANUAL FLIGHT INVENTORY (DOMESTIC & INTERNATIONAL, FILTER BY AIRLINE) */}
        {tab === 'flights' && (
          <div className="rounded-xl bg-white border border-slate-200 p-5 space-y-4">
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

                <select
                  value={fltAirline}
                  onChange={(e) => {
                    setFltAirline(e.target.value);
                    setFltPage(1);
                  }}
                  className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-bold"
                >
                  <option value="all">All Airlines</option>
                  {airlineOptions.map((air) => (
                    <option key={air} value={air}>{air}</option>
                  ))}
                </select>

                <select
                  value={fltCabin}
                  onChange={(e) => {
                    setFltCabin(e.target.value);
                    setFltPage(1);
                  }}
                  className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-bold"
                >
                  <option value="all">All Cabins</option>
                  <option value="ECO">Economy (ECO)</option>
                  <option value="PEC">Premium Economy (PEC)</option>
                  <option value="BUS">Business (BUS)</option>
                  <option value="FST">First Class (FST)</option>
                </select>

                <input
                  type="text"
                  value={fltSearch}
                  onChange={(e) => {
                    setFltSearch(e.target.value);
                    setFltPage(1);
                  }}
                  placeholder="Search flight #, route, city..."
                  className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs"
                />
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setShowIataExplorer((v) => !v)}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 px-3 py-2 text-xs font-bold text-[#00026E] cursor-pointer"
                >
                  <Globe className="h-3.5 w-3.5" />
                  IATA Directory ({IATA_AIRLINES.length} Airlines · {IATA_AIRPORTS.length} Airports)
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
              <div className="rounded-xl bg-[#F5F7FA] border border-slate-200 p-4 space-y-3">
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
                    <Search className="h-3.5 w-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      value={iataExplorerQuery}
                      onChange={(e) => setIataExplorerQuery(e.target.value)}
                      placeholder="Filter airline code (EK), city, country..."
                      className="w-full rounded-lg border border-slate-200 bg-white pl-8 pr-3 py-1.5 text-xs"
                    />
                  </div>
                </div>
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                  <div className="rounded-lg bg-white border border-slate-200 p-3">
                    <p className="text-[11px] font-extrabold text-[#00026E] uppercase mb-2">
                      IATA Airlines ({searchIataAirlines(iataExplorerQuery, 150).length})
                    </p>
                    <div className="max-h-56 overflow-y-auto divide-y divide-slate-100">
                      {searchIataAirlines(iataExplorerQuery, 40).map((al) => (
                        <div key={al.code} className="py-1.5 flex items-center justify-between gap-2">
                          <div className="flex items-center gap-2 min-w-0">
                            <AirlineLogo code={al.code} name={al.name} size="sm" />
                            <div className="min-w-0">
                              <p className="font-bold text-slate-800 truncate">{al.name}</p>
                              <p className="text-[10px] text-slate-500 flex items-center gap-1">
                                <CountryFlag countryCode={al.countryCode} countryName={al.country} size="sm" />
                                <span>{al.country} · ICAO {al.icao}</span>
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
                      IATA Airports ({searchIataAirportsAndAirlines(iataExplorerQuery, 150).airports.length})
                    </p>
                    <div className="max-h-56 overflow-y-auto divide-y divide-slate-100">
                      {searchIataAirportsAndAirlines(iataExplorerQuery, 40).airports.map((ap) => (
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
              <form onSubmit={handleSaveFlight} className="rounded-xl bg-[#F5F7FA] p-4 grid grid-cols-1 sm:grid-cols-4 gap-3 text-xs border border-slate-200">
                <div>
                  <label className="block font-semibold text-slate-600 mb-1">Route Scope</label>
                  <select
                    value={flightForm.flightScope}
                    onChange={(e) => setFlightForm({ ...flightForm, flightScope: e.target.value as FlightScope })}
                    className="w-full rounded border border-slate-200 px-3 py-2 bg-white font-bold"
                  >
                    <option value="domestic">Domestic Flight</option>
                    <option value="international">International Flight</option>
                  </select>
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
                        const destAp = IATA_AIRPORTS.find((a) => a.code === prev.destination);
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
                        const origAp = IATA_AIRPORTS.find((a) => a.code === prev.origin);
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
                  <select value={flightForm.cabinClass} onChange={(e) => setFlightForm({ ...flightForm, cabinClass: e.target.value })} className="w-full rounded border border-slate-200 px-3 py-2 bg-white">
                    <option value="ECO">Economy (ECO)</option>
                    <option value="PEC">Premium Economy (PEC)</option>
                    <option value="BUS">Business (BUS)</option>
                    <option value="FST">First Class (FST)</option>
                  </select>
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
                    <button type="submit" disabled={saving} className="rounded bg-[#00026E] px-4 py-1.5 font-bold text-white cursor-pointer">Save Manual Flight</button>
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
                            onClick={() => void updateManualFlightDoc(f.id, { active: !f.active }).then(() => Promise.all([loadAll(), refreshCatalog()]))}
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
                              onClick={() => void deleteManualFlightDoc(f.id).then(() => Promise.all([loadAll(), refreshCatalog()]))}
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
          <div className="rounded-xl bg-white border border-slate-200 p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap gap-2">
                <input
                  type="text"
                  value={pkgSearch}
                  onChange={(e) => { setPkgSearch(e.target.value); setPkgPage(1); }}
                  placeholder="Search tours & packages..."
                  className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs"
                />
                <select
                  value={pkgCategory}
                  onChange={(e) => { setPkgCategory(e.target.value); setPkgPage(1); }}
                  className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-bold"
                >
                  <option value="all">All Categories</option>
                  <option value="honeymoon">Honeymoon</option>
                  <option value="tour_attraction">Tour Attraction</option>
                  <option value="tour_adventure">Tour Adventure</option>
                  <option value="tour_dayout">Tour Day Out</option>
                  <option value="corporate_retreat">Corporate Retreat</option>
                  <option value="flight_bundle">Flight Bundle</option>
                  <option value="hotel_stay">Hotel Stay</option>
                </select>
                <select
                  value={pkgStatusFilter}
                  onChange={(e) => { setPkgStatusFilter(e.target.value); setPkgPage(1); }}
                  className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-bold"
                >
                  <option value="all">All Visibility</option>
                  <option value="active">Active Only</option>
                  <option value="hidden">Hidden Only</option>
                </select>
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
              <form onSubmit={handleSavePackage} className="rounded-xl bg-[#F5F7FA] p-4 grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs border border-slate-200">
                <input required placeholder="Code (e.g. CXB-3D)" value={pkgForm.code} onChange={(e) => setPkgForm({ ...pkgForm, code: e.target.value })} className="rounded border border-slate-200 px-3 py-2 bg-white uppercase" />
                <input required placeholder="Title" value={pkgForm.title} onChange={(e) => setPkgForm({ ...pkgForm, title: e.target.value })} className="rounded border border-slate-200 px-3 py-2 bg-white sm:col-span-2" />
                <select value={pkgForm.category} onChange={(e) => setPkgForm({ ...pkgForm, category: e.target.value as PackageCategory })} className="rounded border border-slate-200 px-3 py-2 bg-white">
                  <option value="honeymoon">Honeymoon</option>
                  <option value="tour_attraction">Tour Attraction</option>
                  <option value="tour_adventure">Tour Adventure</option>
                  <option value="tour_dayout">Tour Day Out</option>
                  <option value="corporate_retreat">Corporate Retreat</option>
                  <option value="flight_bundle">Flight Bundle</option>
                  <option value="hotel_stay">Hotel Stay</option>
                </select>
                <input placeholder="Origin (e.g. DAC)" value={pkgForm.origin} onChange={(e) => setPkgForm({ ...pkgForm, origin: e.target.value })} className="rounded border border-slate-200 px-3 py-2 bg-white" />
                <input required placeholder="Destination" value={pkgForm.destination} onChange={(e) => setPkgForm({ ...pkgForm, destination: e.target.value })} className="rounded border border-slate-200 px-3 py-2 bg-white" />
                <input required type="number" min={1} placeholder="Duration Days" value={pkgForm.durationDays} onChange={(e) => setPkgForm({ ...pkgForm, durationDays: Number(e.target.value) })} className="rounded border border-slate-200 px-3 py-2 bg-white" />
                <input required type="number" min={0} placeholder="USD Base Price" value={pkgForm.basePrice} onChange={(e) => setPkgForm({ ...pkgForm, basePrice: Number(e.target.value) })} className="rounded border border-slate-200 px-3 py-2 bg-white" />
                <input required type="number" min={0} placeholder="Available Slots" value={pkgForm.availableSlots} onChange={(e) => setPkgForm({ ...pkgForm, availableSlots: Number(e.target.value) })} className="rounded border border-slate-200 px-3 py-2 bg-white" />
                <input placeholder="Timing Info (e.g. 9:00 AM - 6:00 PM)" value={pkgForm.timingInfo} onChange={(e) => setPkgForm({ ...pkgForm, timingInfo: e.target.value })} className="rounded border border-slate-200 px-3 py-2 bg-white" />
                <select
                  value={PRESET_GALLERY_IMAGES.some((g) => g.url === pkgForm.imageUrl) ? pkgForm.imageUrl : ''}
                  onChange={(e) => {
                    if (e.target.value) setPkgForm({ ...pkgForm, imageUrl: e.target.value });
                  }}
                  className="rounded border border-slate-200 px-3 py-2 bg-white"
                >
                  <option value="">Choose Preset Gallery Image...</option>
                  {PRESET_GALLERY_IMAGES.map((g) => (
                    <option key={g.url} value={g.url}>{g.label}</option>
                  ))}
                </select>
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
                    <button type="submit" disabled={saving} className="rounded bg-[#00026E] px-4 py-1.5 font-bold text-white cursor-pointer">Save Tour</button>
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
                          onClick={() => void updatePackageDoc(p.id, { featured: !p.featured }).then(() => Promise.all([loadAll(), refreshCatalog()]))}
                          className={`px-2 py-0.5 rounded font-bold cursor-pointer ${p.featured ? 'bg-amber-100 text-amber-800' : 'bg-slate-100 text-slate-500'}`}
                        >
                          {p.featured ? 'Featured' : 'Standard'}
                        </button>
                      </td>
                      <td className="p-2.5">
                        <button
                          type="button"
                          onClick={() => void updatePackageDoc(p.id, { active: !p.active }).then(() => Promise.all([loadAll(), refreshCatalog()]))}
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
                          <button type="button" onClick={() => void deletePackageDoc(p.id).then(() => Promise.all([loadAll(), refreshCatalog()]))} className="text-rose-600 cursor-pointer">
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
          <div className="rounded-xl bg-white border border-slate-200 p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap gap-2">
                <input
                  type="text"
                  value={promoSearch}
                  onChange={(e) => { setPromoSearch(e.target.value); setPromoPage(1); }}
                  placeholder="Search promo code or title..."
                  className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs"
                />
                <select
                  value={promoSection}
                  onChange={(e) => { setPromoSection(e.target.value); setPromoPage(1); }}
                  className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-bold"
                >
                  <option value="all">All Sections</option>
                  <option value="hot_deal">Hot Deal</option>
                  <option value="special_offer">Special Offer</option>
                </select>
                <select
                  value={promoCategory}
                  onChange={(e) => { setPromoCategory(e.target.value); setPromoPage(1); }}
                  className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-bold"
                >
                  <option value="all">All Categories</option>
                  <option value="flight">Flight</option>
                  <option value="hotel">Hotel</option>
                  <option value="tour">Tour</option>
                  <option value="visa">Visa</option>
                  <option value="other">Other</option>
                </select>
                <select
                  value={promoVisibility}
                  onChange={(e) => { setPromoVisibility(e.target.value as 'all' | 'public' | 'secret'); setPromoPage(1); }}
                  className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-bold"
                >
                  <option value="all">All Visibility</option>
                  <option value="public">Public Storefront</option>
                  <option value="secret">Secret VIP Only</option>
                </select>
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
              <form onSubmit={handleSavePromo} className="rounded-xl bg-[#F5F7FA] p-4 grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs border border-slate-200">
                <input required placeholder="Promo Code (MTIINTL)" value={promoForm.code} onChange={(e) => setPromoForm({ ...promoForm, code: e.target.value })} className="rounded border border-slate-200 px-3 py-2 bg-white font-mono uppercase" />
                <input required placeholder="Title" value={promoForm.title} onChange={(e) => setPromoForm({ ...promoForm, title: e.target.value })} className="rounded border border-slate-200 px-3 py-2 bg-white sm:col-span-2" />
                <select value={promoForm.section} onChange={(e) => setPromoForm({ ...promoForm, section: e.target.value as Promotion['section'] })} className="rounded border border-slate-200 px-3 py-2 bg-white">
                  <option value="hot_deal">Hot Deal</option><option value="special_offer">Special Offer</option>
                </select>
                <select value={promoForm.category} onChange={(e) => setPromoForm({ ...promoForm, category: e.target.value as Promotion['category'] })} className="rounded border border-slate-200 px-3 py-2 bg-white">
                  <option value="flight">Flight</option><option value="hotel">Hotel</option><option value="tour">Tour</option><option value="visa">Visa</option><option value="other">Other</option>
                </select>
                <select value={promoForm.discountType} onChange={(e) => setPromoForm({ ...promoForm, discountType: e.target.value as Promotion['discountType'] })} className="rounded border border-slate-200 px-3 py-2 bg-white">
                  <option value="percent">Percent (%)</option><option value="flat">Flat (USD)</option>
                </select>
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
                  <button type="submit" disabled={saving} className="rounded bg-[#00026E] px-4 py-1.5 font-bold text-white cursor-pointer">Save Promo</button>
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
                          onClick={() => void updatePromotionDoc(p.id, { active: !p.active }).then(() => Promise.all([loadAll(), refreshCatalog()]))}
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
                          <button type="button" onClick={() => void deletePromotionDoc(p.id).then(() => Promise.all([loadAll(), refreshCatalog()]))} className="text-rose-600 cursor-pointer">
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
                <select
                  value={visaStatusFilter}
                  onChange={(e) => { setVisaStatusFilter(e.target.value); setVisaPage(1); }}
                  className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-bold"
                >
                  <option value="all">All Countries</option>
                  <option value="active">Active Only</option>
                  <option value="paused">Paused Only</option>
                </select>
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
                    <button type="submit" disabled={saving} className="rounded bg-[#00026E] px-4 py-1.5 font-bold text-white cursor-pointer">Save Country</button>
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
                          onClick={() => void saveVisaCountryDoc({ ...v, active: !v.active }).then(() => Promise.all([loadAll(), refreshCatalog()]))}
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
                          <button type="button" onClick={() => void deleteVisaCountryDoc(v.id).then(() => Promise.all([loadAll(), refreshCatalog()]))} className="text-rose-600 cursor-pointer">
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
              <select
                value={inqStatus}
                onChange={(e) => { setInqStatus(e.target.value); setInqPage(1); }}
                className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-bold"
              >
                <option value="all">All Leads</option>
                <option value="new">New</option>
                <option value="contacted">Contacted</option>
                <option value="in_progress">In Progress</option>
                <option value="resolved">Resolved</option>
              </select>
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
                        <select
                          value={inq.status}
                          onChange={(e) => void updateInquiryAdmin(inq.id, { status: e.target.value as Inquiry['status'] }).then(loadAll)}
                          className="rounded border border-slate-200 px-2 py-1 font-bold"
                        >
                          <option value="new">new</option>
                          <option value="contacted">contacted</option>
                          <option value="in_progress">in_progress</option>
                          <option value="resolved">resolved</option>
                        </select>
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
                          <button type="button" onClick={() => void deleteInquiryAdmin(inq.id).then(loadAll)} className="text-rose-600 cursor-pointer">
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
                <select
                  value={revStatus}
                  onChange={(e) => { setRevStatus(e.target.value); setRevPage(1); }}
                  className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-bold"
                >
                  <option value="all">All Reviews</option>
                  <option value="published">Published</option>
                  <option value="hidden">Hidden</option>
                </select>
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
                              void updateReviewStatusAdmin(r.id, r.status === 'published' ? 'hidden' : 'published').then(loadAll)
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
                            <button type="button" onClick={() => void deleteReviewDoc(r.id).then(loadAll)} className="text-rose-600 cursor-pointer">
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

        {/* TAB 8: USERS & RBAC */}
        {tab === 'users' && (
          <div className="rounded-xl bg-white border border-slate-200 p-5 space-y-4">
            <div className="flex flex-wrap gap-2">
              <input
                type="text"
                value={usrSearch}
                onChange={(e) => { setUsrSearch(e.target.value); setUsrPage(1); }}
                placeholder="Search users by name, email, role..."
                className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs"
              />
              <select
                value={usrRoleFilter}
                onChange={(e) => { setUsrRoleFilter(e.target.value); setUsrPage(1); }}
                className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-bold"
              >
                <option value="all">All Roles</option>
                <option value="customer">Customer</option>
                <option value="staff">Staff</option>
                <option value="manager">Manager</option>
                <option value="admin">Admin</option>
              </select>
              <select
                value={usrStatusFilter}
                onChange={(e) => { setUsrStatusFilter(e.target.value); setUsrPage(1); }}
                className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-bold"
              >
                <option value="all">All Statuses</option>
                <option value="active">Active</option>
                <option value="suspended">Suspended</option>
              </select>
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
                        <select
                          disabled={!isAdmin}
                          value={u.loyaltyTier || 'Bronze'}
                          onChange={(e) =>
                            void updateUserRoleAndStatusAdmin(u, { loyaltyTier: e.target.value as LoyaltyTier }).then(loadAll)
                          }
                          className="rounded border border-slate-200 px-2 py-1 font-bold"
                        >
                          <option value="Bronze">Bronze</option>
                          <option value="Silver">Silver</option>
                          <option value="Gold">Gold</option>
                          <option value="Platinum">Platinum</option>
                        </select>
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
                                }).then(() => {
                                  setNotice(`Updated loyalty points for ${u.displayName}.`);
                                  return loadAll();
                                })
                              }
                              className="rounded bg-[#00026E] px-2 py-1 text-[11px] font-bold text-white cursor-pointer"
                            >
                              Save
                            </button>
                          )}
                        </div>
                      </td>
                      <td className="p-2.5">
                        <select
                          disabled={!isAdmin}
                          value={u.role}
                          onChange={(e) =>
                            void updateUserRoleAndStatusAdmin(u, { role: e.target.value as UserRole }).then(loadAll)
                          }
                          className="rounded border border-slate-200 px-2 py-1 font-bold"
                        >
                          <option value="customer">customer</option>
                          <option value="staff">staff</option>
                          <option value="manager">manager</option>
                          <option value="admin">admin</option>
                        </select>
                      </td>
                      <td className="p-2.5">
                        <button
                          type="button"
                          disabled={!isAdmin}
                          onClick={() =>
                            void updateUserRoleAndStatusAdmin(u, {
                              accountStatus: u.accountStatus === 'active' ? 'suspended' : 'active',
                            }).then(loadAll)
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
                    <select value={settingsDraft.defaultCurrency} onChange={(e) => setSettingsDraft({ ...settingsDraft, defaultCurrency: e.target.value })} className="w-full rounded border border-slate-200 px-3 py-2">
                      <option value="BDT">BDT</option>
                      <option value="USD">USD</option>
                    </select>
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
                {isAdmin && (
                  <button
                    type="submit"
                    disabled={saving}
                    className="w-full rounded-xl bg-[#00026E] hover:bg-[#0B1D8F] py-3 text-xs font-extrabold text-white cursor-pointer disabled:opacity-60"
                  >
                    {saving ? 'Saving Controls...' : 'Save Brand, CMS, Service Toggles & Pricing'}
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

        {/* MODAL: FULL EDIT BOOKING */}
        {editingBooking && (
          <div className="fixed inset-0 z-50 bg-slate-950/60 flex items-center justify-center p-4 overflow-y-auto">
            <form
              onSubmit={handleSaveBookingEdit}
              className="w-full max-w-2xl rounded-2xl bg-white border border-slate-200 p-6 space-y-4 text-xs shadow-2xl my-8"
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
                  <label className="block font-semibold text-slate-600 mb-1">Airline / Hotel PNR Ref</label>
                  <input value={editingBooking.externalRef || ''} placeholder="e.g. MTI-PNR-9421" onChange={(e) => setEditingBooking({ ...editingBooking, externalRef: e.target.value })} className="w-full rounded border border-slate-200 px-2.5 py-1.5 font-mono" />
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
                  <input required type="date" value={editingBooking.checkInDate.slice(0, 10)} onChange={(e) => setEditingBooking({ ...editingBooking, checkInDate: e.target.value })} className="w-full rounded border border-slate-200 px-2.5 py-1.5" />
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
                  <select value={editingBooking.status} onChange={(e) => setEditingBooking({ ...editingBooking, status: e.target.value as BookingStatus })} className="w-full rounded border border-slate-200 px-2.5 py-1.5 font-bold">
                    <option value="pending">pending</option>
                    <option value="confirmed">confirmed</option>
                    <option value="checked_in">checked_in</option>
                    <option value="completed">completed</option>
                    <option value="cancelled">cancelled</option>
                  </select>
                </div>
                <div>
                  <label className="block font-semibold text-slate-600 mb-1">Payment Status</label>
                  <select value={editingBooking.paymentStatus} onChange={(e) => setEditingBooking({ ...editingBooking, paymentStatus: e.target.value as Booking['paymentStatus'] })} className="w-full rounded border border-slate-200 px-2.5 py-1.5 font-bold">
                    <option value="unpaid">unpaid</option>
                    <option value="paid">paid</option>
                    <option value="refunded">refunded</option>
                  </select>
                </div>
                <div>
                  <label className="block font-semibold text-slate-600 mb-1">Payment Method</label>
                  <input value={editingBooking.paymentMethod || ''} onChange={(e) => setEditingBooking({ ...editingBooking, paymentMethod: e.target.value })} className="w-full rounded border border-slate-200 px-2.5 py-1.5" />
                </div>
                <div className="sm:col-span-3">
                  <label className="block font-semibold text-slate-600 mb-1">Admin / Ticket Notes</label>
                  <textarea rows={2} value={editingBooking.notes || ''} onChange={(e) => setEditingBooking({ ...editingBooking, notes: e.target.value })} className="w-full rounded border border-slate-200 px-2.5 py-1.5" />
                </div>
              </div>
              <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
                <button type="button" onClick={() => setEditingBooking(null)} className="rounded-lg border border-slate-300 px-4 py-2 font-bold cursor-pointer">Cancel</button>
                <button type="submit" disabled={saving} className="rounded-lg bg-[#00026E] px-5 py-2 font-bold text-white cursor-pointer">Save Booking Changes</button>
              </div>
            </form>
          </div>
        )}

        {/* MODAL: PRINTABLE E-TICKET / INVOICE */}
        {ticketBooking && (
          <div className="fixed inset-0 z-50 bg-slate-950/60 flex items-center justify-center p-4 overflow-y-auto">
            <div className="w-full max-w-xl rounded-2xl bg-white border border-slate-200 p-6 space-y-4 text-xs shadow-2xl">
              <div className="flex items-center justify-between border-b border-slate-200 pb-4">
                <MTILogo brandShortName={settings.brandShortName || 'MTI'} />
                <div className="text-right">
                  <p className="font-mono text-sm font-extrabold text-[#00026E]">{ticketBooking.bookingRef}</p>
                  <p className="text-[11px] text-slate-500 uppercase">{ticketBooking.status} · {ticketBooking.paymentStatus}</p>
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3 bg-[#F5F7FA] rounded-xl p-4">
                <div>
                  <span className="text-[11px] text-slate-400 block">Traveler</span>
                  <strong className="text-[#00026E] text-sm">{ticketBooking.customerName}</strong>
                  <p className="text-slate-600">{ticketBooking.customerEmail}</p>
                  {ticketBooking.customerPhone && <p className="text-slate-600">{ticketBooking.customerPhone}</p>}
                </div>
                <div>
                  <span className="text-[11px] text-slate-400 block">Itinerary</span>
                  <strong className="text-[#00026E] text-sm">{ticketBooking.title}</strong>
                  <p className="text-slate-600">{ticketBooking.origin ? `${ticketBooking.origin} → ` : ''}{ticketBooking.destination}</p>
                  <p className="text-slate-600">Date: {ticketBooking.checkInDate} · {ticketBooking.travelersCount} Traveler(s)</p>
                </div>
              </div>
              <div className="border-t border-slate-100 pt-3 flex items-center justify-between">
                <div>
                  <span className="text-slate-400 block">Provider / PNR Reference</span>
                  <strong className="font-mono text-[#00026E]">{ticketBooking.externalRef || ticketBooking.provider}</strong>
                </div>
                <div className="text-right">
                  <span className="text-slate-400 block">Total Paid / Billed</span>
                  <strong className="text-lg font-extrabold text-[#00026E] tabular-nums">{formatPrice(ticketBooking.totalAmount, ticketBooking.currency)}</strong>
                </div>
              </div>
              <p className="text-[11px] text-slate-500 border-t border-slate-100 pt-3">
                Issued by {settings.companyName || 'Maliha Travels International (MTI)'} · Hotline: {settings.supportPhone} · {settings.supportEmail}
              </p>
              <div className="flex justify-end gap-2 print:hidden">
                <button type="button" onClick={() => setTicketBooking(null)} className="rounded-lg border border-slate-300 px-4 py-2 font-bold cursor-pointer">Close</button>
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
              className="w-full max-w-lg rounded-2xl bg-white border border-slate-200 p-6 space-y-4 text-xs shadow-2xl"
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
                <select value={inquiryStatusDraft} onChange={(e) => setInquiryStatusDraft(e.target.value as Inquiry['status'])} className="w-full rounded border border-slate-200 px-3 py-2 font-bold">
                  <option value="new">new</option>
                  <option value="contacted">contacted</option>
                  <option value="in_progress">in_progress</option>
                  <option value="resolved">resolved</option>
                </select>
              </div>
              <div>
                <label className="block font-semibold text-slate-600 mb-1">Staff Response / Internal Handling Notes</label>
                <textarea rows={3} value={inquiryNotesDraft} onChange={(e) => setInquiryNotesDraft(e.target.value)} placeholder="Log quotation sent, visa document verification, or call notes..." className="w-full rounded border border-slate-200 px-3 py-2" />
              </div>
              <div className="flex justify-end gap-2">
                <button type="button" onClick={() => setInspectingInquiry(null)} className="rounded-lg border border-slate-300 px-4 py-2 font-bold cursor-pointer">Cancel</button>
                <button type="submit" disabled={saving} className="rounded-lg bg-[#00026E] px-5 py-2 font-bold text-white cursor-pointer">Save Response</button>
              </div>
            </form>
          </div>
        )}
      </div>
    </div>
  );
}
