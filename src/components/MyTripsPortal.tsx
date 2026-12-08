import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Download, FileText, Printer, RefreshCw, Search, X } from 'lucide-react';
import { useAuth } from '../context/AuthContext.tsx';
import {
  filterAndPaginate,
  formatCurrency,
  formatUserFacingError,
  getCustomerTicketDisplay,
} from '../lib/businessLogic.ts';
import { downloadETicketPdf } from '../lib/eticketPdf.ts';
import {
  cancelBookingCustomer,
  fetchUserBookings,
  updateOwnProfile,
} from '../lib/firestoreService.ts';
import { AviationLoader, InlineSpinner } from './BrandEmblems.tsx';
import type { Booking } from '../lib/types.ts';

interface MyTripsPortalProps {
  onOpenAuth: () => void;
  onGoToBook: () => void;
}

const STATUS_LABELS: Record<Booking['status'], string> = {
  pending: 'Pending Review',
  confirmed: 'Confirmed',
  checked_in: 'Checked In',
  completed: 'Completed',
  cancelled: 'Cancelled',
};

const STATUS_TEXT_CLASS: Record<Booking['status'], string> = {
  pending: 'text-amber-700',
  confirmed: 'text-emerald-700',
  checked_in: 'text-blue-700',
  completed: 'text-slate-700',
  cancelled: 'text-red-700',
};

export function MyTripsPortal({ onOpenAuth, onGoToBook }: MyTripsPortalProps) {
  const { authReady, firebaseUser, userProfile, settings, currency, refreshProfile } = useAuth();
  const [bookings, setBookings] = useState<Booking[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Filters & Pagination
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [typeFilter, setTypeFilter] = useState<string>('all');
  const [page, setPage] = useState(1);

  // Receipt Modal
  const [selectedBooking, setSelectedBooking] = useState<Booking | null>(null);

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
          b.destination,
          b.customerName,
          b.provider,
        ],
        filterFn: (b) => {
          if (statusFilter !== 'all' && b.status !== statusFilter) return false;
          if (typeFilter !== 'all' && b.bookingType !== typeFilter) return false;
          return true;
        },
        page,
        pageSize: 6,
      }),
    [bookings, search, statusFilter, typeFilter, page],
  );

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
        <div className="bg-white border border-slate-200 rounded-xl p-10 text-center space-y-4">
          <h1 className="text-2xl font-bold text-slate-900">Sign in to view your reservations</h1>
          <p className="text-sm text-slate-600 max-w-md mx-auto">
            Access live itinerary records, download booking invoices, and manage traveler contact details.
          </p>
          <div className="pt-2">
            <button
              type="button"
              onClick={onOpenAuth}
              className="px-5 py-2.5 bg-slate-900 hover:bg-slate-800 text-white text-sm font-semibold rounded-lg cursor-pointer"
            >
              Sign In or Register
            </button>
          </div>
        </div>
      </section>
    );
  }

  return (
    <section className="max-w-7xl mx-auto px-4 sm:px-6 py-10 space-y-8">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 border-b border-slate-200 pb-6">
        <div>
          <p className="text-xs font-medium text-slate-500">
            Traveler Account · {userProfile?.email || firebaseUser.email}
          </p>
          <h1 className="text-2xl sm:text-3xl font-bold text-slate-900 mt-1">
            My Trips & Invoices
          </h1>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={() => setProfileOpen((p) => !p)}
            className="px-4 py-2 text-xs font-semibold border border-slate-300 bg-white hover:bg-slate-50 text-slate-800 rounded-lg cursor-pointer"
          >
            {profileOpen ? 'Close Profile' : 'Edit Profile'}
          </button>
          <button
            type="button"
            onClick={() => void loadBookings()}
            className="px-4 py-2 text-xs font-semibold border border-slate-300 bg-white hover:bg-slate-50 text-slate-800 rounded-lg flex items-center gap-1.5 cursor-pointer"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            Refresh
          </button>
          <button
            type="button"
            onClick={onGoToBook}
            className="px-4 py-2 text-xs font-semibold bg-blue-700 hover:bg-blue-800 text-white rounded-lg cursor-pointer"
          >
            New Booking
          </button>
        </div>
      </div>

      {/* Traveler Profile Editor */}
      {profileOpen && (
        <form
          onSubmit={(e) => void handleSaveProfile(e)}
          className="bg-white border border-slate-200 rounded-xl p-6 space-y-4"
        >
          <div className="flex items-center justify-between">
            <h2 className="text-base font-bold text-slate-900">Traveler Profile & Company Details</h2>
            {profileMessage && (
              <span className="text-xs font-medium text-emerald-700">{profileMessage}</span>
            )}
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label htmlFor="prof-name" className="block text-xs font-medium text-slate-700 mb-1">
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
              <label htmlFor="prof-phone" className="block text-xs font-medium text-slate-700 mb-1">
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
              <label htmlFor="prof-comp" className="block text-xs font-medium text-slate-700 mb-1">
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
              className="inline-flex items-center gap-1.5 px-4 py-2 bg-[#00026E] hover:bg-[#0B1D8F] text-white text-xs font-semibold rounded-lg cursor-pointer disabled:opacity-60"
            >
              {savingProfile && <InlineSpinner size="xs" tone="gold" />}
              <span>{savingProfile ? 'Saving Profile...' : 'Save Profile'}</span>
            </button>
          </div>
        </form>
      )}

      {error && (
        <div role="alert" className="p-4 rounded-lg bg-red-50 border border-red-200 text-sm text-red-800">
          {error}
        </div>
      )}

      {/* Search & Filters */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="relative flex-1 min-w-[240px] max-w-md">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
          <input
            type="search"
            aria-label="Search bookings by reference or destination"
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
            placeholder="Search reference, PNR, ticket #, airline, or destination..."
            className="w-full pl-9 pr-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
          />
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <select
            aria-label="Filter bookings by type"
            value={typeFilter}
            onChange={(e) => {
              setTypeFilter(e.target.value);
              setPage(1);
            }}
            className="px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
          >
            <option value="all">All Types</option>
            <option value="flight">Flights</option>
            <option value="hotel">Hotels</option>
            <option value="package">Packages</option>
          </select>

          <select
            aria-label="Filter bookings by status"
            value={statusFilter}
            onChange={(e) => {
              setStatusFilter(e.target.value);
              setPage(1);
            }}
            className="px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
          >
            <option value="all">All Statuses</option>
            <option value="pending">Pending Review</option>
            <option value="confirmed">Confirmed</option>
            <option value="checked_in">Checked In</option>
            <option value="completed">Completed</option>
            <option value="cancelled">Cancelled</option>
          </select>
        </div>
      </div>

      {/* Table / Empty / Loading */}
      {loading ? (
        <AviationLoader
          mode="general"
          title="Loading your travel reservations & e-tickets..."
          subtitle="Syncing booking statuses, PNR codes, and issued tickets."
          compact
        />
      ) : paginated.items.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-xl p-12 text-center space-y-3">
          <h2 className="text-lg font-bold text-slate-900">No reservations found</h2>
          <p className="text-sm text-slate-600">
            {bookings.length === 0
              ? 'You have not placed any flight, hotel, or package bookings yet.'
              : 'No bookings match your current search or filter settings.'}
          </p>
          <button
            type="button"
            onClick={onGoToBook}
            className="px-4 py-2 bg-blue-700 hover:bg-blue-800 text-white text-xs font-semibold rounded-lg cursor-pointer"
          >
            Search Live Flights & Hotels
          </button>
        </div>
      ) : (
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
                  <th className="py-3 px-4">Reference</th>
                  <th className="py-3 px-4">Itinerary</th>
                  <th className="py-3 px-4">Travel Date</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4 text-right">Total</th>
                  <th className="py-3 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 text-sm">
                {paginated.items.map((bk) => {
                  const ticketInfo = getCustomerTicketDisplay(bk);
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
                    </td>
                    <td className="py-3.5 px-4">
                      <div className="font-semibold text-slate-900">{bk.title}</div>
                      {bk.subtitle && (
                        <div className="text-xs text-slate-600">{bk.subtitle}</div>
                      )}
                      <div className="text-xs text-slate-500">
                        {bk.bookingType.toUpperCase()} · {bk.origin ? `${bk.origin} → ${bk.destination}` : bk.destination} · {bk.travelersCount} pax
                      </div>
                    </td>
                    <td className="py-3.5 px-4 font-mono text-xs text-slate-700 tabular-nums whitespace-nowrap">
                      {bk.checkInDate}{bk.checkOutDate ? ` → ${bk.checkOutDate}` : ''}
                    </td>
                    <td className="py-3.5 px-4 whitespace-nowrap">
                      <span className={`text-xs font-semibold ${STATUS_TEXT_CLASS[bk.status]}`}>
                        {STATUS_LABELS[bk.status]}
                      </span>
                      <div className="text-xs text-slate-500 capitalize">{bk.paymentStatus}</div>
                    </td>
                    <td className="py-3.5 px-4 text-right font-mono font-semibold text-slate-900 tabular-nums whitespace-nowrap">
                      {formatCurrency(bk.totalAmount, bk.currency)}
                    </td>
                    <td className="py-3.5 px-4 text-right whitespace-nowrap space-x-2">
                      <button
                        type="button"
                        onClick={() => setSelectedBooking(bk)}
                        className="px-3 py-1.5 text-xs font-medium border border-slate-200 hover:bg-slate-100 rounded-md cursor-pointer"
                      >
                        Receipt
                      </button>
                      {bk.status !== 'completed' && bk.status !== 'cancelled' && (
                        <button
                          type="button"
                          onClick={() => void handleCancel(bk)}
                          className="px-3 py-1.5 text-xs font-medium text-red-700 hover:bg-red-50 border border-red-200 rounded-md cursor-pointer"
                        >
                          Cancel
                        </button>
                      )}
                    </td>
                  </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {paginated.totalPages > 1 && (
            <div className="px-4 py-3 border-t border-slate-200 flex items-center justify-between text-xs text-slate-600">
              <span>
                Showing page {paginated.currentPage} of {paginated.totalPages} ({paginated.totalItems} total)
              </span>
              <div className="flex gap-2">
                <button
                  type="button"
                  disabled={paginated.currentPage <= 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  className="px-3 py-1.5 border border-slate-200 rounded-md disabled:opacity-40 cursor-pointer"
                >
                  Previous
                </button>
                <button
                  type="button"
                  disabled={paginated.currentPage >= paginated.totalPages}
                  onClick={() => setPage((p) => p + 1)}
                  className="px-3 py-1.5 border border-slate-200 rounded-md disabled:opacity-40 cursor-pointer"
                >
                  Next
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Receipt / Itinerary Modal */}
      {selectedBooking && (() => {
        const modalTicket = getCustomerTicketDisplay(selectedBooking);
        return (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="receipt-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/55 p-4"
        >
          <div className="w-full max-w-lg bg-white border border-slate-200 rounded-xl p-6 sm:p-8 space-y-5 max-h-[90vh] overflow-y-auto">
            <div className="flex items-start justify-between">
              <div>
                <p className="text-xs font-mono text-slate-500">{selectedBooking.bookingRef}</p>
                <h2 id="receipt-title" className="text-xl font-bold text-slate-900 mt-1">
                  Reservation Invoice &amp; E-Ticket
                </h2>
              </div>
              <button
                type="button"
                aria-label="Close invoice"
                onClick={() => setSelectedBooking(null)}
                className="p-2 text-slate-500 hover:bg-slate-100 rounded-lg cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {(selectedBooking.bookingType === 'flight' || modalTicket.isReady) && (
              <div className="rounded-lg border border-indigo-200 bg-indigo-50/60 p-3.5 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-indigo-900">
                    Flight PNR &amp; Ticket Details
                  </span>
                  <span className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase ${
                    modalTicket.deliveryStatus === 'delivered'
                      ? 'bg-emerald-100 text-emerald-800'
                      : modalTicket.deliveryStatus === 'issued'
                        ? 'bg-indigo-100 text-indigo-800'
                        : 'bg-amber-100 text-amber-800'
                  }`}>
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
                    <span className="font-mono font-bold text-slate-900">
                      {modalTicket.reservationPnr}
                    </span>
                  </div>
                  <div>
                    <span className="text-slate-500 block">Airline PNR</span>
                    <span className="font-mono font-bold text-slate-900">
                      {modalTicket.airlinePnr}
                    </span>
                  </div>
                  <div>
                    <span className="text-slate-500 block">E-Ticket #</span>
                    <span className={`font-mono font-bold break-all ${modalTicket.isReady ? 'text-emerald-700' : 'text-amber-700'}`}>
                      {modalTicket.ticketNumber}
                    </span>
                  </div>
                </div>
              </div>
            )}

            <div className="border-y border-slate-200 py-4 space-y-2 text-sm">
              <div className="flex justify-between gap-4">
                <span className="text-slate-500">Itinerary</span>
                <span className="font-semibold text-slate-900 text-right">{selectedBooking.title}</span>
              </div>
              {selectedBooking.subtitle && (
                <div className="flex justify-between gap-4">
                  <span className="text-slate-500">Cabin / Details</span>
                  <span className="text-slate-700 text-right text-xs">{selectedBooking.subtitle}</span>
                </div>
              )}
              <div className="flex justify-between gap-4">
                <span className="text-slate-500">Traveler</span>
                <span className="text-slate-900 text-right">{selectedBooking.customerName} ({selectedBooking.travelersCount} pax)</span>
              </div>
              <div className="flex justify-between gap-4">
                <span className="text-slate-500">Route / Destination</span>
                <span className="text-slate-900 text-right">
                  {selectedBooking.origin ? `${selectedBooking.origin} → ${selectedBooking.destination}` : selectedBooking.destination}
                </span>
              </div>
              <div className="flex justify-between gap-4">
                <span className="text-slate-500">Travel Dates</span>
                <span className="font-mono text-slate-900 text-right">
                  {selectedBooking.checkInDate}{selectedBooking.checkOutDate ? ` → ${selectedBooking.checkOutDate}` : ''}
                </span>
              </div>
              {selectedBooking.addonsSummary && (
                <div className="flex justify-between gap-4">
                  <span className="text-slate-500">Add-ons</span>
                  <span className="text-slate-700 text-right text-xs">{selectedBooking.addonsSummary}</span>
                </div>
              )}
              <div className="flex justify-between gap-4">
                <span className="text-slate-500">Status</span>
                <span className={`font-semibold ${STATUS_TEXT_CLASS[selectedBooking.status]}`}>
                  {STATUS_LABELS[selectedBooking.status]} ({selectedBooking.paymentStatus})
                </span>
              </div>
            </div>

            {selectedBooking.notes && (
              <div className="rounded-lg bg-slate-50 border border-slate-200 p-3 text-xs text-slate-600">
                <span className="font-semibold text-slate-800 block mb-0.5">Remarks &amp; Segment Notes</span>
                {selectedBooking.notes}
              </div>
            )}

            <div className="space-y-1.5 text-sm">
              <div className="flex justify-between text-slate-600">
                <span>Base Fare / Rate</span>
                <span className="font-mono tabular-nums">
                  {formatCurrency(selectedBooking.baseAmount, selectedBooking.currency)}
                </span>
              </div>
              <div className="flex justify-between text-slate-600">
                <span>Service & Markup</span>
                <span className="font-mono tabular-nums">
                  {formatCurrency(selectedBooking.markupAmount, selectedBooking.currency)}
                </span>
              </div>
              <div className="flex justify-between text-slate-600">
                <span>Tax</span>
                <span className="font-mono tabular-nums">
                  {formatCurrency(selectedBooking.taxAmount, selectedBooking.currency)}
                </span>
              </div>
              {(selectedBooking.discountAmount ?? 0) > 0 && (
                <div className="flex justify-between text-emerald-700 font-medium">
                  <span>Promo Discount {selectedBooking.promoCode ? `(${selectedBooking.promoCode})` : ''}</span>
                  <span className="font-mono tabular-nums">
                    -{formatCurrency(selectedBooking.discountAmount ?? 0, selectedBooking.currency)}
                  </span>
                </div>
              )}
              <div className="flex justify-between pt-2 border-t border-slate-200 font-bold text-slate-900">
                <span>Total</span>
                <span className="font-mono tabular-nums">
                  {formatCurrency(selectedBooking.totalAmount, selectedBooking.currency)}
                </span>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-end gap-2 pt-2">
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
                    <Download className="w-3.5 h-3.5" />
                    PDF (With Price)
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
                    <FileText className="w-3.5 h-3.5" />
                    PDF (Without Price)
                  </button>
                </>
              )}
              <button
                type="button"
                onClick={() => window.print()}
                className="px-4 py-2 border border-slate-300 text-slate-800 text-xs font-semibold rounded-lg flex items-center gap-1.5 cursor-pointer"
              >
                <Printer className="w-3.5 h-3.5" />
                Print Invoice
              </button>
              <button
                type="button"
                onClick={() => setSelectedBooking(null)}
                className="px-4 py-2 bg-slate-900 text-white text-xs font-semibold rounded-lg cursor-pointer"
              >
                Done
              </button>
            </div>
          </div>
        </div>
        );
      })()}
    </section>
  );
}
