import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Activity,
  Briefcase,
  CheckCircle2,
  Download,
  Edit3,
  ExternalLink,
  Eye,
  FileCheck2,
  FileText,
  Globe2,
  Inbox,
  Map as MapIcon,
  Plane,
  Plus,
  Printer,
  RefreshCw,
  Search,
  Send,
  ShieldCheck,
  Star,
  Tag,
  Ticket,
  X,
} from 'lucide-react';
import { AirlineVerificationPanel } from './AirlineVerificationPanel.tsx';
import { AnimatedSelectField, FieldDatePicker } from './AnimatedFormControls.tsx';
import { MTILogo } from './TopNav.tsx';
import { AirlineLogo } from './AirlineLogo.tsx';
import { AviationLoader, InlineSpinner } from './BrandEmblems.tsx';
import { PaymentLogo } from './PaymentLogos.tsx';
import { AirlineCombobox, FlightLocationCombobox } from './SearchControls.tsx';
import { useAuth } from '../context/AuthContext.tsx';
import { resolveAirlineOfficialLinks } from '../lib/airlineLinks.ts';
import {
  computeAdminMetrics,
  computePaymentLedgerSummary,
  extractPaymentTransactionRef,
  filterAndPaginate,
  formatUserFacingError,
  generateBookingRef,
  resolvePaymentBrandKey,
  validateBookingInput,
  validateManualFlightInput,
  validatePackageInput,
} from '../lib/businessLogic.ts';
import { downloadETicketPdf } from '../lib/eticketPdf.ts';
import {
  ensureGlobalAirportsLoaded,
  findAirportByCode,
  getGlobalAirportsCount,
  IATA_AIRLINES,
  subscribeGlobalAirports,
} from '../lib/iataDirectory.ts';
import {
  createBookingDoc,
  createManualFlightDoc,
  createPackageDoc,
  createPromotionDoc,
  fetchAllBookingsAdmin,
  fetchAllInquiriesAdmin,
  fetchAllManualFlightsAdmin,
  fetchAllPackagesAdmin,
  fetchAllPromotionsAdmin,
  fetchAllReviewsAdmin,
  fetchAllVisaCountriesAdmin,
  saveVisaCountryDoc,
  updateBookingAdmin,
  updateInquiryAdmin,
  updateManualFlightDoc,
  updatePackageDoc,
  updatePromotionDoc,
  updateReviewStatusAdmin,
} from '../lib/firestoreService.ts';
import type {
  Booking,
  BookingStatus,
  FlightScope,
  Inquiry,
  ManualFlight,
  PackageCategory,
  Promotion,
  Review,
  TravelPackage,
  VisaCountry,
} from '../lib/types.ts';

type ManagerTab =
  | 'overview'
  | 'bookings'
  | 'flights'
  | 'packages'
  | 'promotions'
  | 'visa'
  | 'inquiries'
  | 'reviews';

const PRESET_GALLERY_IMAGES = [
  { label: 'Luxury Resort Hotel Deal', url: '/src/assets/images/promo_hotel_resort_deal_1796684998662.jpg' },
  { label: 'Boutique Hotel Suite Offer', url: '/src/assets/images/promo_boutique_hotel_stay_1796684998788.jpg' },
  { label: 'App-Exclusive Flight Promo', url: '/src/assets/images/promo_flight_mobile_deal_1796684997999.jpg' },
  { label: 'Europe Business Class Deal', url: '/src/assets/images/promo_europe_airline_offer_1796684998588.jpg' },
  { label: 'Dubai Skyline & Luxury Stay', url: '/src/assets/images/dest_dubai_hotel_1796657924950.jpg' },
  { label: 'Honeymoon Villa Escape', url: '/src/assets/images/giftcard_honeymoon_retreat_1796662527231.jpg' },
];

export function ManagerPortal() {
  const { isManager, userProfile, settings, currency, refreshCatalog, formatPrice } = useAuth();
  const [tab, setTab] = useState<ManagerTab>('overview');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');
  const [airportCount, setAirportCount] = useState(() => getGlobalAirportsCount());

  const [bookings, setBookings] = useState<Booking[]>([]);
  const [manualFlights, setManualFlights] = useState<ManualFlight[]>([]);
  const [packages, setPackages] = useState<TravelPackage[]>([]);
  const [promotions, setPromotions] = useState<Promotion[]>([]);
  const [visaList, setVisaList] = useState<VisaCountry[]>([]);
  const [inquiries, setInquiries] = useState<Inquiry[]>([]);
  const [reviews, setReviews] = useState<Review[]>([]);

  const [bkSearch, setBkSearch] = useState('');
  const [bkStatus, setBkStatus] = useState('all');
  const [bkDelivery, setBkDelivery] = useState('all');
  const [bkPayStatus, setBkPayStatus] = useState('all');
  const [bkPayChannel, setBkPayChannel] = useState('all');
  const [bkPage, setBkPage] = useState(1);

  const [fltSearch, setFltSearch] = useState('');
  const [fltScope, setFltScope] = useState<'all' | FlightScope>('all');
  const [fltPage, setFltPage] = useState(1);

  const [pkgSearch, setPkgSearch] = useState('');
  const [pkgPage, setPkgPage] = useState(1);

  const [promoSearch, setPromoSearch] = useState('');
  const [promoPage, setPromoPage] = useState(1);

  const [visaSearch, setVisaSearch] = useState('');
  const [visaPage, setVisaPage] = useState(1);

  const [inqSearch, setInqSearch] = useState('');
  const [inqStatus, setInqStatus] = useState('all');
  const [inqPage, setInqPage] = useState(1);

  const [revSearch, setRevSearch] = useState('');
  const [revPage, setRevPage] = useState(1);

  // Modals & forms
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

  const [showFlightForm, setShowFlightForm] = useState(false);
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

  const [showPkgForm, setShowPkgForm] = useState(false);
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

  const [showPromoForm, setShowPromoForm] = useState(false);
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

  const [showVisaForm, setShowVisaForm] = useState(false);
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

  const [inspectingInquiry, setInspectingInquiry] = useState<Inquiry | null>(null);
  const [inquiryStatusDraft, setInquiryStatusDraft] = useState<Inquiry['status']>('new');
  const [inquiryNotesDraft, setInquiryNotesDraft] = useState('');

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
      const [bks, flts, pkgs, promos, visas, inqs, revs] = await Promise.all([
        fetchAllBookingsAdmin().catch(() => []),
        fetchAllManualFlightsAdmin().catch(() => []),
        fetchAllPackagesAdmin().catch(() => []),
        fetchAllPromotionsAdmin().catch(() => []),
        fetchAllVisaCountriesAdmin().catch(() => []),
        fetchAllInquiriesAdmin().catch(() => []),
        fetchAllReviewsAdmin().catch(() => []),
      ]);
      setBookings(bks);
      setManualFlights(flts);
      setPackages(pkgs);
      setPromotions(promos);
      setVisaList(visas);
      setInquiries(inqs);
      setReviews(revs);
    } catch (err) {
      setError(formatUserFacingError(err, 'Failed to load Manager Operations data.'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (isManager) {
      void loadAll();
    }
  }, [isManager, loadAll]);

  const metrics = useMemo(
    () => computeAdminMetrics(bookings, [], packages),
    [bookings, packages],
  );

  const paymentSummary = useMemo(
    () => computePaymentLedgerSummary(bookings),
    [bookings],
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
          b.title,
          b.destination,
          b.reservationPnr ?? '',
          b.airlinePnr ?? '',
          b.ticketNumber ?? '',
          b.paymentMethod ?? '',
          extractPaymentTransactionRef(b.notes),
        ],
        filterFn: (b) => {
          const baseMatch =
            (bkStatus === 'all' || b.status === bkStatus) &&
            (bkDelivery === 'all' || (b.ticketDeliveryStatus ?? 'pending') === bkDelivery) &&
            (bkPayStatus === 'all' || b.paymentStatus === bkPayStatus);
          if (!baseMatch) return false;
          if (bkPayChannel === 'all') return true;
          const brand = resolvePaymentBrandKey(b.paymentMethod);
          if (bkPayChannel === 'card') {
            return ['visa', 'mastercard', 'amex', 'nexus', 'other', 'card'].includes(brand);
          }
          if (bkPayChannel === 'bank') {
            return ['npsb', 'netbanking', 'brac', 'ebl'].includes(brand);
          }
          if (bkPayChannel === 'other_mfs') {
            return ['rocket', 'upay', 'tap'].includes(brand);
          }
          return brand === bkPayChannel;
        },
        page: bkPage,
        pageSize: 8,
      }),
    [bookings, bkSearch, bkStatus, bkDelivery, bkPayStatus, bkPayChannel, bkPage],
  );

  const pagedFlights = useMemo(
    () =>
      filterAndPaginate({
        items: manualFlights,
        search: fltSearch,
        searchFields: (f) => [f.flightNumber, f.airline, f.airlineCode, f.origin, f.destination],
        filterFn: (f) => fltScope === 'all' || f.flightScope === fltScope,
        page: fltPage,
        pageSize: 8,
      }),
    [manualFlights, fltSearch, fltScope, fltPage],
  );

  const pagedPackages = useMemo(
    () =>
      filterAndPaginate({
        items: packages,
        search: pkgSearch,
        searchFields: (p) => [p.code, p.title, p.destination],
        page: pkgPage,
        pageSize: 8,
      }),
    [packages, pkgSearch, pkgPage],
  );

  const pagedPromotions = useMemo(
    () =>
      filterAndPaginate({
        items: promotions,
        search: promoSearch,
        searchFields: (p) => [p.code, p.title],
        page: promoPage,
        pageSize: 8,
      }),
    [promotions, promoSearch, promoPage],
  );

  const pagedVisa = useMemo(
    () =>
      filterAndPaginate({
        items: visaList,
        search: visaSearch,
        searchFields: (v) => [v.countryCode, v.countryName, v.visaType],
        page: visaPage,
        pageSize: 8,
      }),
    [visaList, visaSearch, visaPage],
  );

  const pagedInquiries = useMemo(
    () =>
      filterAndPaginate({
        items: inquiries,
        search: inqSearch,
        searchFields: (i) => [i.name, i.email, i.countryOrDestination ?? '', i.message ?? ''],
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
        searchFields: (r) => [r.authorName, r.targetTitle, r.comment],
        page: revPage,
        pageSize: 8,
      }),
    [reviews, revSearch, revPage],
  );

  if (!isManager) {
    return (
      <div className="max-w-xl mx-auto my-16 rounded-2xl bg-white border border-slate-200 p-8 text-center shadow-sm mti-modal-enter">
        <ShieldCheck className="h-12 w-12 text-rose-500 mx-auto" />
        <h2 className="text-xl font-extrabold text-[#00026E] mt-3">Manager Access Required</h2>
        <p className="text-xs text-slate-500 mt-1.5 leading-relaxed">
          Manager accounts are created exclusively by an Administrator. Sign in with an Admin-approved Manager account to access operations inventory, pricing catalogs, and bookings oversight.
        </p>
      </div>
    );
  }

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
      setDeliveringBooking(null);
      await loadAll();
      setNotice('Ticket & PNR credentials saved and delivered.');
    } catch (err) {
      setError(formatUserFacingError(err, 'Failed to deliver ticket.'));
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
      const deliverySts = editingBooking.ticketDeliveryStatus ?? 'pending';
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
        ticketNumber: (editingBooking.ticketNumber ?? '').trim(),
        ticketDeliveryStatus: deliverySts,
        ticketDeliveredAt:
          deliverySts === 'delivered' || deliverySts === 'issued'
            ? editingBooking.ticketDeliveredAt || new Date().toISOString()
            : editingBooking.ticketDeliveredAt ?? '',
        airlineManageUrl: (editingBooking.airlineManageUrl ?? '').trim(),
        airlineTicketUrl: (editingBooking.airlineTicketUrl ?? '').trim(),
        paymentMethod: (editingBooking.paymentMethod ?? '').trim(),
        promoCode: (editingBooking.promoCode ?? '').trim().toUpperCase(),
        status: editingBooking.status,
        paymentStatus: editingBooking.paymentStatus,
        notes: editingBooking.notes ?? '',
      });
      setEditingBooking(null);
      await loadAll();
      setNotice('Booking updated.');
    } catch (err) {
      setError(formatUserFacingError(err, 'Failed to update booking.'));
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
      setNotice(`Flight ${payload.flightNumber} saved.`);
    } catch (err) {
      setError(formatUserFacingError(err, 'Failed to save flight schedule.'));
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
      const common = {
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
        await updatePackageDoc(pkgForm.id, common);
      } else {
        await createPackageDoc({ ...common, code: pkgForm.code });
      }
      setShowPkgForm(false);
      await Promise.all([loadAll(), refreshCatalog()]);
      setNotice('Tour/Package saved.');
    } catch (err) {
      setError(formatUserFacingError(err, 'Failed to save package.'));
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
      setNotice('Deal / Coupon saved.');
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
      setNotice('Visa country updated.');
    } catch (err) {
      setError(formatUserFacingError(err, 'Failed to save visa entry.'));
    } finally {
      setSaving(false);
    }
  };

  const handleSaveInquiry = async (e: React.FormEvent) => {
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
      setNotice('Inquiry response saved.');
    } catch (err) {
      setError(formatUserFacingError(err, 'Failed to save inquiry update.'));
    } finally {
      setSaving(false);
    }
  };

  const handleDownloadPdf = async (booking: Booking, withPrice: boolean) => {
    try {
      await downloadETicketPdf(booking, settings, {
        withPrice,
        forceShowUnmasked: true,
        displayCurrency: currency,
        exchangeRateBdt: settings.exchangeRateBdt || 120,
      });
    } catch (err) {
      setError(formatUserFacingError(err, 'Failed to generate E-Ticket PDF.'));
    }
  };

  const tabs: { id: ManagerTab; label: string; icon: typeof Activity }[] = [
    { id: 'overview', label: 'Overview', icon: Activity },
    { id: 'bookings', label: `Bookings (${bookings.length})`, icon: Briefcase },
    { id: 'flights', label: `Flight Inventory (${manualFlights.length})`, icon: Plane },
    { id: 'packages', label: `Tours & Packages (${packages.length})`, icon: MapIcon },
    { id: 'promotions', label: `Deals & Coupons (${promotions.length})`, icon: Tag },
    { id: 'visa', label: `Visa Directory (${visaList.length})`, icon: FileCheck2 },
    { id: 'inquiries', label: `Inquiries (${inquiries.length})`, icon: Inbox },
    { id: 'reviews', label: `Reviews (${reviews.length})`, icon: Star },
  ];

  const pendingTicketCount = bookings.filter(
    (b) => (b.ticketDeliveryStatus ?? 'pending') === 'pending' && b.status !== 'cancelled',
  ).length;

  return (
    <div className="bg-[#F5F7FA] min-h-screen py-6">
      <div className="max-w-[1280px] mx-auto px-4 sm:px-6 space-y-5">
        <div className="rounded-2xl bg-[#00026E] text-white p-5 sm:p-6 flex flex-wrap items-center justify-between gap-4 shadow-sm">
          <div className="flex items-center gap-4">
            <MTILogo light compact brandShortName={settings.brandShortName || 'MTI'} />
            <div className="border-l border-white/20 pl-4">
              <span className="text-[11px] font-bold uppercase tracking-wider text-[#FCCD03] block">
                Operations Manager Portal · {userProfile?.displayName || 'Manager'}
              </span>
              <h1 className="text-lg sm:text-2xl font-extrabold mt-0.5">
                Inventory, Pricing &amp; Booking Fulfillment
              </h1>
            </div>
          </div>
          <button
            type="button"
            onClick={() => void loadAll()}
            className="inline-flex items-center gap-1.5 rounded-lg bg-white/15 hover:bg-white/25 px-3.5 py-2 text-xs font-bold text-white cursor-pointer"
          >
            {loading ? <InlineSpinner size="xs" tone="gold" /> : <RefreshCw className="h-3.5 w-3.5" />}
            <span>{loading ? 'Syncing...' : 'Refresh'}</span>
          </button>
        </div>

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
            <button type="button" onClick={() => setNotice('')} className="text-emerald-700 cursor-pointer">
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        )}
        {error && (
          <div className="rounded-xl bg-rose-50 border border-rose-200 px-4 py-2.5 text-xs text-rose-800 flex items-center justify-between gap-2">
            <span>{error}</span>
            <button type="button" onClick={() => setError('')} className="text-rose-700 cursor-pointer">
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        )}

        {loading && bookings.length === 0 && (
          <AviationLoader
            title="Loading Operations Manager Portal"
            subtitle="Syncing bookings, schedules, packages, visas, and traveler queues."
          />
        )}

        {tab === 'overview' && (
          <div className="mti-panel-enter space-y-5">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              <div className="mti-feature-card mti-stagger-1 rounded-xl bg-white border border-slate-200 p-4">
                <p className="text-[11px] font-bold uppercase text-slate-400">Paid Revenue</p>
                <p className="text-2xl font-extrabold text-emerald-700 mt-1 tabular-nums">
                  {formatPrice(paymentSummary.paidRevenue, 'USD')}
                </p>
                <p className="text-[11px] text-slate-400 mt-1">
                  {paymentSummary.paidCount} settled · {paymentSummary.unpaidCount} due ({formatPrice(paymentSummary.unpaidDue, 'USD')})
                </p>
              </div>
              <div className="mti-feature-card mti-stagger-2 rounded-xl bg-white border border-slate-200 p-4">
                <p className="text-[11px] font-bold uppercase text-slate-400">Pending PNR Tickets</p>
                <p className="text-2xl font-extrabold text-amber-600 mt-1 tabular-nums">{pendingTicketCount}</p>
                <p className="text-[11px] text-slate-400 mt-1">Awaiting PNR issuance &amp; PDF delivery</p>
              </div>
              <div className="mti-feature-card mti-stagger-3 rounded-xl bg-white border border-slate-200 p-4">
                <p className="text-[11px] font-bold uppercase text-slate-400">Active Flight Routes</p>
                <p className="text-2xl font-extrabold text-[#00026E] mt-1 tabular-nums">
                  {manualFlights.filter((f) => f.active).length}
                </p>
                <p className="text-[11px] text-slate-400 mt-1">{IATA_AIRLINES.length} Airlines · {airportCount.toLocaleString()} Airports</p>
              </div>
              <div className="mti-feature-card mti-stagger-4 rounded-xl bg-white border border-slate-200 p-4">
                <p className="text-[11px] font-bold uppercase text-slate-400">Active Tours &amp; Visas</p>
                <p className="text-2xl font-extrabold text-[#00026E] mt-1 tabular-nums">
                  {packages.filter((p) => p.active).length} / {visaList.filter((v) => v.active).length}
                </p>
                <p className="text-[11px] text-slate-400 mt-1">Promo discounts: {formatPrice(paymentSummary.totalDiscountsSaved, 'USD')}</p>
              </div>
            </div>

            <div className="rounded-xl bg-white border border-slate-200 p-5 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="text-sm font-extrabold text-[#00026E]">Operations Payment &amp; Settlement Snapshot</h2>
                  <p className="text-xs text-slate-500">Live payment channel breakdown across customer orders.</p>
                </div>
                {paymentSummary.unpaidCount > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      setBkPayStatus('unpaid');
                      setBkPage(1);
                      setTab('bookings');
                    }}
                    className="rounded-lg bg-amber-100 hover:bg-amber-200 text-amber-900 px-3 py-1.5 text-xs font-extrabold cursor-pointer"
                  >
                    Review {paymentSummary.unpaidCount} Unpaid Booking{paymentSummary.unpaidCount === 1 ? '' : 's'}
                  </button>
                )}
              </div>
              {paymentSummary.channelBreakdown.length === 0 ? (
                <p className="text-xs text-slate-500">No payment channel records yet.</p>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                  {paymentSummary.channelBreakdown.map((ch) => {
                    const sharePct = paymentSummary.paidRevenue > 0
                      ? Math.min(100, Math.max(8, Math.round((ch.amount / paymentSummary.paidRevenue) * 100)))
                      : 12;
                    return (
                      <div key={ch.channel} className="rounded-xl bg-[#F5F7FA] border border-slate-200 p-3 space-y-2">
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-2 min-w-0">
                            <PaymentLogo id={ch.brandKey} size="sm" />
                            <div className="min-w-0">
                              <strong className="text-xs font-extrabold text-[#00026E] block truncate">{ch.channel}</strong>
                              <span className="text-[10px] text-slate-500">{ch.count} order{ch.count === 1 ? '' : 's'}</span>
                            </div>
                          </div>
                          <span className="text-xs font-extrabold text-[#00026E] tabular-nums">{formatPrice(ch.amount, 'USD')}</span>
                        </div>
                        <div className="h-1.5 w-full rounded-full bg-slate-200 overflow-hidden">
                          <div className="mti-step-fill h-full rounded-full bg-[#00026E]" style={{ width: `${sharePct}%` }} />
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        )}

        {tab === 'bookings' && (
          <div className="mti-panel-enter rounded-xl bg-white border border-slate-200 p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap gap-2">
                <div className="relative">
                  <Search className="h-3.5 w-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={bkSearch}
                    onChange={(e) => {
                      setBkSearch(e.target.value);
                      setBkPage(1);
                    }}
                    placeholder="Search ref, traveler, PNR, TrxID..."
                    className="mti-search-box rounded-lg border border-slate-200 pl-8 pr-3 py-1.5 text-xs w-60"
                  />
                </div>
                <AnimatedSelectField
                  ariaLabel="Filter bookings by status"
                  size="sm"
                  showDescriptionInTrigger={false}
                  className="w-[150px]"
                  dropdownMinWidth={180}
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
                  ariaLabel="Filter bookings by ticket delivery state"
                  size="sm"
                  showDescriptionInTrigger={false}
                  className="w-[175px]"
                  dropdownMinWidth={205}
                  value={bkDelivery}
                  onChange={(val) => { setBkDelivery(val); setBkPage(1); }}
                  options={[
                    { value: 'all', label: 'All Ticket States' },
                    { value: 'pending', label: 'Pending Issuance' },
                    { value: 'issued', label: 'PNR Issued' },
                    { value: 'delivered', label: 'Delivered' },
                  ]}
                />
                <AnimatedSelectField
                  ariaLabel="Filter bookings by payment status"
                  size="sm"
                  showDescriptionInTrigger={false}
                  className="w-[150px]"
                  dropdownMinWidth={180}
                  value={bkPayStatus}
                  onChange={(val) => { setBkPayStatus(val); setBkPage(1); }}
                  options={[
                    { value: 'all', label: 'All Payments' },
                    { value: 'paid', label: 'Paid' },
                    { value: 'unpaid', label: 'Unpaid' },
                    { value: 'refunded', label: 'Refunded' },
                  ]}
                />
                <AnimatedSelectField
                  ariaLabel="Filter bookings by payment channel"
                  size="sm"
                  showDescriptionInTrigger={false}
                  className="w-[155px]"
                  dropdownMinWidth={185}
                  value={bkPayChannel}
                  onChange={(val) => { setBkPayChannel(val); setBkPage(1); }}
                  options={[
                    { value: 'all', label: 'All Gateways' },
                    { value: 'card', label: 'Cards' },
                    { value: 'bkash', label: 'bKash' },
                    { value: 'nagad', label: 'Nagad' },
                    { value: 'other_mfs', label: 'Other MFS' },
                    { value: 'bank', label: 'Bank / NPSB' },
                    { value: 'emi', label: '0% EMI' },
                  ]}
                />
              </div>
              <button
                type="button"
                onClick={() => setShowNewBooking((v) => !v)}
                className="inline-flex items-center gap-1 rounded-lg bg-[#FCCD03] px-3.5 py-2 text-xs font-extrabold text-[#00026E] cursor-pointer"
              >
                <Plus className="h-3.5 w-3.5" /> New Desk Booking
              </button>
            </div>

            {showNewBooking && (
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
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
                      userId: userProfile?.uid || 'manager_desk',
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
                      provider: 'MTI Manager Desk',
                      status: 'confirmed',
                      paymentStatus: 'paid',
                      notes: newBk.notes,
                    });
                    setShowNewBooking(false);
                    await loadAll();
                    setNotice('Desk booking created.');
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
                  ariaLabel="New booking service type"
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
                <input placeholder="Origin (DAC)" value={newBk.origin} onChange={(e) => setNewBk({ ...newBk, origin: e.target.value })} className="rounded border border-slate-200 px-2.5 py-1.5 bg-white" />
                <input required placeholder="Destination" value={newBk.destination} onChange={(e) => setNewBk({ ...newBk, destination: e.target.value })} className="rounded border border-slate-200 px-2.5 py-1.5 bg-white" />
                <FieldDatePicker
                  variant="travel"
                  required
                  value={newBk.checkInDate}
                  onChange={(iso) => setNewBk({ ...newBk, checkInDate: iso })}
                  placeholder="Travel / Check-in"
                  ariaLabel="Travel or check-in date"
                />
                <input required type="number" min={1} max={20} value={newBk.travelersCount} onChange={(e) => setNewBk({ ...newBk, travelersCount: Number(e.target.value) })} className="rounded border border-slate-200 px-2.5 py-1.5 bg-white" />
                <input required type="number" min={1} value={newBk.baseAmount} onChange={(e) => setNewBk({ ...newBk, baseAmount: Number(e.target.value) })} className="rounded border border-slate-200 px-2.5 py-1.5 bg-white" />
                <input placeholder="Notes" value={newBk.notes} onChange={(e) => setNewBk({ ...newBk, notes: e.target.value })} className="rounded border border-slate-200 px-2.5 py-1.5 bg-white" />
                <div className="sm:col-span-4 flex justify-end gap-2">
                  <button type="button" onClick={() => setShowNewBooking(false)} className="rounded border border-slate-300 px-3 py-1.5 bg-white cursor-pointer">Cancel</button>
                  <button type="submit" disabled={saving} className="rounded bg-[#00026E] text-white font-bold px-4 py-1.5 cursor-pointer disabled:opacity-60">Save</button>
                </div>
              </form>
            )}

            <div className="overflow-x-auto">
              <table className="w-full text-xs text-left">
                <thead className="bg-[#F5F7FA] text-slate-500">
                  <tr>
                    <th className="p-2.5">Ref &amp; PNR</th>
                    <th className="p-2.5">Traveler</th>
                    <th className="p-2.5">Itinerary</th>
                    <th className="p-2.5">Total</th>
                    <th className="p-2.5">Status / Pay</th>
                    <th className="p-2.5 text-right">Actions &amp; PDF</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {pagedBookings.items.map((b) => {
                    const deliveryState = b.ticketDeliveryStatus ?? 'pending';
                    return (
                      <tr key={b.id}>
                        <td className="p-2.5 align-top">
                          <span className="font-mono font-bold text-[#00026E] block">{b.bookingRef}</span>
                          {b.reservationPnr && <span className="block text-[10px] font-mono text-indigo-700">Res: {b.reservationPnr}</span>}
                          {b.airlinePnr && <span className="block text-[10px] font-mono text-blue-700">Air: {b.airlinePnr}</span>}
                          {b.ticketNumber && <span className="block text-[10px] font-mono text-emerald-700">TKT: {b.ticketNumber}</span>}
                          <span className={`inline-block mt-1 px-1.5 py-0.5 rounded text-[9px] font-extrabold uppercase ${
                            deliveryState === 'delivered' ? 'bg-emerald-100 text-emerald-800' : deliveryState === 'issued' ? 'bg-blue-100 text-blue-800' : 'bg-amber-100 text-amber-800'
                          }`}>
                            {deliveryState}
                          </span>
                          {(b.airlineManageUrl || b.airlineTicketUrl) && (
                            <span className="inline-block ml-1 mt-1 px-1.5 py-0.5 rounded bg-indigo-50 text-indigo-700 text-[9px] font-extrabold uppercase">
                              Carrier Linked
                            </span>
                          )}
                        </td>
                        <td className="p-2.5 align-top">
                          <p className="font-bold">{b.customerName}</p>
                          <p className="text-[11px] text-slate-500">{b.customerEmail}</p>
                        </td>
                        <td className="p-2.5 align-top max-w-xs">
                          <p className="font-semibold text-[#00026E]">{b.title}</p>
                          <p className="text-[10px] text-slate-500 uppercase">
                            {b.origin ? `${b.origin} → ` : ''}{b.destination} · {b.checkInDate}
                          </p>
                        </td>
                        <td className="p-2.5 font-extrabold tabular-nums align-top">{formatPrice(b.totalAmount, b.currency)}</td>
                        <td className="p-2.5 align-top space-y-1">
                          <p className="font-bold uppercase text-[11px]">{b.status}</p>
                          <span
                            className={`inline-block px-1.5 py-0.5 rounded text-[10px] font-bold uppercase ${
                              b.paymentStatus === 'paid'
                                ? 'bg-emerald-100 text-emerald-800'
                                : b.paymentStatus === 'refunded'
                                  ? 'bg-rose-100 text-rose-800'
                                  : 'bg-amber-100 text-amber-800'
                            }`}
                          >
                            {b.paymentStatus}
                          </span>
                          <div className="pt-0.5">
                            <PaymentLogo id={resolvePaymentBrandKey(b.paymentMethod)} size="sm" />
                          </div>
                          {b.paymentMethod && (
                            <p className="text-[10px] font-semibold text-slate-600 max-w-[140px] truncate" title={b.paymentMethod}>
                              {b.paymentMethod}
                            </p>
                          )}
                          {extractPaymentTransactionRef(b.notes) && (
                            <p className="text-[10px] font-mono font-bold text-emerald-700">
                              {extractPaymentTransactionRef(b.notes)}
                            </p>
                          )}
                        </td>
                        <td className="p-2.5 text-right whitespace-nowrap align-top space-x-1.5">
                          <button type="button" onClick={() => openDeliveryModal(b)} className="rounded bg-[#00026E] text-white px-2 py-1 font-bold cursor-pointer inline-flex items-center gap-1">
                            <Send className="h-3 w-3" /> PNR
                          </button>
                          {b.paymentStatus === 'unpaid' && (
                            <button
                              type="button"
                              onClick={() =>
                                void updateBookingAdmin(b.id, {
                                  paymentStatus: 'paid',
                                  status: b.status === 'pending' ? 'confirmed' : b.status,
                                })
                                  .then(() => {
                                    setNotice(`Marked ${b.bookingRef} as Paid.`);
                                    return loadAll();
                                  })
                                  .catch((err) => setError(formatUserFacingError(err, 'Failed to mark paid.')))
                              }
                              className="rounded bg-emerald-600 hover:bg-emerald-700 text-white px-2 py-1 text-[10px] font-bold cursor-pointer"
                            >
                              Mark Paid
                            </button>
                          )}
                          <button type="button" onClick={() => setEditingBooking({ ...b })} className="text-blue-700 font-bold hover:underline cursor-pointer inline-flex items-center gap-0.5">
                            <Edit3 className="h-3 w-3" /> Edit
                          </button>
                          <button type="button" onClick={() => setTicketBooking(b)} className="text-slate-700 font-bold hover:underline cursor-pointer inline-flex items-center gap-0.5">
                            <Printer className="h-3 w-3" /> View
                          </button>
                          <button type="button" onClick={() => void handleDownloadPdf(b, true)} className="rounded bg-[#FCCD03]/30 px-2 py-1 text-[10px] font-bold text-[#00026E] cursor-pointer">
                            PDF Price
                          </button>
                          <button type="button" onClick={() => void handleDownloadPdf(b, false)} className="rounded border border-slate-200 px-2 py-1 text-[10px] font-bold text-slate-600 cursor-pointer">
                            PDF No-Price
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            <div className="flex items-center justify-between text-xs text-slate-500">
              <span>Page {pagedBookings.currentPage} of {pagedBookings.totalPages}</span>
              <div className="flex gap-1.5">
                <button type="button" disabled={pagedBookings.currentPage <= 1} onClick={() => setBkPage((p) => p - 1)} className="rounded border px-2.5 py-1 disabled:opacity-40 cursor-pointer">Prev</button>
                <button type="button" disabled={pagedBookings.currentPage >= pagedBookings.totalPages} onClick={() => setBkPage((p) => p + 1)} className="rounded border px-2.5 py-1 disabled:opacity-40 cursor-pointer">Next</button>
              </div>
            </div>
          </div>
        )}

        {tab === 'flights' && (
          <div className="mti-panel-enter rounded-xl bg-white border border-slate-200 p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap gap-2">
                <div className="inline-flex rounded-lg bg-[#F5F7FA] p-1 border border-slate-200">
                  {(['all', 'domestic', 'international'] as const).map((sc) => (
                    <button key={sc} type="button" onClick={() => { setFltScope(sc); setFltPage(1); }} className={`px-3 py-1 rounded-md text-xs font-bold cursor-pointer uppercase ${fltScope === sc ? 'bg-[#00026E] text-white' : 'text-slate-600'}`}>
                      {sc}
                    </button>
                  ))}
                </div>
                <input type="text" value={fltSearch} onChange={(e) => { setFltSearch(e.target.value); setFltPage(1); }} placeholder="Search flight #, route..." className="mti-search-box rounded-lg border border-slate-200 px-3 py-1.5 text-xs" />
              </div>
              <button
                type="button"
                onClick={() => {
                  setFlightForm({
                    id: '',
                    flightScope: 'domestic',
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
                  setShowFlightForm(true);
                }}
                className="inline-flex items-center gap-1 rounded-lg bg-[#FCCD03] px-3.5 py-2 text-xs font-extrabold text-[#00026E] cursor-pointer"
              >
                <Plus className="h-3.5 w-3.5" /> Add Manual Flight
              </button>
            </div>

            {showFlightForm && (
              <form onSubmit={handleSaveFlight} className="mti-panel-enter rounded-xl bg-[#F5F7FA] p-4 grid grid-cols-1 sm:grid-cols-4 gap-3 text-xs border border-slate-200">
                <div>
                  <label className="block font-semibold text-slate-600 mb-1">Route Scope</label>
                  <AnimatedSelectField
                    ariaLabel="Flight route scope"
                    showDescriptionInTrigger={false}
                    dropdownMinWidth={200}
                    value={flightForm.flightScope}
                    onChange={(val) => setFlightForm({ ...flightForm, flightScope: val as FlightScope })}
                    options={[
                      { value: 'domestic', label: 'Domestic Flight' },
                      { value: 'international', label: 'International Flight' },
                    ]}
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="block font-semibold text-slate-600 mb-1">IATA Airline</label>
                  <AirlineCombobox
                    airlineCode={flightForm.airlineCode}
                    airlineName={flightForm.airline}
                    onSelect={(al) => setFlightForm((prev) => ({ ...prev, airline: al.name, airlineCode: al.code, flightNumber: prev.flightNumber || `${al.code}-` }))}
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-600 mb-1">Flight Number</label>
                  <input required value={flightForm.flightNumber} onChange={(e) => setFlightForm({ ...flightForm, flightNumber: e.target.value.toUpperCase() })} className="w-full rounded border border-slate-200 px-3 py-2 bg-white font-mono uppercase" />
                </div>
                <div className="sm:col-span-2">
                  <label className="block font-semibold text-slate-600 mb-1">Origin Airport</label>
                  <FlightLocationCombobox
                    value={flightForm.origin}
                    excludeCode={flightForm.destination}
                    variant="compact"
                    onChange={(code, ap) => setFlightForm((prev) => {
                      const destAp = findAirportByCode(prev.destination);
                      const bothBd = ap?.countryCode === 'BD' && destAp?.countryCode === 'BD';
                      return { ...prev, origin: code, originCity: ap?.city || prev.originCity, originAirport: ap?.name || prev.originAirport, flightScope: bothBd ? 'domestic' : 'international' };
                    })}
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="block font-semibold text-slate-600 mb-1">Destination Airport</label>
                  <FlightLocationCombobox
                    value={flightForm.destination}
                    excludeCode={flightForm.origin}
                    variant="compact"
                    onChange={(code, ap) => setFlightForm((prev) => {
                      const origAp = findAirportByCode(prev.origin);
                      const bothBd = origAp?.countryCode === 'BD' && ap?.countryCode === 'BD';
                      return { ...prev, destination: code, destinationCity: ap?.city || prev.destinationCity, destinationAirport: ap?.name || prev.destinationAirport, flightScope: bothBd ? 'domestic' : 'international' };
                    })}
                  />
                </div>
                <input required placeholder="Dep 09:30" value={flightForm.departureTime} onChange={(e) => setFlightForm({ ...flightForm, departureTime: e.target.value })} className="rounded border border-slate-200 px-3 py-2 bg-white font-mono" />
                <input required placeholder="Arr 10:35" value={flightForm.arrivalTime} onChange={(e) => setFlightForm({ ...flightForm, arrivalTime: e.target.value })} className="rounded border border-slate-200 px-3 py-2 bg-white font-mono" />
                <input required type="number" min={20} placeholder="Duration mins" value={flightForm.durationMinutes} onChange={(e) => setFlightForm({ ...flightForm, durationMinutes: Number(e.target.value) })} className="rounded border border-slate-200 px-3 py-2 bg-white" />
                <input required type="number" min={5} step="0.5" placeholder="Base USD" value={flightForm.basePrice} onChange={(e) => setFlightForm({ ...flightForm, basePrice: Number(e.target.value) })} className="rounded border border-slate-200 px-3 py-2 bg-white" />
                <div className="sm:col-span-4 flex justify-end gap-2">
                  <button type="button" onClick={() => setShowFlightForm(false)} className="rounded border border-slate-300 bg-white px-3 py-1.5 cursor-pointer">Cancel</button>
                  <button type="submit" disabled={saving} className="rounded bg-[#00026E] px-4 py-1.5 font-bold text-white cursor-pointer disabled:opacity-60">Save Flight</button>
                </div>
              </form>
            )}

            <div className="overflow-x-auto">
              <table className="w-full text-xs text-left">
                <thead className="bg-[#F5F7FA] text-slate-500">
                  <tr>
                    <th className="p-2.5">Airline &amp; Flight #</th>
                    <th className="p-2.5">Route</th>
                    <th className="p-2.5">Schedule</th>
                    <th className="p-2.5">Fare</th>
                    <th className="p-2.5">Status</th>
                    <th className="p-2.5 text-right">Edit</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {pagedFlights.items.map((f) => (
                    <tr key={f.id}>
                      <td className="p-2.5 flex items-center gap-2">
                        <AirlineLogo code={f.airlineCode} name={f.airline} size="sm" />
                        <div>
                          <p className="font-bold text-[#00026E]">{f.flightNumber}</p>
                          <p className="text-[11px] text-slate-500">{f.airline}</p>
                        </div>
                      </td>
                      <td className="p-2.5 font-mono font-bold">{f.origin} → {f.destination}</td>
                      <td className="p-2.5 font-mono">{f.departureTime} - {f.arrivalTime}</td>
                      <td className="p-2.5 font-extrabold">{formatPrice(f.basePrice, f.currency)}</td>
                      <td className="p-2.5">
                        <span className={`px-2 py-0.5 rounded font-bold ${f.active ? 'bg-emerald-100 text-emerald-800' : 'bg-slate-200 text-slate-600'}`}>
                          {f.active ? 'Active' : 'Paused'}
                        </span>
                      </td>
                      <td className="p-2.5 text-right">
                        <button
                          type="button"
                          onClick={() => {
                            setFlightForm({
                              id: f.id,
                              flightScope: f.flightScope,
                              airline: f.airline,
                              airlineCode: f.airlineCode,
                              flightNumber: f.flightNumber,
                              aircraft: f.aircraft || 'Boeing 737-800',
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
                              baggageAllowance: f.baggageAllowance || '20kg Checked',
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
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {tab === 'packages' && (
          <div className="mti-panel-enter rounded-xl bg-white border border-slate-200 p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <input type="text" value={pkgSearch} onChange={(e) => { setPkgSearch(e.target.value); setPkgPage(1); }} placeholder="Search packages..." className="mti-search-box rounded-lg border border-slate-200 px-3 py-1.5 text-xs" />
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
                <input required disabled={Boolean(pkgForm.id)} placeholder="Code (MTI-PKG-01)" value={pkgForm.code} onChange={(e) => setPkgForm({ ...pkgForm, code: e.target.value })} className="rounded border border-slate-200 px-3 py-2 bg-white font-mono uppercase disabled:bg-slate-100" />
                <input required placeholder="Package Title" value={pkgForm.title} onChange={(e) => setPkgForm({ ...pkgForm, title: e.target.value })} className="rounded border border-slate-200 px-3 py-2 bg-white sm:col-span-2" />
                <AnimatedSelectField
                  ariaLabel="Package category"
                  showDescriptionInTrigger={false}
                  dropdownMinWidth={210}
                  value={pkgForm.category}
                  onChange={(val) => setPkgForm({ ...pkgForm, category: val as PackageCategory })}
                  options={[
                    { value: 'tour_dayout', label: 'Day-out Tour' },
                    { value: 'tour_adventure', label: 'Adventure Tour' },
                    { value: 'tour_attraction', label: 'Attraction' },
                    { value: 'honeymoon', label: 'Honeymoon' },
                    { value: 'hotel_stay', label: 'Hotel Stay' },
                    { value: 'flight_bundle', label: 'Flight Bundle' },
                    { value: 'corporate_retreat', label: 'Corporate' },
                    { value: 'visa_concierge', label: 'Visa Concierge' },
                  ]}
                />
                <input required placeholder="Destination" value={pkgForm.destination} onChange={(e) => setPkgForm({ ...pkgForm, destination: e.target.value })} className="rounded border border-slate-200 px-3 py-2 bg-white" />
                <input required type="number" min={1} placeholder="Duration Days" value={pkgForm.durationDays} onChange={(e) => setPkgForm({ ...pkgForm, durationDays: Number(e.target.value) })} className="rounded border border-slate-200 px-3 py-2 bg-white" />
                <input required type="number" min={0} placeholder="Base USD" value={pkgForm.basePrice} onChange={(e) => setPkgForm({ ...pkgForm, basePrice: Number(e.target.value) })} className="rounded border border-slate-200 px-3 py-2 bg-white" />
                <input required type="number" min={0} placeholder="Slots" value={pkgForm.availableSlots} onChange={(e) => setPkgForm({ ...pkgForm, availableSlots: Number(e.target.value) })} className="rounded border border-slate-200 px-3 py-2 bg-white" />
                <label className="inline-flex items-center gap-2 font-bold px-2">
                  <input type="checkbox" checked={pkgForm.active} onChange={(e) => setPkgForm({ ...pkgForm, active: e.target.checked })} /> Active
                </label>
                <div className="sm:col-span-3 flex justify-end gap-2">
                  <button type="button" onClick={() => setShowPkgForm(false)} className="rounded border border-slate-300 bg-white px-3 py-1.5 cursor-pointer">Cancel</button>
                  <button type="submit" disabled={saving} className="rounded bg-[#00026E] px-4 py-1.5 font-bold text-white cursor-pointer disabled:opacity-60">Save Package</button>
                </div>
              </form>
            )}

            <div className="overflow-x-auto">
              <table className="w-full text-xs text-left">
                <thead className="bg-[#F5F7FA] text-slate-500">
                  <tr>
                    <th className="p-2.5">Code</th>
                    <th className="p-2.5">Title</th>
                    <th className="p-2.5">Destination</th>
                    <th className="p-2.5">Price</th>
                    <th className="p-2.5">Active</th>
                    <th className="p-2.5 text-right">Edit</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {pagedPackages.items.map((p) => (
                    <tr key={p.id}>
                      <td className="p-2.5 font-mono font-bold">{p.code}</td>
                      <td className="p-2.5 font-bold text-[#00026E]">{p.title}</td>
                      <td className="p-2.5">{p.destination} · {p.durationDays}d</td>
                      <td className="p-2.5 font-extrabold">{formatPrice(p.basePrice, p.currency)}</td>
                      <td className="p-2.5">{p.active ? 'Active' : 'Paused'}</td>
                      <td className="p-2.5 text-right">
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
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {tab === 'promotions' && (
          <div className="mti-panel-enter rounded-xl bg-white border border-slate-200 p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <input type="text" value={promoSearch} onChange={(e) => { setPromoSearch(e.target.value); setPromoPage(1); }} placeholder="Search coupon code..." className="mti-search-box rounded-lg border border-slate-200 px-3 py-1.5 text-xs" />
              <button
                type="button"
                onClick={() => {
                  setPromoForm({
                    id: '',
                    code: '',
                    title: '',
                    subtitle: '',
                    badgeText: '10% Discount',
                    category: 'flight',
                    section: 'hot_deal',
                    discountType: 'percent',
                    discountValue: 10,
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
                <input required placeholder="Promo Code" value={promoForm.code} onChange={(e) => setPromoForm({ ...promoForm, code: e.target.value })} className="rounded border border-slate-200 px-3 py-2 bg-white font-mono uppercase" />
                <input required placeholder="Title" value={promoForm.title} onChange={(e) => setPromoForm({ ...promoForm, title: e.target.value })} className="rounded border border-slate-200 px-3 py-2 bg-white sm:col-span-2" />
                <AnimatedSelectField
                  ariaLabel="Promo section"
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
                  ariaLabel="Discount type"
                  showDescriptionInTrigger={false}
                  dropdownMinWidth={180}
                  value={promoForm.discountType}
                  onChange={(val) => setPromoForm({ ...promoForm, discountType: val as Promotion['discountType'] })}
                  options={[
                    { value: 'percent', label: 'Percent (%)' },
                    { value: 'flat', label: 'Flat (USD)' },
                  ]}
                />
                <input required type="number" step="0.1" value={promoForm.discountValue} onChange={(e) => setPromoForm({ ...promoForm, discountValue: Number(e.target.value) })} className="rounded border border-slate-200 px-3 py-2 bg-white" />
                <div className="sm:col-span-3 flex justify-end gap-2">
                  <button type="button" onClick={() => setShowPromoForm(false)} className="rounded border border-slate-300 bg-white px-3 py-1.5 cursor-pointer">Cancel</button>
                  <button type="submit" disabled={saving} className="rounded bg-[#00026E] px-4 py-1.5 font-bold text-white cursor-pointer disabled:opacity-60">Save Promo</button>
                </div>
              </form>
            )}

            <div className="overflow-x-auto">
              <table className="w-full text-xs text-left">
                <thead className="bg-[#F5F7FA] text-slate-500">
                  <tr>
                    <th className="p-2.5">Code</th>
                    <th className="p-2.5">Title</th>
                    <th className="p-2.5">Discount</th>
                    <th className="p-2.5">Active</th>
                    <th className="p-2.5 text-right">Edit</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {pagedPromotions.items.map((p) => (
                    <tr key={p.id}>
                      <td className="p-2.5 font-mono font-bold text-[#00026E]">{p.code}</td>
                      <td className="p-2.5 font-bold">{p.title}</td>
                      <td className="p-2.5 font-bold">{p.discountType === 'percent' ? `${p.discountValue}%` : formatPrice(p.discountValue, 'USD')}</td>
                      <td className="p-2.5">{p.active ? 'Active' : 'Paused'}</td>
                      <td className="p-2.5 text-right">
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
                              minSpend: p.minSpend || 0,
                              maxDiscount: p.maxDiscount || 0,
                              validUntil: p.validUntil || '',
                              imageUrl: p.imageUrl || '',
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
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {tab === 'visa' && (
          <div className="rounded-xl bg-white border border-slate-200 p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <input type="text" value={visaSearch} onChange={(e) => { setVisaSearch(e.target.value); setVisaPage(1); }} placeholder="Search country..." className="mti-search-box rounded-lg border border-slate-200 px-3 py-1.5 text-xs" />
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
                <input required placeholder="ISO Code (AE, TH)" value={visaForm.countryCode} onChange={(e) => setVisaForm({ ...visaForm, countryCode: e.target.value.toUpperCase() })} className="rounded border border-slate-200 px-3 py-2 bg-white font-mono uppercase" />
                <input required placeholder="Country Name" value={visaForm.countryName} onChange={(e) => setVisaForm({ ...visaForm, countryName: e.target.value })} className="rounded border border-slate-200 px-3 py-2 bg-white" />
                <input required placeholder="Visa Type" value={visaForm.visaType} onChange={(e) => setVisaForm({ ...visaForm, visaType: e.target.value })} className="rounded border border-slate-200 px-3 py-2 bg-white" />
                <input required placeholder="Processing Time" value={visaForm.processingTime} onChange={(e) => setVisaForm({ ...visaForm, processingTime: e.target.value })} className="rounded border border-slate-200 px-3 py-2 bg-white" />
                <input required type="number" min={0} placeholder="Fee USD" value={visaForm.processingFee} onChange={(e) => setVisaForm({ ...visaForm, processingFee: Number(e.target.value) })} className="rounded border border-slate-200 px-3 py-2 bg-white" />
                <label className="inline-flex items-center gap-2 font-bold px-2">
                  <input type="checkbox" checked={visaForm.active} onChange={(e) => setVisaForm({ ...visaForm, active: e.target.checked })} /> Active
                </label>
                <div className="sm:col-span-3 flex justify-end gap-2">
                  <button type="button" onClick={() => setShowVisaForm(false)} className="rounded border border-slate-300 bg-white px-3 py-1.5 cursor-pointer">Cancel</button>
                  <button type="submit" disabled={saving} className="rounded bg-[#00026E] px-4 py-1.5 font-bold text-white cursor-pointer disabled:opacity-60">Save Visa</button>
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
                    <th className="p-2.5">Fee</th>
                    <th className="p-2.5 text-right">Edit</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {pagedVisa.items.map((v) => (
                    <tr key={v.id}>
                      <td className="p-2.5 font-mono font-bold">{v.countryCode}</td>
                      <td className="p-2.5 font-bold text-[#00026E]">{v.countryName}</td>
                      <td className="p-2.5">{v.visaType}</td>
                      <td className="p-2.5 font-extrabold">{formatPrice(v.processingFee, v.currency)}</td>
                      <td className="p-2.5 text-right">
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
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {tab === 'inquiries' && (
          <div className="mti-panel-enter rounded-xl bg-white border border-slate-200 p-5 space-y-4">
            <div className="flex flex-wrap gap-2">
              <input type="text" value={inqSearch} onChange={(e) => { setInqSearch(e.target.value); setInqPage(1); }} placeholder="Search lead..." className="mti-search-box rounded-lg border border-slate-200 px-3 py-1.5 text-xs" />
              <AnimatedSelectField
                ariaLabel="Filter inquiries by status"
                size="sm"
                showDescriptionInTrigger={false}
                className="w-[165px]"
                dropdownMinWidth={195}
                value={inqStatus}
                onChange={(val) => { setInqStatus(val); setInqPage(1); }}
                options={[
                  { value: 'all', label: 'All Statuses' },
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
                    <th className="p-2.5">Customer</th>
                    <th className="p-2.5">Details</th>
                    <th className="p-2.5">Status</th>
                    <th className="p-2.5 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {pagedInquiries.items.map((inq) => (
                    <tr key={inq.id}>
                      <td className="p-2.5 font-bold uppercase text-[#00026E]">{inq.inquiryType.replace(/_/g, ' ')}</td>
                      <td className="p-2.5"><p className="font-bold">{inq.name}</p><p className="text-[11px] text-slate-500">{inq.email}</p></td>
                      <td className="p-2.5 max-w-md">{inq.countryOrDestination} · {inq.message}</td>
                      <td className="p-2.5 uppercase font-bold">{inq.status}</td>
                      <td className="p-2.5 text-right">
                        <button type="button" onClick={() => { setInspectingInquiry(inq); setInquiryStatusDraft(inq.status); setInquiryNotesDraft(inq.adminNotes || ''); }} className="rounded bg-[#00026E] text-white px-2.5 py-1 font-bold cursor-pointer">Inspect</button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {tab === 'reviews' && (
          <div className="mti-panel-enter rounded-xl bg-white border border-slate-200 p-5 space-y-4">
            <input type="text" value={revSearch} onChange={(e) => { setRevSearch(e.target.value); setRevPage(1); }} placeholder="Search reviews..." className="mti-search-box rounded-lg border border-slate-200 px-3 py-1.5 text-xs" />
            <div className="overflow-x-auto">
              <table className="w-full text-xs text-left">
                <thead className="bg-[#F5F7FA] text-slate-500">
                  <tr>
                    <th className="p-2.5">Traveler</th>
                    <th className="p-2.5">Target</th>
                    <th className="p-2.5">Rating</th>
                    <th className="p-2.5">Comment</th>
                    <th className="p-2.5">Visibility</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {pagedReviews.items.map((r) => (
                    <tr key={r.id}>
                      <td className="p-2.5 font-bold text-[#00026E]">{r.authorName}</td>
                      <td className="p-2.5">{r.targetTitle}</td>
                      <td className="p-2.5 font-bold text-amber-600">{r.rating} / 5 ★</td>
                      <td className="p-2.5 max-w-md">{r.comment}</td>
                      <td className="p-2.5">
                        <button
                          type="button"
                          onClick={() => void updateReviewStatusAdmin(r.id, r.status === 'published' ? 'hidden' : 'published').then(loadAll)}
                          className={`px-2 py-0.5 rounded font-bold cursor-pointer ${r.status === 'published' ? 'bg-emerald-100 text-emerald-800' : 'bg-slate-200 text-slate-600'}`}
                        >
                          {r.status}
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* MODALS */}
        {deliveringBooking && (
          <div className="fixed inset-0 z-50 bg-slate-950/60 flex items-center justify-center p-4 overflow-y-auto">
            <form onSubmit={handleDeliverTicket} className="mti-modal-enter w-full max-w-2xl rounded-2xl bg-white border border-slate-200 p-6 space-y-4 text-xs shadow-2xl my-8">
              <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                <div>
                  <span className="text-[10px] font-bold uppercase text-slate-400">Manager Operations · Ticket Issuance</span>
                  <h3 className="text-base font-extrabold text-[#00026E]">Deliver Ticket &amp; PNR · {deliveringBooking.bookingRef}</h3>
                </div>
                <button type="button" onClick={() => setDeliveringBooking(null)} className="text-slate-400 cursor-pointer"><X className="h-5 w-5" /></button>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block font-semibold text-slate-600 mb-1">Reservation PNR</label>
                  <input required placeholder="e.g. Q7K9LM" value={deliveryForm.reservationPnr} onChange={(e) => setDeliveryForm({ ...deliveryForm, reservationPnr: e.target.value.toUpperCase() })} className="w-full rounded border border-slate-200 px-3 py-2 font-mono font-bold uppercase" />
                </div>
                <div>
                  <label className="block font-semibold text-slate-600 mb-1">Airline PNR</label>
                  <input required placeholder="e.g. EK4B8P" value={deliveryForm.airlinePnr} onChange={(e) => setDeliveryForm({ ...deliveryForm, airlinePnr: e.target.value.toUpperCase() })} className="w-full rounded border border-slate-200 px-3 py-2 font-mono font-bold uppercase" />
                </div>
                <div>
                  <label className="block font-semibold text-slate-600 mb-1">E-Ticket Number</label>
                  <input required placeholder="e.g. 176-2489103452" value={deliveryForm.ticketNumber} onChange={(e) => setDeliveryForm({ ...deliveryForm, ticketNumber: e.target.value })} className="w-full rounded border border-slate-200 px-3 py-2 font-mono font-bold text-emerald-700" />
                </div>
                <div>
                  <label className="block font-semibold text-slate-600 mb-1">Delivery Status</label>
                  <AnimatedSelectField
                    ariaLabel="Ticket delivery status"
                    showDescriptionInTrigger={false}
                    dropdownMinWidth={195}
                    value={deliveryForm.ticketDeliveryStatus}
                    onChange={(val) => setDeliveryForm({ ...deliveryForm, ticketDeliveryStatus: val as NonNullable<Booking['ticketDeliveryStatus']> })}
                    options={[
                      { value: 'pending', label: 'Pending' },
                      { value: 'issued', label: 'PNR Issued' },
                      { value: 'delivered', label: 'Delivered' },
                    ]}
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-600 mb-1">Booking Status</label>
                  <AnimatedSelectField
                    ariaLabel="Booking status"
                    showDescriptionInTrigger={false}
                    dropdownMinWidth={195}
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
                    onChange={(val) => setDeliveryForm({ ...deliveryForm, paymentStatus: val as Booking['paymentStatus'] })}
                    options={[
                      { value: 'unpaid', label: 'Unpaid' },
                      { value: 'paid', label: 'Paid' },
                      { value: 'refunded', label: 'Refunded' },
                    ]}
                  />
                </div>
              </div>
              <div className="rounded-xl border border-blue-200 bg-blue-50/40 p-3 space-y-2.5">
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
                      <label className="font-semibold text-slate-600">Airline E-Ticket / PDF URL</label>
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
              <div>
                <label className="block font-semibold text-slate-600 mb-1">Check-in / Delivery Remarks</label>
                <textarea rows={2} value={deliveryForm.notes} onChange={(e) => setDeliveryForm({ ...deliveryForm, notes: e.target.value })} className="w-full rounded border border-slate-200 px-3 py-2" />
              </div>
              <div className="flex justify-end gap-2">
                <button type="button" onClick={() => setDeliveringBooking(null)} className="rounded-lg border border-slate-300 px-4 py-2 font-bold cursor-pointer">Cancel</button>
                <button type="submit" disabled={saving} className="rounded-lg bg-[#00026E] px-5 py-2 font-bold text-white cursor-pointer disabled:opacity-60">Save &amp; Deliver</button>
              </div>
            </form>
          </div>
        )}

        {editingBooking && (
          <div className="fixed inset-0 z-50 bg-slate-950/60 flex items-center justify-center p-4 overflow-y-auto">
            <form onSubmit={handleSaveBookingEdit} className="mti-modal-enter w-full max-w-2xl rounded-2xl bg-white border border-slate-200 p-6 space-y-4 text-xs shadow-2xl my-8">
              <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                <h3 className="text-base font-extrabold text-[#00026E]">Edit Booking · {editingBooking.bookingRef}</h3>
                <button type="button" onClick={() => setEditingBooking(null)} className="text-slate-400 cursor-pointer"><X className="h-5 w-5" /></button>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block font-semibold text-slate-600 mb-1">Traveler Name</label>
                  <input required value={editingBooking.customerName} onChange={(e) => setEditingBooking({ ...editingBooking, customerName: e.target.value })} className="w-full rounded border border-slate-200 px-3 py-2" />
                </div>
                <div className="sm:col-span-2">
                  <label className="block font-semibold text-slate-600 mb-1">Itinerary Title</label>
                  <input required value={editingBooking.title} onChange={(e) => setEditingBooking({ ...editingBooking, title: e.target.value })} className="w-full rounded border border-slate-200 px-3 py-2" />
                </div>
                <div>
                  <label className="block font-semibold text-slate-600 mb-1">Reservation PNR</label>
                  <input value={editingBooking.reservationPnr || ''} onChange={(e) => setEditingBooking({ ...editingBooking, reservationPnr: e.target.value.toUpperCase() })} placeholder="Q7K9LM" className="w-full rounded border border-slate-200 px-3 py-2 font-mono uppercase" />
                </div>
                <div>
                  <label className="block font-semibold text-slate-600 mb-1">Airline PNR</label>
                  <input value={editingBooking.airlinePnr || ''} onChange={(e) => setEditingBooking({ ...editingBooking, airlinePnr: e.target.value.toUpperCase() })} placeholder="EK4B8P" className="w-full rounded border border-slate-200 px-3 py-2 font-mono uppercase" />
                </div>
                <div>
                  <label className="block font-semibold text-slate-600 mb-1">E-Ticket #</label>
                  <input value={editingBooking.ticketNumber || ''} onChange={(e) => setEditingBooking({ ...editingBooking, ticketNumber: e.target.value })} placeholder="176-2489103452" className="w-full rounded border border-slate-200 px-3 py-2 font-mono" />
                </div>
                <div>
                  <label className="block font-semibold text-slate-600 mb-1">Total Amount (USD)</label>
                  <input type="number" step="0.01" value={editingBooking.totalAmount} onChange={(e) => setEditingBooking({ ...editingBooking, totalAmount: Number(e.target.value) })} className="w-full rounded border border-slate-200 px-3 py-2 font-bold" />
                </div>
                <div>
                  <label className="block font-semibold text-slate-600 mb-1">Booking Status</label>
                  <AnimatedSelectField
                    ariaLabel="Edit booking status"
                    showDescriptionInTrigger={false}
                    dropdownMinWidth={195}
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
                    showDescriptionInTrigger={false}
                    dropdownMinWidth={180}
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
                  <input value={editingBooking.paymentMethod || ''} onChange={(e) => setEditingBooking({ ...editingBooking, paymentMethod: e.target.value })} placeholder="e.g. bKash, Cards (Visa)" className="w-full rounded border border-slate-200 px-3 py-2" />
                </div>
                <div>
                  <label className="block font-semibold text-slate-600 mb-1">Discount (USD)</label>
                  <input type="number" step="0.01" min={0} value={editingBooking.discountAmount ?? 0} onChange={(e) => setEditingBooking({ ...editingBooking, discountAmount: Number(e.target.value) })} className="w-full rounded border border-slate-200 px-3 py-2" />
                </div>
                <div>
                  <label className="block font-semibold text-slate-600 mb-1">Promo Code</label>
                  <input value={editingBooking.promoCode || ''} onChange={(e) => setEditingBooking({ ...editingBooking, promoCode: e.target.value.toUpperCase() })} placeholder="MTI10" className="w-full rounded border border-slate-200 px-3 py-2 font-mono uppercase" />
                </div>
                <div className="sm:col-span-3 rounded-xl border border-blue-200 bg-blue-50/40 p-3 space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-extrabold text-[#00026E] inline-flex items-center gap-1.5">
                      <Globe2 className="h-3.5 w-3.5 text-blue-700" /> Official Airline Links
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
                    <input
                      type="url"
                      value={editingBooking.airlineManageUrl || ''}
                      onChange={(e) => setEditingBooking({ ...editingBooking, airlineManageUrl: e.target.value })}
                      placeholder="Official PNR Check URL"
                      className="w-full rounded border border-slate-200 bg-white px-2.5 py-1.5 font-mono text-[11px]"
                    />
                    <input
                      type="url"
                      value={editingBooking.airlineTicketUrl || ''}
                      onChange={(e) => setEditingBooking({ ...editingBooking, airlineTicketUrl: e.target.value })}
                      placeholder="Airline E-Ticket / PDF URL"
                      className="w-full rounded border border-slate-200 bg-white px-2.5 py-1.5 font-mono text-[11px]"
                    />
                  </div>
                </div>
              </div>
              <div className="flex justify-end gap-2">
                <button type="button" onClick={() => setEditingBooking(null)} className="rounded-lg border border-slate-300 px-4 py-2 font-bold cursor-pointer">Cancel</button>
                <button type="submit" disabled={saving} className="rounded-lg bg-[#00026E] px-5 py-2 font-bold text-white cursor-pointer disabled:opacity-60">Save Booking</button>
              </div>
            </form>
          </div>
        )}

        {ticketBooking && (
          <div className="fixed inset-0 z-50 bg-slate-950/60 flex items-center justify-center p-4 overflow-y-auto">
            <div className="mti-modal-enter w-full max-w-2xl rounded-2xl bg-white border border-slate-200 p-6 space-y-4 text-xs shadow-2xl my-8">
              <div className="flex items-center justify-between border-b border-slate-200 pb-3">
                <MTILogo brandShortName={settings.brandShortName || 'MTI'} />
                <span className="font-mono font-extrabold text-[#00026E]">{ticketBooking.bookingRef}</span>
              </div>
              <div className="rounded-xl bg-[#F5F7FA] p-4 grid grid-cols-3 gap-2">
                <div><span className="text-[10px] text-slate-400 block">Reservation PNR</span><strong className="font-mono text-[#00026E]">{ticketBooking.reservationPnr || 'Pending'}</strong></div>
                <div><span className="text-[10px] text-slate-400 block">Airline PNR</span><strong className="font-mono text-blue-700">{ticketBooking.airlinePnr || 'Pending'}</strong></div>
                <div><span className="text-[10px] text-slate-400 block">E-Ticket #</span><strong className="font-mono text-emerald-700">{ticketBooking.ticketNumber || 'Pending'}</strong></div>
              </div>
              <AirlineVerificationPanel booking={ticketBooking} forceShowUnmasked compact />
              <div className="flex flex-wrap justify-end gap-2">
                <button type="button" onClick={() => setTicketBooking(null)} className="rounded-lg border border-slate-300 px-4 py-2 font-bold cursor-pointer">Close</button>
                <button type="button" onClick={() => void handleDownloadPdf(ticketBooking, false)} className="inline-flex items-center gap-1 rounded-lg border border-[#00026E] px-3.5 py-2 font-bold text-[#00026E] cursor-pointer"><FileText className="h-3.5 w-3.5" /> PDF (Without Price)</button>
                <button type="button" onClick={() => void handleDownloadPdf(ticketBooking, true)} className="inline-flex items-center gap-1 rounded-lg bg-[#FCCD03] px-3.5 py-2 font-extrabold text-[#00026E] cursor-pointer"><Download className="h-3.5 w-3.5" /> PDF (With Price)</button>
                <button type="button" onClick={() => window.print()} className="inline-flex items-center gap-1 rounded-lg bg-[#00026E] px-4 py-2 font-bold text-white cursor-pointer"><Printer className="h-3.5 w-3.5" /> Print</button>
              </div>
            </div>
          </div>
        )}

        {inspectingInquiry && (
          <div className="fixed inset-0 z-50 bg-slate-950/60 flex items-center justify-center p-4">
            <form onSubmit={handleSaveInquiry} className="mti-modal-enter w-full max-w-lg rounded-2xl bg-white border border-slate-200 p-6 space-y-4 text-xs shadow-2xl">
              <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                <h3 className="text-base font-extrabold text-[#00026E]">{inspectingInquiry.name}</h3>
                <button type="button" onClick={() => setInspectingInquiry(null)} className="text-slate-400 cursor-pointer"><X className="h-5 w-5" /></button>
              </div>
              <p className="rounded-xl bg-[#F5F7FA] p-3 text-slate-700">{inspectingInquiry.message}</p>
              <div>
                <label className="block font-semibold text-slate-600 mb-1">Lead Status</label>
                <AnimatedSelectField
                  ariaLabel="Inquiry lead status"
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
              <textarea rows={3} value={inquiryNotesDraft} onChange={(e) => setInquiryNotesDraft(e.target.value)} className="w-full rounded border border-slate-200 px-3 py-2" />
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
