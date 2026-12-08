import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Printer, RefreshCw, Search, X } from 'lucide-react';
import { useAuth } from '../context/AuthContext.tsx';
import { filterAndPaginate, formatCurrency } from '../lib/businessLogic.ts';
import {
  cancelBookingCustomer,
  fetchUserBookings,
  updateOwnProfile,
} from '../lib/firestoreService.ts';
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
  const { authReady, firebaseUser, userProfile, refreshProfile } = useAuth();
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
      setError(err instanceof Error ? err.message : 'Unable to load bookings.');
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
        searchFields: (b) => [b.bookingRef, b.title, b.destination, b.customerName, b.provider],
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
    try {
      await cancelBookingCustomer(bk.id, 'Cancelled by traveler from My Trips');
      await loadBookings();
      setSelectedBooking(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to cancel booking.');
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
      setError(err instanceof Error ? err.message : 'Unable to update profile.');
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
              className="px-4 py-2 bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold rounded-lg cursor-pointer disabled:opacity-60"
            >
              {savingProfile ? 'Saving...' : 'Save Profile'}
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
            placeholder="Search reference, hotel, airline, or destination..."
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
        <div className="space-y-3" aria-busy="true">
          {[1, 2, 3].map((i) => (
            <div key={i} className="h-16 rounded-lg bg-slate-100 animate-pulse border border-slate-200" />
          ))}
        </div>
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
                {paginated.items.map((bk) => (
                  <tr key={bk.id} className="hover:bg-slate-50/70">
                    <td className="py-3.5 px-4 font-mono text-xs font-semibold text-slate-900 whitespace-nowrap">
                      {bk.bookingRef}
                    </td>
                    <td className="py-3.5 px-4">
                      <div className="font-semibold text-slate-900">{bk.title}</div>
                      <div className="text-xs text-slate-500">
                        {bk.bookingType.toUpperCase()} · {bk.destination} · {bk.travelersCount} pax
                      </div>
                    </td>
                    <td className="py-3.5 px-4 font-mono text-xs text-slate-700 tabular-nums whitespace-nowrap">
                      {bk.checkInDate}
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
                ))}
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
      {selectedBooking && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="receipt-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/55 p-4"
        >
          <div className="w-full max-w-lg bg-white border border-slate-200 rounded-xl p-6 sm:p-8 space-y-5">
            <div className="flex items-start justify-between">
              <div>
                <p className="text-xs font-mono text-slate-500">{selectedBooking.bookingRef}</p>
                <h2 id="receipt-title" className="text-xl font-bold text-slate-900 mt-1">
                  Reservation Invoice
                </h2>
              </div>
              <button
                type="button"
                aria-label="Close invoice"
                onClick={() => setSelectedBooking(null)}
                className="p-2 text-slate-500 hover:bg-slate-100 rounded-lg"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="border-y border-slate-200 py-4 space-y-2 text-sm">
              <div className="flex justify-between">
                <span className="text-slate-500">Itinerary</span>
                <span className="font-semibold text-slate-900 text-right">{selectedBooking.title}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Traveler</span>
                <span className="text-slate-900">{selectedBooking.customerName}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Destination</span>
                <span className="text-slate-900">{selectedBooking.destination}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Start Date</span>
                <span className="font-mono text-slate-900">{selectedBooking.checkInDate}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Status</span>
                <span className={`font-semibold ${STATUS_TEXT_CLASS[selectedBooking.status]}`}>
                  {STATUS_LABELS[selectedBooking.status]} ({selectedBooking.paymentStatus})
                </span>
              </div>
            </div>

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
              <div className="flex justify-between pt-2 border-t border-slate-200 font-bold text-slate-900">
                <span>Total</span>
                <span className="font-mono tabular-nums">
                  {formatCurrency(selectedBooking.totalAmount, selectedBooking.currency)}
                </span>
              </div>
            </div>

            <div className="flex items-center justify-end gap-3 pt-2">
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
      )}
    </section>
  );
}
