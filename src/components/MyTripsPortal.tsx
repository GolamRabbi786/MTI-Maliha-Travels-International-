import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ArrowRight,
  BedDouble,
  Briefcase,
  Calendar,
  Check,
  CheckCircle2,
  Clock,
  Compass,
  Copy,
  CreditCard,
  Download,
  ExternalLink,
  FileText,
  Gift,
  LayoutGrid,
  List,
  Luggage,
  MapPin,
  Plane,
  Printer,
  Receipt,
  RefreshCw,
  Search,
  Ticket,
  Users,
  X,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext.tsx';
import { resolveAirlineOfficialLinks } from '../lib/airlineLinks.ts';
import {
  extractPaymentTransactionRef,
  filterAndPaginate,
  formatUserFacingError,
  getCustomerTicketDisplay,
  resolvePaymentBrandKey,
} from '../lib/businessLogic.ts';
import { downloadETicketPdf, parseItineraryMeta } from '../lib/eticketPdf.ts';
import {
  cancelBookingCustomer,
  fetchUserBookings,
  updateOwnProfile,
} from '../lib/firestoreService.ts';
import {
  resolveAirlineCodeForBooking,
  resolveAirportTerminalAndRoad,
} from '../lib/iataDirectory.ts';
import type { Booking, BookingType } from '../lib/types.ts';
import { AirlineLogo } from './AirlineLogo.tsx';
import { AirlineVerificationPanel } from './AirlineVerificationPanel.tsx';
import { AnimatedSelectField } from './AnimatedFormControls.tsx';
import { AviationLoader, InlineSpinner } from './BrandEmblems.tsx';
import { PaymentLogo } from './PaymentLogos.tsx';

interface MyTripsPortalProps {
  onOpenAuth: () => void;
  onGoToBook: () => void;
  onPayBooking?: (booking: Booking) => void;
  onGoToPayments?: () => void;
}

const STATUS_LABELS: Record<Booking['status'], string> = {
  pending: 'Pending Review',
  confirmed: 'Confirmed',
  checked_in: 'Checked In',
  completed: 'Completed',
  cancelled: 'Cancelled',
};

const STATUS_BADGE_CLASS: Record<Booking['status'], string> = {
  pending: 'bg-amber-50 text-amber-800 border-amber-200',
  confirmed: 'bg-emerald-50 text-emerald-800 border-emerald-200',
  checked_in: 'bg-blue-50 text-blue-800 border-blue-200',
  completed: 'bg-slate-100 text-slate-700 border-slate-300',
  cancelled: 'bg-rose-50 text-rose-800 border-rose-200',
};

const BOOKING_TYPE_ICON: Record<BookingType, typeof Plane> = {
  flight: Plane,
  hotel: BedDouble,
  tour: Compass,
  package: Briefcase,
  giftcard: Gift,
};

function formatDurationHm(mins: number): string {
  const m = Math.max(0, Math.round(mins || 0));
  const h = Math.floor(m / 60);
  const rem = m % 60;
  return h > 0 ? `${h}h ${rem}m` : `${rem}m`;
}

function getTripProgressStep(b: Booking, ticketReady: boolean): number {
  if (b.status === 'cancelled') return 0;
  if (b.bookingType !== 'flight') {
    if (b.status === 'completed' || b.status === 'checked_in') return 4;
    if (b.paymentStatus === 'paid' && b.status === 'confirmed') return 4;
    if (b.paymentStatus === 'paid') return 3;
    return 1;
  }
  if (b.ticketDeliveryStatus === 'delivered' && ticketReady) return 4;
  if (ticketReady || b.status === 'confirmed' || b.status === 'checked_in' || b.status === 'completed') return 3;
  if (b.paymentStatus === 'paid') return 2;
  return 1;
}

export function MyTripsPortal({
  onOpenAuth,
  onGoToBook,
  onPayBooking,
  onGoToPayments,
}: MyTripsPortalProps) {
  const { authReady, firebaseUser, userProfile, settings, currency, formatPrice, refreshProfile } = useAuth();
  const [bookings, setBookings] = useState<Booking[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Filters & View Mode
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [typeFilter, setTypeFilter] = useState<string>('all');
  const [viewMode, setViewMode] = useState<'cards' | 'table'>('cards');
  const [page, setPage] = useState(1);

  // Detail / Itinerary Modal
  const [selectedBooking, setSelectedBooking] = useState<Booking | null>(null);
  const [copiedKey, setCopiedKey] = useState('');

  // Profile Edit State
  const [profileOpen, setProfileOpen] = useState(false);
  const [displayName, setDisplayName] = useState('');
  const [phone, setPhone] = useState('');
  const [company, setCompany] = useState('');
  const [savingProfile, setSavingProfile] = useState(false);
  const [profileMessage, setProfileMessage] = useState<string | null>(null);

  const loadBookings = useCallback(async () => {
    if (!firebaseUser) return;
    setLoading(true);
    setError(null);
    try {
      const data = await fetchUserBookings(firebaseUser.uid);
      setBookings(data);
    } catch (err) {
      setError(formatUserFacingError(err, 'Unable to load bookings.'));
    } finally {
      setLoading(false);
    }
  }, [firebaseUser]);

  useEffect(() => {
    if (authReady && firebaseUser) {
      void loadBookings();
    }
  }, [authReady, firebaseUser, loadBookings]);

  useEffect(() => {
    if (userProfile) {
      setDisplayName(userProfile.displayName || '');
      setPhone(userProfile.phone || '');
      setCompany(userProfile.company || '');
    }
  }, [userProfile]);

  const stats = useMemo(() => {
    const total = bookings.length;
    const confirmed = bookings.filter((b) =>
      b.status === 'confirmed' || b.status === 'checked_in' || b.status === 'completed',
    ).length;
    const delivered = bookings.filter((b) => getCustomerTicketDisplay(b).isReady).length;
    const unpaid = bookings.filter((b) => b.paymentStatus === 'unpaid' && b.status !== 'cancelled').length;
    return { total, confirmed, delivered, unpaid };
  }, [bookings]);

  const paginated = useMemo(
    () =>
      filterAndPaginate({
        items: bookings,
        search,
        searchFields: (b) => [
          b.bookingRef,
          b.reservationPnr ?? '',
          b.airlinePnr ?? '',
          b.ticketNumber ?? '',
          b.externalRef ?? '',
          b.title,
          b.subtitle ?? '',
          b.origin ?? '',
          b.destination,
          b.customerName,
          b.provider,
          b.paymentMethod ?? '',
        ],
        filterFn: (b) => {
          if (statusFilter === 'unpaid') {
            return b.paymentStatus === 'unpaid' && b.status !== 'cancelled';
          }
          if (statusFilter !== 'all' && b.status !== statusFilter) return false;
          if (typeFilter !== 'all' && b.bookingType !== typeFilter) return false;
          return true;
        },
        page,
        pageSize: 6,
      }),
    [bookings, search, statusFilter, typeFilter, page],
  );

  const handleCopy = (key: string, val: string) => {
    void navigator.clipboard?.writeText(val);
    setCopiedKey(key);
    setTimeout(() => setCopiedKey(''), 1800);
  };

  const handleCancel = async (bk: Booking) => {
    setError(null);
    if (!firebaseUser?.emailVerified) {
      setError('Please verify your email address in your Profile before modifying a booking.');
      return;
    }
    try {
      await cancelBookingCustomer(bk.id, 'Cancelled by traveler from My Trips');
      await loadBookings();
      setSelectedBooking(null);
    } catch (err) {
      setError(formatUserFacingError(err, 'Unable to cancel booking.'));
    }
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!firebaseUser || displayName.trim().length < 2) return;
    setSavingProfile(true);
    setProfileMessage(null);
    try {
      await updateOwnProfile(firebaseUser.uid, {
        displayName,
        phone,
        company,
      });
      await refreshProfile();
      setProfileMessage('Traveler profile updated.');
    } catch (err) {
      setError(formatUserFacingError(err, 'Unable to update profile.'));
    } finally {
      setSavingProfile(false);
    }
  };

  if (!firebaseUser) {
    return (
      <section className="max-w-3xl mx-auto px-4 sm:px-6 py-16">
        <div className="mti-panel-enter bg-white border border-slate-200 rounded-2xl p-10 text-center space-y-4 shadow-sm">
          <span className="h-14 w-14 rounded-2xl bg-[#00026E] text-[#FCCD03] mx-auto flex items-center justify-center">
            <Plane className="h-7 w-7" />
          </span>
          <h1 className="text-2xl font-extrabold text-[#00026E]">Sign in to view your My Trips Hub</h1>
          <p className="text-sm text-slate-600 max-w-md mx-auto">
            Access live flight &amp; hotel itineraries, terminal &amp; gate approach directions, official airline PNR links, and downloadable e-ticket PDFs.
          </p>
          <div className="pt-2">
            <button
              type="button"
              onClick={onOpenAuth}
              className="mti-cta-sheen px-6 py-2.5 bg-[#00026E] hover:bg-[#0B1D8F] text-white text-sm font-extrabold rounded-xl cursor-pointer"
            >
              Sign In or Register
            </button>
          </div>
        </div>
      </section>
    );
  }

  return (
    <div className="bg-[#F5F7FA] min-h-screen py-8">
      <section className="max-w-[1220px] mx-auto px-4 sm:px-6 space-y-6">
        {/* Hero Header */}
        <div className="mti-panel-enter rounded-2xl bg-[#00026E] text-white p-6 flex flex-col md:flex-row md:items-center justify-between gap-4 shadow-sm">
          <div>
            <p className="text-[11px] font-bold uppercase tracking-wider text-[#FCCD03]">
              Traveler Account · {userProfile?.email || firebaseUser.email}
            </p>
            <h1 className="text-2xl sm:text-3xl font-extrabold mt-1">
              My Trips &amp; Detailed Itineraries
            </h1>
            <p className="text-xs text-blue-100/85 mt-1">
              Manage upcoming departures, inspect segment terminals &amp; passenger manifests, verify official airline PNRs, and download e-tickets.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2.5">
            {onGoToPayments && (
              <button
                type="button"
                onClick={onGoToPayments}
                className="px-3.5 py-2 text-xs font-bold bg-white/15 hover:bg-white/25 text-white rounded-lg flex items-center gap-1.5 cursor-pointer"
              >
                <Receipt className="w-3.5 h-3.5" />
                Payment History
              </button>
            )}
            <button
              type="button"
              onClick={() => setProfileOpen((p) => !p)}
              className="px-3.5 py-2 text-xs font-bold bg-white/15 hover:bg-white/25 text-white rounded-lg cursor-pointer"
            >
              {profileOpen ? 'Close Profile' : 'Edit Profile'}
            </button>
            <button
              type="button"
              onClick={() => void loadBookings()}
              className="px-3.5 py-2 text-xs font-bold bg-white/15 hover:bg-white/25 text-white rounded-lg flex items-center gap-1.5 cursor-pointer"
            >
              {loading ? <InlineSpinner size="xs" tone="gold" /> : <RefreshCw className="w-3.5 h-3.5" />}
              <span>{loading ? 'Syncing...' : 'Refresh'}</span>
            </button>
            <button
              type="button"
              onClick={onGoToBook}
              className="mti-cta-sheen px-4 py-2 text-xs font-extrabold bg-[#FCCD03] hover:bg-[#eab308] text-[#00026E] rounded-lg cursor-pointer"
            >
              New Booking
            </button>
          </div>
        </div>

        {/* 4 Animated Trip Summary Cards */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          <button
            type="button"
            onClick={() => {
              setStatusFilter('all');
              setPage(1);
            }}
            className="mti-stagger-1 mti-card-interactive text-left rounded-2xl bg-white border border-slate-200 p-4 sm:p-5 cursor-pointer"
          >
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400">Total Trips</span>
              <span className="h-8 w-8 rounded-lg bg-blue-50 text-[#00026E] flex items-center justify-center">
                <Briefcase className="h-4 w-4" />
              </span>
            </div>
            <p className="text-2xl font-extrabold text-[#00026E] mt-2 tabular-nums">{stats.total}</p>
            <span className="text-[11px] text-slate-500 font-medium">All flights, stays &amp; tours</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setStatusFilter('confirmed');
              setPage(1);
            }}
            className="mti-stagger-2 mti-card-interactive text-left rounded-2xl bg-white border border-slate-200 p-4 sm:p-5 cursor-pointer"
          >
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400">Confirmed</span>
              <span className="h-8 w-8 rounded-lg bg-emerald-50 text-emerald-700 flex items-center justify-center">
                <CheckCircle2 className="h-4 w-4" />
              </span>
            </div>
            <p className="text-2xl font-extrabold text-emerald-700 mt-2 tabular-nums">{stats.confirmed}</p>
            <span className="text-[11px] text-slate-500 font-medium">Ready for departure</span>
          </button>

          <div className="mti-stagger-3 mti-card-interactive rounded-2xl bg-white border border-slate-200 p-4 sm:p-5">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400">PNR / E-Tickets</span>
              <span className="h-8 w-8 rounded-lg bg-indigo-50 text-indigo-700 flex items-center justify-center">
                <Ticket className="h-4 w-4" />
              </span>
            </div>
            <p className="text-2xl font-extrabold text-[#00026E] mt-2 tabular-nums">{stats.delivered}</p>
            <span className="text-[11px] text-slate-500 font-medium">Issued &amp; carrier verifiable</span>
          </div>

          <button
            type="button"
            onClick={() => {
              setStatusFilter('unpaid');
              setPage(1);
            }}
            className="mti-stagger-4 mti-card-interactive text-left rounded-2xl bg-white border border-slate-200 p-4 sm:p-5 cursor-pointer"
          >
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400">Pending Payment</span>
              <span className="h-8 w-8 rounded-lg bg-amber-50 text-amber-700 flex items-center justify-center">
                <Clock className="h-4 w-4" />
              </span>
            </div>
            <p className="text-2xl font-extrabold text-amber-700 mt-2 tabular-nums">{stats.unpaid}</p>
            <span className="text-[11px] text-slate-500 font-medium">Awaiting checkout completion</span>
          </button>
        </div>

        {/* Traveler Profile Editor */}
        {profileOpen && (
          <form
            onSubmit={(e) => void handleSaveProfile(e)}
            className="mti-panel-enter bg-white border border-slate-200 rounded-2xl p-6 space-y-4 shadow-sm"
          >
            <div className="flex items-center justify-between">
              <h2 className="text-base font-extrabold text-[#00026E]">Traveler Profile &amp; Company Details</h2>
              {profileMessage && (
                <span className="text-xs font-bold text-emerald-700">{profileMessage}</span>
              )}
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div>
                <label htmlFor="prof-name" className="block text-xs font-bold text-slate-700 mb-1">
                  Full Name
                </label>
                <input
                  id="prof-name"
                  type="text"
                  required
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                />
              </div>
              <div>
                <label htmlFor="prof-phone" className="block text-xs font-bold text-slate-700 mb-1">
                  Phone Number
                </label>
                <input
                  id="prof-phone"
                  type="tel"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="+880 1700 000000"
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                />
              </div>
              <div>
                <label htmlFor="prof-comp" className="block text-xs font-bold text-slate-700 mb-1">
                  Organization / Company
                </label>
                <input
                  id="prof-comp"
                  type="text"
                  value={company}
                  onChange={(e) => setCompany(e.target.value)}
                  placeholder="Company Ltd."
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                />
              </div>
            </div>
            <div className="flex justify-end">
              <button
                type="submit"
                disabled={savingProfile}
                className="inline-flex items-center gap-1.5 px-4 py-2 bg-[#00026E] hover:bg-[#0B1D8F] text-white text-xs font-bold rounded-lg cursor-pointer disabled:opacity-60"
              >
                {savingProfile && <InlineSpinner size="xs" tone="gold" />}
                <span>{savingProfile ? 'Saving Profile...' : 'Save Profile'}</span>
              </button>
            </div>
          </form>
        )}

        {error && (
          <div role="alert" className="p-4 rounded-xl bg-red-50 border border-red-200 text-xs font-semibold text-red-800">
            {error}
          </div>
        )}

        {/* Search, Filters & View Toggle */}
        <div className="rounded-2xl bg-white border border-slate-200 p-4 flex flex-wrap items-center justify-between gap-3">
          <div className="relative flex-1 min-w-[240px] max-w-md">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="search"
              aria-label="Search bookings by reference or destination"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              placeholder="Search reference, PNR, ticket #, airline, or destination..."
              className="mti-search-box w-full pl-9 pr-3 py-2 text-xs border border-slate-200 rounded-xl bg-white"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <AnimatedSelectField
              ariaLabel="Filter bookings by type"
              size="sm"
              showDescriptionInTrigger={false}
              className="w-[155px]"
              dropdownMinWidth={185}
              value={typeFilter}
              onChange={(val) => {
                setTypeFilter(val);
                setPage(1);
              }}
              options={[
                { value: 'all', label: 'All Types' },
                { value: 'flight', label: 'Flights' },
                { value: 'hotel', label: 'Hotels' },
                { value: 'tour', label: 'Tours' },
                { value: 'package', label: 'Packages' },
                { value: 'giftcard', label: 'Gift Cards' },
              ]}
            />

            <AnimatedSelectField
              ariaLabel="Filter bookings by status"
              size="sm"
              showDescriptionInTrigger={false}
              className="w-[165px]"
              dropdownMinWidth={195}
              value={statusFilter}
              onChange={(val) => {
                setStatusFilter(val);
                setPage(1);
              }}
              options={[
                { value: 'all', label: 'All Statuses' },
                { value: 'pending', label: 'Pending Review' },
                { value: 'confirmed', label: 'Confirmed' },
                { value: 'checked_in', label: 'Checked In' },
                { value: 'completed', label: 'Completed' },
                { value: 'unpaid', label: 'Unpaid Only' },
                { value: 'cancelled', label: 'Cancelled' },
              ]}
            />

            <div className="inline-flex rounded-lg border border-slate-200 bg-slate-50 p-0.5">
              <button
                type="button"
                onClick={() => setViewMode('cards')}
                className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-xs font-bold cursor-pointer ${
                  viewMode === 'cards' ? 'bg-[#00026E] text-white' : 'text-slate-600'
                }`}
              >
                <LayoutGrid className="h-3.5 w-3.5" /> Cards
              </button>
              <button
                type="button"
                onClick={() => setViewMode('table')}
                className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-xs font-bold cursor-pointer ${
                  viewMode === 'table' ? 'bg-[#00026E] text-white' : 'text-slate-600'
                }`}
              >
                <List className="h-3.5 w-3.5" /> Table
              </button>
            </div>
          </div>
        </div>

        {/* Content */}
        {loading ? (
          <AviationLoader
            mode="general"
            title="Loading your travel reservations & e-tickets..."
            subtitle="Syncing live itinerary segments, PNR codes, and issued tickets."
            compact
          />
        ) : paginated.items.length === 0 ? (
          <div className="mti-panel-enter bg-white border border-slate-200 rounded-2xl p-12 text-center space-y-3">
            <Plane className="h-12 w-12 text-slate-300 mx-auto" />
            <h2 className="text-lg font-extrabold text-[#00026E]">No reservations found</h2>
            <p className="text-xs text-slate-600">
              {bookings.length === 0
                ? 'You have not placed any flight, hotel, or package bookings yet.'
                : 'No bookings match your current search or filter settings.'}
            </p>
            <button
              type="button"
              onClick={onGoToBook}
              className="mti-cta-sheen px-5 py-2.5 bg-[#00026E] text-white text-xs font-extrabold rounded-xl cursor-pointer"
            >
              Search Live Flights &amp; Hotels
            </button>
          </div>
        ) : viewMode === 'cards' ? (
          <div className="space-y-4">
            {paginated.items.map((bk, idx) => {
              const ticketInfo = getCustomerTicketDisplay(bk);
              const parsedMeta = parseItineraryMeta(bk.itineraryMeta);
              const firstLeg = parsedMeta?.legs[0];
              const lastLeg = parsedMeta?.legs[parsedMeta.legs.length - 1];
              const airlineCode =
                firstLeg?.airlineCode ||
                resolveAirlineCodeForBooking({
                  airlineName: firstLeg?.airline,
                  flightNumber: firstLeg?.flightNumber,
                  title: bk.title,
                  subtitle: bk.subtitle,
                  provider: bk.provider,
                });
              const step = getTripProgressStep(bk, ticketInfo.isReady);
              const showCarrierQuickLinks =
                bk.bookingType === 'flight' &&
                (ticketInfo.isReady ||
                  bk.status === 'confirmed' ||
                  bk.status === 'checked_in' ||
                  bk.status === 'completed');
              const carrierLinks = showCarrierQuickLinks ? resolveAirlineOfficialLinks(bk) : null;
              const TypeIcon = BOOKING_TYPE_ICON[bk.bookingType] || Plane;
              const brandKey = resolvePaymentBrandKey(bk.paymentMethod);

              return (
                <article
                  key={bk.id}
                  style={{ animationDelay: `${Math.min(idx, 5) * 45}ms` }}
                  className="mti-panel-enter mti-feature-card rounded-2xl bg-white border border-slate-200 p-5 sm:p-6 space-y-4"
                >
                  {/* Top Row: Carrier/Type, Title, Status & Total */}
                  <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                    <div className="flex items-start gap-3.5">
                      {bk.bookingType === 'flight' ? (
                        <AirlineLogo
                          code={airlineCode}
                          name={firstLeg?.airline || bk.title}
                          size="md"
                          className="shrink-0 mt-0.5"
                        />
                      ) : (
                        <span className="h-11 w-11 rounded-xl bg-[#00026E]/10 text-[#00026E] flex items-center justify-center shrink-0">
                          <TypeIcon className="h-5 w-5" />
                        </span>
                      )}
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <button
                            type="button"
                            onClick={() => handleCopy(`trip-ref-${bk.id}`, bk.bookingRef)}
                            className="inline-flex items-center gap-1 font-mono text-xs font-extrabold text-[#00026E] hover:underline cursor-pointer"
                            title="Copy Booking Ref"
                          >
                            {bk.bookingRef}
                            {copiedKey === `trip-ref-${bk.id}` ? (
                              <Check className="h-3 w-3 text-emerald-600" />
                            ) : (
                              <Copy className="h-3 w-3 text-slate-400" />
                            )}
                          </button>
                          <span className={`px-2 py-0.5 rounded-md border text-[10px] font-extrabold uppercase ${STATUS_BADGE_CLASS[bk.status]}`}>
                            {STATUS_LABELS[bk.status]}
                          </span>
                          <span className="inline-flex items-center gap-1 text-[10px] font-bold uppercase px-2 py-0.5 rounded-md bg-slate-100 text-slate-700">
                            {bk.bookingType}
                          </span>
                        </div>

                        <h2 className="text-base sm:text-lg font-extrabold text-slate-900 mt-1">
                          {bk.title}
                        </h2>
                        {bk.subtitle && (
                          <p className="text-xs text-slate-600 mt-0.5">{bk.subtitle}</p>
                        )}
                        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-500 mt-1.5">
                          <span className="inline-flex items-center gap-1">
                            <MapPin className="h-3.5 w-3.5 text-[#00026E]" />
                            <strong className="text-slate-800">
                              {bk.origin ? `${bk.origin} → ${bk.destination}` : bk.destination}
                            </strong>
                          </span>
                          <span className="inline-flex items-center gap-1 font-mono tabular-nums">
                            <Calendar className="h-3.5 w-3.5 text-slate-400" />
                            {bk.checkInDate}
                            {bk.checkOutDate ? ` → ${bk.checkOutDate}` : ''}
                          </span>
                          <span className="inline-flex items-center gap-1">
                            <Users className="h-3.5 w-3.5 text-slate-400" />
                            {bk.travelersCount} Traveler{bk.travelersCount > 1 ? 's' : ''}
                          </span>
                          {parsedMeta && (
                            <span className="inline-flex items-center gap-1 text-emerald-700 font-semibold">
                              <Luggage className="h-3.5 w-3.5" />
                              {parsedMeta.checkedBaggage} · {parsedMeta.cabinLabel}
                            </span>
                          )}
                        </div>
                      </div>
                    </div>

                    <div className="flex sm:flex-row lg:flex-col items-start sm:items-center lg:items-end justify-between gap-2 border-t lg:border-t-0 border-slate-100 pt-3 lg:pt-0 shrink-0">
                      <div className="lg:text-right">
                        <span className="text-[10px] font-bold uppercase text-slate-400 block">
                          Total ({bk.paymentStatus.toUpperCase()})
                        </span>
                        <p className="text-xl font-extrabold text-[#00026E] tabular-nums">
                          {formatPrice(bk.totalAmount, bk.currency)}
                        </p>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <PaymentLogo id={brandKey} size="sm" />
                        <span className="text-[11px] font-semibold text-slate-500">
                          {bk.paymentMethod || 'Pending'}
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* Quick Flight Segment Strip if parsedMeta exists */}
                  {firstLeg && (
                    <div className="rounded-xl bg-[#F5F7FA] border border-slate-200 p-3.5 grid grid-cols-1 md:grid-cols-3 gap-3 items-center text-xs">
                      <div>
                        <span className="text-[10px] font-bold uppercase text-slate-400 block">
                          Departure · {firstLeg.origin}
                        </span>
                        <p className="font-extrabold text-[#00026E] font-mono">
                          {firstLeg.departureTime}
                        </p>
                        <p className="text-[11px] text-slate-600 truncate">
                          {firstLeg.originTerminal || 'Main Terminal'}
                        </p>
                      </div>
                      <div className="flex flex-col items-start md:items-center text-center">
                        <span className="text-[10px] font-bold uppercase text-slate-500">
                          {parsedMeta!.legs.length > 1
                            ? `${parsedMeta!.legs.length} Flight Segments`
                            : firstLeg.stops === 0
                              ? 'Direct Flight'
                              : `${firstLeg.stops} Stop`}
                          {' · '}
                          {formatDurationHm(firstLeg.durationMinutes)}
                        </span>
                        <div className="w-full max-w-[180px] flex items-center gap-1 my-1">
                          <span className="h-2 w-2 rounded-full bg-[#00026E]" />
                          <span className="h-0.5 flex-1 bg-[#00026E]/30" />
                          <Plane className="h-3.5 w-3.5 text-[#00026E]" />
                          <span className="h-0.5 flex-1 bg-[#00026E]/30" />
                          <span className="h-2 w-2 rounded-full bg-[#FCCD03] border border-[#00026E]" />
                        </div>
                        <span className="text-[10px] font-semibold text-slate-500">
                          {firstLeg.flightNumber} {firstLeg.aircraft ? `· ${firstLeg.aircraft}` : ''}
                        </span>
                      </div>
                      <div className="md:text-right">
                        <span className="text-[10px] font-bold uppercase text-slate-400 block">
                          Arrival · {lastLeg?.destination || bk.destination}
                        </span>
                        <p className="font-extrabold text-[#00026E] font-mono">
                          {lastLeg?.arrivalTime || 'Scheduled'}
                        </p>
                        <p className="text-[11px] text-slate-600 truncate">
                          {lastLeg?.destinationTerminal || 'International / Domestic Terminal'}
                        </p>
                      </div>
                    </div>
                  )}

                  {/* Animated 4-Step Milestone Bar */}
                  {bk.status !== 'cancelled' && (
                    <div className="space-y-1.5">
                      <div className="h-1.5 rounded-full bg-slate-200 overflow-hidden">
                        <div
                          className="h-full bg-[#00026E] mti-step-fill"
                          style={{ transform: `scaleX(${step / 4})` }}
                        />
                      </div>
                      <div className="grid grid-cols-4 gap-2 text-[10px] font-bold">
                        {[
                          ['1. Reserved', step >= 1],
                          ['2. Payment Verified', step >= 2],
                          ['3. PNR Issued', step >= 3],
                          [bk.bookingType === 'flight' ? '4. E-Ticket Ready' : '4. Voucher Confirmed', step >= 4],
                        ].map(([label, done]) => (
                          <span key={String(label)} className={done ? 'text-[#00026E]' : 'text-slate-400'}>
                            {String(label)}
                          </span>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* PNR & Actions Bar */}
                  <div className="pt-2 border-t border-slate-100 flex flex-wrap items-center justify-between gap-3">
                    <div className="flex flex-wrap items-center gap-2 text-xs">
                      {ticketInfo.isReady ? (
                        <>
                          <span className="px-2 py-1 rounded-md bg-indigo-50 border border-indigo-200 font-mono text-[11px] font-bold text-indigo-900">
                            Res PNR: {ticketInfo.reservationPnr}
                          </span>
                          <span className="px-2 py-1 rounded-md bg-blue-50 border border-blue-200 font-mono text-[11px] font-bold text-blue-900">
                            Air PNR: {ticketInfo.airlinePnr}
                          </span>
                          <span className="px-2 py-1 rounded-md bg-emerald-50 border border-emerald-200 font-mono text-[11px] font-bold text-emerald-800">
                            Ticket: {ticketInfo.ticketNumber}
                          </span>
                        </>
                      ) : bk.bookingType === 'flight' && bk.status !== 'cancelled' ? (
                        <span className="text-[11px] font-semibold text-amber-700">
                          PNR &amp; E-Ticket # pending MTI Desk issuance
                        </span>
                      ) : null}

                      {carrierLinks && (
                        <>
                          <a
                            href={carrierLinks.manageBookingUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 rounded-md bg-blue-50 hover:bg-blue-100 border border-blue-200 px-2.5 py-1 text-[11px] font-bold text-[#00026E]"
                          >
                            Verify {carrierLinks.airlineCode} PNR <ExternalLink className="h-3 w-3" />
                          </a>
                          <a
                            href={carrierLinks.ticketReceiptUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 rounded-md bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 px-2.5 py-1 text-[11px] font-bold text-emerald-800"
                          >
                            Official Airline PDF <ExternalLink className="h-3 w-3" />
                          </a>
                        </>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      {bk.paymentStatus === 'unpaid' && bk.status !== 'cancelled' && onPayBooking && (
                        <button
                          type="button"
                          onClick={() => onPayBooking(bk)}
                          className="mti-cta-sheen rounded-lg bg-[#FCCD03] hover:bg-[#eab308] px-3.5 py-1.5 text-xs font-extrabold text-[#00026E] cursor-pointer inline-flex items-center gap-1"
                        >
                          <CreditCard className="h-3.5 w-3.5" /> Pay Now
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => setSelectedBooking(bk)}
                        className="rounded-lg bg-[#00026E] hover:bg-[#0B1D8F] text-white px-3.5 py-1.5 text-xs font-bold cursor-pointer inline-flex items-center gap-1"
                      >
                        Full Details &amp; Itinerary <ArrowRight className="h-3.5 w-3.5" />
                      </button>
                      {ticketInfo.isReady && (
                        <button
                          type="button"
                          onClick={() =>
                            void downloadETicketPdf(bk, settings, {
                              withPrice: true,
                              displayCurrency: currency,
                              exchangeRateBdt: settings.exchangeRateBdt || 120,
                            })
                          }
                          className="rounded-lg border border-slate-300 bg-white hover:bg-slate-50 px-3 py-1.5 text-xs font-bold text-slate-700 cursor-pointer inline-flex items-center gap-1"
                        >
                          <Download className="h-3.5 w-3.5" /> PDF
                        </button>
                      )}
                      {bk.status !== 'completed' && bk.status !== 'cancelled' && (
                        <button
                          type="button"
                          onClick={() => void handleCancel(bk)}
                          className="rounded-lg border border-rose-200 text-rose-700 hover:bg-rose-50 px-3 py-1.5 text-xs font-bold cursor-pointer"
                        >
                          Cancel
                        </button>
                      )}
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        ) : (
          <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
                    <th className="py-3 px-4">Reference</th>
                    <th className="py-3 px-4">Itinerary</th>
                    <th className="py-3 px-4">Travel Date</th>
                    <th className="py-3 px-4">Status &amp; Payment</th>
                    <th className="py-3 px-4 text-right">Total</th>
                    <th className="py-3 px-4 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 text-sm">
                  {paginated.items.map((bk) => {
                    const ticketInfo = getCustomerTicketDisplay(bk);
                    const showCarrierQuickLinks =
                      bk.bookingType === 'flight' &&
                      (ticketInfo.isReady ||
                        bk.status === 'confirmed' ||
                        bk.status === 'checked_in' ||
                        bk.status === 'completed');
                    const carrierLinks = showCarrierQuickLinks ? resolveAirlineOfficialLinks(bk) : null;
                    return (
                      <tr key={bk.id} className="hover:bg-slate-50/70">
                        <td className="py-3.5 px-4 font-mono text-xs text-slate-900 whitespace-nowrap">
                          <div className="font-semibold">{bk.bookingRef}</div>
                          {ticketInfo.isReady ? (
                            <>
                              <div className="text-[11px] text-indigo-700">Res: {ticketInfo.reservationPnr}</div>
                              <div className="text-[11px] text-slate-600">Air: {ticketInfo.airlinePnr}</div>
                              <div className="text-[11px] text-emerald-700 font-semibold">Tkt: {ticketInfo.ticketNumber}</div>
                            </>
                          ) : (
                            bk.bookingType === 'flight' &&
                            bk.status !== 'cancelled' && (
                              <div className="text-[11px] text-amber-700 font-medium">PNR: Pending Desk Issuance</div>
                            )
                          )}
                          {carrierLinks && (
                            <div className="mt-1.5 flex flex-wrap gap-1 font-sans">
                              <a
                                href={carrierLinks.manageBookingUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-0.5 rounded bg-blue-50 hover:bg-blue-100 border border-blue-200 px-1.5 py-0.5 text-[10px] font-bold text-[#00026E]"
                              >
                                Verify {carrierLinks.airlineCode} PNR <ExternalLink className="h-2.5 w-2.5" />
                              </a>
                              <a
                                href={carrierLinks.ticketReceiptUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-0.5 rounded bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 px-1.5 py-0.5 text-[10px] font-bold text-emerald-800"
                              >
                                Airline PDF <ExternalLink className="h-2.5 w-2.5" />
                              </a>
                            </div>
                          )}
                        </td>
                        <td className="py-3.5 px-4">
                          <div className="font-semibold text-slate-900">{bk.title}</div>
                          {bk.subtitle && <div className="text-xs text-slate-600">{bk.subtitle}</div>}
                          <div className="text-xs text-slate-500">
                            {bk.bookingType.toUpperCase()} · {bk.origin ? `${bk.origin} → ${bk.destination}` : bk.destination} · {bk.travelersCount} pax
                          </div>
                        </td>
                        <td className="py-3.5 px-4 font-mono text-xs text-slate-700 tabular-nums whitespace-nowrap">
                          {bk.checkInDate}{bk.checkOutDate ? ` → ${bk.checkOutDate}` : ''}
                        </td>
                        <td className="py-3.5 px-4 whitespace-nowrap">
                          <span className={`inline-block px-2 py-0.5 rounded border text-[10px] font-bold uppercase ${STATUS_BADGE_CLASS[bk.status]}`}>
                            {STATUS_LABELS[bk.status]}
                          </span>
                          <div className="text-xs text-slate-500 capitalize mt-0.5">
                            {bk.paymentStatus} {bk.paymentMethod ? `· ${bk.paymentMethod}` : ''}
                          </div>
                        </td>
                        <td className="py-3.5 px-4 text-right font-mono font-semibold text-slate-900 tabular-nums whitespace-nowrap">
                          {formatPrice(bk.totalAmount, bk.currency)}
                        </td>
                        <td className="py-3.5 px-4 text-right whitespace-nowrap space-x-2">
                          <button
                            type="button"
                            onClick={() => setSelectedBooking(bk)}
                            className="px-3 py-1.5 text-xs font-bold bg-[#00026E] text-white rounded-md cursor-pointer"
                          >
                            Details
                          </button>
                          {bk.paymentStatus === 'unpaid' && bk.status !== 'cancelled' && onPayBooking && (
                            <button
                              type="button"
                              onClick={() => onPayBooking(bk)}
                              className="px-3 py-1.5 text-xs font-extrabold bg-[#FCCD03] text-[#00026E] rounded-md cursor-pointer"
                            >
                              Pay
                            </button>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {paginated.totalPages > 1 && (
          <div className="px-4 py-3 rounded-xl bg-white border border-slate-200 flex items-center justify-between text-xs text-slate-600">
            <span>
              Showing page {paginated.currentPage} of {paginated.totalPages} ({paginated.totalItems} total)
            </span>
            <div className="flex gap-2">
              <button
                type="button"
                disabled={paginated.currentPage <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                className="px-3 py-1.5 border border-slate-200 rounded-md font-bold disabled:opacity-40 cursor-pointer"
              >
                Previous
              </button>
              <button
                type="button"
                disabled={paginated.currentPage >= paginated.totalPages}
                onClick={() => setPage((p) => p + 1)}
                className="px-3 py-1.5 border border-slate-200 rounded-md font-bold disabled:opacity-40 cursor-pointer"
              >
                Next
              </button>
            </div>
          </div>
        )}
      </section>

      {/* FULL TRIP DETAILS & ITINERARY MODAL */}
      {selectedBooking && (() => {
        const modalTicket = getCustomerTicketDisplay(selectedBooking);
        const parsedMeta = parseItineraryMeta(selectedBooking.itineraryMeta);
        const trxRef = extractPaymentTransactionRef(selectedBooking.notes);
        const brandKey = resolvePaymentBrandKey(selectedBooking.paymentMethod);

        return (
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="receipt-title"
            className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 overflow-y-auto"
            onClick={() => setSelectedBooking(null)}
          >
            <div
              className="mti-modal-enter w-full max-w-3xl bg-white border border-slate-200 rounded-2xl p-6 sm:p-8 space-y-5 max-h-[92vh] overflow-y-auto shadow-2xl my-8"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-start justify-between gap-4 border-b border-slate-200 pb-4">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono text-xs font-extrabold text-[#00026E]">
                      {selectedBooking.bookingRef}
                    </span>
                    <span className={`px-2 py-0.5 rounded border text-[10px] font-extrabold uppercase ${STATUS_BADGE_CLASS[selectedBooking.status]}`}>
                      {STATUS_LABELS[selectedBooking.status]}
                    </span>
                  </div>
                  <h2 id="receipt-title" className="text-xl font-extrabold text-[#00026E] mt-1">
                    {selectedBooking.title}
                  </h2>
                  <p className="text-xs text-slate-500 mt-0.5">
                    {selectedBooking.origin ? `${selectedBooking.origin} → ${selectedBooking.destination}` : selectedBooking.destination} · {selectedBooking.checkInDate}
                    {selectedBooking.checkOutDate ? ` → ${selectedBooking.checkOutDate}` : ''} · {selectedBooking.travelersCount} Traveler(s)
                  </p>
                </div>
                <button
                  type="button"
                  aria-label="Close trip details"
                  onClick={() => setSelectedBooking(null)}
                  className="p-2 text-slate-500 hover:bg-slate-100 rounded-lg cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              {/* Parsed Flight Legs with Terminals & Approach Roads */}
              {parsedMeta && parsedMeta.legs.length > 0 && (
                <div className="space-y-2.5">
                  <h3 className="text-xs font-extrabold uppercase tracking-wider text-[#00026E]">
                    Flight Segments, Terminals &amp; Baggage ({parsedMeta.cabinLabel}
                    {parsedMeta.rbd ? ` · Class ${parsedMeta.rbd}` : ''})
                  </h3>
                  {parsedMeta.legs.map((leg, i) => {
                    const origInfo = resolveAirportTerminalAndRoad({
                      airportCode: leg.origin,
                      airlineCode: leg.airlineCode,
                      liveTerminal: leg.originTerminal,
                    });
                    const destInfo = resolveAirportTerminalAndRoad({
                      airportCode: leg.destination,
                      airlineCode: leg.airlineCode,
                      liveTerminal: leg.destinationTerminal,
                    });
                    return (
                      <div key={i} className="rounded-xl border border-slate-200 bg-[#F5F7FA] p-4 space-y-2.5 text-xs">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex items-center gap-2.5">
                            <AirlineLogo code={leg.airlineCode} name={leg.airline} size="sm" />
                            <div>
                              <strong className="text-[#00026E]">{leg.airline}</strong>{' '}
                              <span className="font-mono font-bold text-slate-600">{leg.flightNumber}</span>
                              {leg.aircraft && <span className="text-slate-500"> · {leg.aircraft}</span>}
                            </div>
                          </div>
                          <span className="font-bold text-slate-600 tabular-nums">
                            {formatDurationHm(leg.durationMinutes)}
                            {leg.distanceKm ? ` · ${leg.distanceKm.toLocaleString()} km` : ''}
                          </span>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                          <div className="rounded-lg bg-white border border-slate-200 p-2.5">
                            <span className="text-[10px] font-bold uppercase text-slate-400 block">
                              Departure ({leg.origin}{leg.originCity ? ` · ${leg.originCity}` : ''})
                            </span>
                            <p className="font-mono font-extrabold text-[#00026E] mt-0.5">{leg.departureTime}</p>
                            <p className="text-[11px] font-semibold text-slate-700 mt-0.5">
                              {leg.originTerminal || origInfo.terminal}
                            </p>
                            <p className="text-[10px] text-slate-500">
                              {leg.originTerminalRoad || origInfo.road}
                            </p>
                          </div>
                          <div className="rounded-lg bg-white border border-slate-200 p-2.5">
                            <span className="text-[10px] font-bold uppercase text-slate-400 block">
                              Arrival ({leg.destination}{leg.destinationCity ? ` · ${leg.destinationCity}` : ''})
                            </span>
                            <p className="font-mono font-extrabold text-[#00026E] mt-0.5">{leg.arrivalTime}</p>
                            <p className="text-[11px] font-semibold text-slate-700 mt-0.5">
                              {leg.destinationTerminal || destInfo.terminal}
                            </p>
                            <p className="text-[10px] text-slate-500">
                              {leg.destinationTerminalRoad || destInfo.road}
                            </p>
                          </div>
                        </div>

                        <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-600">
                          <span>Baggage: {leg.baggage || parsedMeta.checkedBaggage} · Carry-on: {parsedMeta.carryOn}</span>
                          {leg.layoverNote && <span className="font-semibold text-amber-700">{leg.layoverNote}</span>}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}

              {/* Passenger Manifest */}
              {selectedBooking.passengers && selectedBooking.passengers.length > 0 && (
                <div className="space-y-2">
                  <h3 className="text-xs font-extrabold uppercase tracking-wider text-[#00026E]">
                    Passenger Manifest ({selectedBooking.passengers.length})
                  </h3>
                  <div className="overflow-x-auto rounded-xl border border-slate-200">
                    <table className="w-full text-xs text-left">
                      <thead className="bg-slate-50 text-slate-500">
                        <tr>
                          <th className="p-2.5">Traveler</th>
                          <th className="p-2.5">Type</th>
                          <th className="p-2.5">Passport / ID</th>
                          <th className="p-2.5">DOB / Nationality</th>
                          <th className="p-2.5">Preferences</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {selectedBooking.passengers.map((p, idx) => (
                          <tr key={idx}>
                            <td className="p-2.5 font-bold text-[#00026E]">
                              {p.title} {p.firstName} {p.lastName}
                            </td>
                            <td className="p-2.5 font-semibold text-slate-600">{p.paxType}</td>
                            <td className="p-2.5 font-mono text-slate-700">
                              {p.passportNumber || 'N/A'}
                              {p.passportExpiry ? ` (Exp: ${p.passportExpiry})` : ''}
                            </td>
                            <td className="p-2.5 text-slate-600">
                              {p.dob || 'N/A'} · {p.nationality || 'Bangladesh'}
                            </td>
                            <td className="p-2.5 text-slate-600">
                              {[p.seatPreference, p.mealPreference, p.frequentFlyer].filter(Boolean).join(' · ') || 'Standard'}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}

              {/* Flight PNR & Official Carrier Verification */}
              {(selectedBooking.bookingType === 'flight' || modalTicket.isReady) && (
                <>
                  <div className="rounded-xl border border-indigo-200 bg-indigo-50/60 p-4 space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="text-[11px] font-extrabold uppercase tracking-wider text-indigo-900">
                        Flight PNR &amp; Ticket Credentials
                      </span>
                      <span
                        className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase ${
                          modalTicket.deliveryStatus === 'delivered'
                            ? 'bg-emerald-100 text-emerald-800'
                            : modalTicket.deliveryStatus === 'issued'
                              ? 'bg-indigo-100 text-indigo-800'
                              : 'bg-amber-100 text-amber-800'
                        }`}
                      >
                        {modalTicket.deliveryStatus === 'delivered'
                          ? 'Ticket Delivered'
                          : modalTicket.deliveryStatus === 'issued'
                            ? 'PNR Issued'
                            : 'Pending Issuance'}
                      </span>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-xs">
                      <div>
                        <span className="text-slate-500 block">Reservation PNR</span>
                        <span className="font-mono font-bold text-slate-900">{modalTicket.reservationPnr}</span>
                      </div>
                      <div>
                        <span className="text-slate-500 block">Airline PNR</span>
                        <span className="font-mono font-bold text-slate-900">{modalTicket.airlinePnr}</span>
                      </div>
                      <div>
                        <span className="text-slate-500 block">E-Ticket #</span>
                        <span className={`font-mono font-bold break-all ${modalTicket.isReady ? 'text-emerald-700' : 'text-amber-700'}`}>
                          {modalTicket.ticketNumber}
                        </span>
                      </div>
                    </div>
                  </div>

                  <AirlineVerificationPanel
                    booking={selectedBooking}
                    compact
                    onDownloadPdf={(withPrice) =>
                      void downloadETicketPdf(selectedBooking, settings, {
                        withPrice,
                        displayCurrency: currency,
                        exchangeRateBdt: settings.exchangeRateBdt || 120,
                      })
                    }
                  />
                </>
              )}

              {/* Payment & Add-ons Summary */}
              <div className="rounded-xl border border-slate-200 p-4 space-y-3 text-xs">
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-3">
                  <div className="flex items-center gap-2.5">
                    <PaymentLogo id={brandKey} size="md" />
                    <div>
                      <span className="text-[10px] font-bold uppercase text-slate-400 block">Payment Channel</span>
                      <p className="font-extrabold text-[#00026E]">
                        {selectedBooking.paymentMethod || 'Pending Gateway Selection'}
                        {trxRef ? ` · ${trxRef}` : ''}
                      </p>
                    </div>
                  </div>
                  <span className="px-2.5 py-1 rounded-md bg-slate-100 font-bold uppercase text-[10px] text-slate-800">
                    {selectedBooking.paymentStatus}
                  </span>
                </div>

                {selectedBooking.addonsSummary && (
                  <div className="flex justify-between gap-4">
                    <span className="text-slate-500">Protection &amp; Add-ons</span>
                    <span className="text-slate-800 font-semibold text-right">{selectedBooking.addonsSummary}</span>
                  </div>
                )}

                <div className="space-y-1.5">
                  <div className="flex justify-between text-slate-600">
                    <span>Base Fare / Rate</span>
                    <span className="font-mono tabular-nums">{formatPrice(selectedBooking.baseAmount, selectedBooking.currency)}</span>
                  </div>
                  <div className="flex justify-between text-slate-600">
                    <span>Service &amp; Markup</span>
                    <span className="font-mono tabular-nums">{formatPrice(selectedBooking.markupAmount, selectedBooking.currency)}</span>
                  </div>
                  <div className="flex justify-between text-slate-600">
                    <span>Taxes &amp; Airport Surcharges</span>
                    <span className="font-mono tabular-nums">{formatPrice(selectedBooking.taxAmount, selectedBooking.currency)}</span>
                  </div>
                  {(selectedBooking.discountAmount ?? 0) > 0 && (
                    <div className="flex justify-between text-emerald-700 font-bold">
                      <span>Promo Discount {selectedBooking.promoCode ? `(${selectedBooking.promoCode})` : ''}</span>
                      <span className="font-mono tabular-nums">-{formatPrice(selectedBooking.discountAmount ?? 0, selectedBooking.currency)}</span>
                    </div>
                  )}
                  <div className="flex justify-between pt-2 border-t border-slate-200 text-sm font-extrabold text-[#00026E]">
                    <span>Total Amount</span>
                    <span className="font-mono tabular-nums">{formatPrice(selectedBooking.totalAmount, selectedBooking.currency)}</span>
                  </div>
                </div>
              </div>

              {selectedBooking.notes && (
                <div className="rounded-xl bg-slate-50 border border-slate-200 p-3 text-xs text-slate-600">
                  <span className="font-bold text-slate-800 block mb-0.5">Remarks &amp; Gateway Notes</span>
                  {selectedBooking.notes}
                </div>
              )}

              <div className="flex flex-wrap items-center justify-end gap-2 pt-2">
                {selectedBooking.paymentStatus === 'unpaid' && selectedBooking.status !== 'cancelled' && onPayBooking && (
                  <button
                    type="button"
                    onClick={() => {
                      const bk = selectedBooking;
                      setSelectedBooking(null);
                      onPayBooking(bk);
                    }}
                    className="mti-cta-sheen px-4 py-2 bg-[#FCCD03] hover:bg-[#eab308] text-[#00026E] text-xs font-extrabold rounded-lg flex items-center gap-1.5 cursor-pointer"
                  >
                    <CreditCard className="w-3.5 h-3.5" /> Pay Now
                  </button>
                )}
                {modalTicket.isReady && (
                  <>
                    <button
                      type="button"
                      onClick={() =>
                        void downloadETicketPdf(selectedBooking, settings, {
                          withPrice: true,
                          displayCurrency: currency,
                          exchangeRateBdt: settings.exchangeRateBdt || 120,
                        })
                      }
                      className="px-3.5 py-2 bg-[#FCCD03] hover:bg-[#eab308] text-[#00026E] text-xs font-extrabold rounded-lg flex items-center gap-1.5 cursor-pointer"
                    >
                      <Download className="w-3.5 h-3.5" /> PDF (With Price)
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        void downloadETicketPdf(selectedBooking, settings, {
                          withPrice: false,
                          displayCurrency: currency,
                          exchangeRateBdt: settings.exchangeRateBdt || 120,
                        })
                      }
                      className="px-3.5 py-2 border border-[#00026E] text-[#00026E] text-xs font-bold rounded-lg flex items-center gap-1.5 cursor-pointer"
                    >
                      <FileText className="w-3.5 h-3.5" /> PDF (Without Price)
                    </button>
                  </>
                )}
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="px-4 py-2 border border-slate-300 text-slate-800 text-xs font-semibold rounded-lg flex items-center gap-1.5 cursor-pointer"
                >
                  <Printer className="w-3.5 h-3.5" /> Print
                </button>
                <button
                  type="button"
                  onClick={() => setSelectedBooking(null)}
                  className="px-4 py-2 bg-[#00026E] text-white text-xs font-bold rounded-lg cursor-pointer"
                >
                  Done
                </button>
              </div>
            </div>
          </div>
        );
      })()}
    </div>
  );
}
