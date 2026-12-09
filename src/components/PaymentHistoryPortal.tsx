import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ArrowRight,
  BedDouble,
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
  Plane,
  Printer,
  Receipt,
  RefreshCw,
  Search,
  ShieldCheck,
  Sparkles,
  Wallet,
  X,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext.tsx';
import { resolveAirlineOfficialLinks } from '../lib/airlineLinks.ts';
import {
  computePaymentLedgerSummary,
  extractPaymentTransactionRef,
  filterAndPaginate,
  formatUserFacingError,
  getCustomerTicketDisplay,
  resolvePaymentBrandKey,
} from '../lib/businessLogic.ts';
import { downloadETicketPdf } from '../lib/eticketPdf.ts';
import { fetchUserBookings } from '../lib/firestoreService.ts';
import type { Booking, BookingType } from '../lib/types.ts';
import { AirlineVerificationPanel } from './AirlineVerificationPanel.tsx';
import { AnimatedSelectField } from './AnimatedFormControls.tsx';
import { AviationLoader, InlineSpinner } from './BrandEmblems.tsx';
import { PaymentLogo } from './PaymentLogos.tsx';

interface PaymentHistoryPortalProps {
  onOpenAuth: () => void;
  onPayBooking: (booking: Booking) => void;
  onGoToTrips: () => void;
  onGoToBook: () => void;
}

const BOOKING_TYPE_ICON: Record<BookingType, typeof Plane> = {
  flight: Plane,
  hotel: BedDouble,
  tour: Compass,
  package: Compass,
  giftcard: Gift,
};

function formatTimestampDisplay(raw: string | number | undefined): string {
  if (!raw) return 'Recent';
  const d = new Date(raw);
  if (Number.isNaN(d.getTime())) return String(raw);
  return d.toLocaleString('en-GB', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function getPaymentStatusBadge(status: Booking['paymentStatus'], bookingStatus: Booking['status']) {
  if (status === 'paid') {
    return {
      label: 'Paid & Settled',
      cls: 'bg-emerald-50 text-emerald-800 border-emerald-200',
    };
  }
  if (status === 'refunded') {
    return {
      label: 'Refunded',
      cls: 'bg-slate-100 text-slate-700 border-slate-300',
    };
  }
  if (bookingStatus === 'cancelled') {
    return {
      label: 'Cancelled',
      cls: 'bg-rose-50 text-rose-800 border-rose-200',
    };
  }
  return {
    label: 'Pending Payment',
    cls: 'bg-amber-50 text-amber-800 border-amber-200',
  };
}

export function PaymentHistoryPortal({
  onOpenAuth,
  onPayBooking,
  onGoToTrips,
  onGoToBook,
}: PaymentHistoryPortalProps) {
  const { authReady, firebaseUser, userProfile, settings, currency, formatPrice } = useAuth();
  const [bookings, setBookings] = useState<Booking[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'paid' | 'unpaid' | 'refunded'>('all');
  const [channelFilter, setChannelFilter] = useState<string>('all');
  const [page, setPage] = useState(1);

  const [selectedReceipt, setSelectedReceipt] = useState<Booking | null>(null);
  const [copiedKey, setCopiedKey] = useState('');

  const loadPayments = useCallback(async () => {
    if (!firebaseUser) return;
    setLoading(true);
    setError('');
    try {
      const data = await fetchUserBookings(firebaseUser.uid);
      setBookings(data);
    } catch (err) {
      setError(formatUserFacingError(err, 'Unable to load payment history.'));
    } finally {
      setLoading(false);
    }
  }, [firebaseUser]);

  useEffect(() => {
    if (authReady && firebaseUser) {
      void loadPayments();
    }
  }, [authReady, firebaseUser, loadPayments]);

  const summary = useMemo(() => computePaymentLedgerSummary(bookings), [bookings]);

  const maxChannelCount = useMemo(
    () => Math.max(1, ...summary.channelBreakdown.map((c) => c.count)),
    [summary.channelBreakdown],
  );

  const paginated = useMemo(
    () =>
      filterAndPaginate({
        items: bookings,
        search,
        searchFields: (b) => [
          b.bookingRef,
          b.title,
          b.destination,
          b.paymentMethod ?? '',
          b.promoCode ?? '',
          b.notes ?? '',
          b.reservationPnr ?? '',
          b.airlinePnr ?? '',
          b.ticketNumber ?? '',
        ],
        filterFn: (b) => {
          if (statusFilter !== 'all' && b.paymentStatus !== statusFilter) return false;
          if (channelFilter !== 'all') {
            const brand = resolvePaymentBrandKey(b.paymentMethod);
            if (channelFilter === 'card') {
              if (!['visa', 'mastercard', 'amex', 'nexus', 'other', 'card'].includes(brand)) return false;
            } else if (channelFilter === 'bank') {
              if (!['npsb', 'netbanking', 'brac', 'ebl'].includes(brand)) return false;
            } else if (channelFilter === 'mfs') {
              if (!['bkash', 'nagad', 'rocket', 'upay', 'tap'].includes(brand)) return false;
            } else if (brand !== channelFilter) {
              return false;
            }
          }
          return true;
        },
        page,
        pageSize: 6,
      }),
    [bookings, search, statusFilter, channelFilter, page],
  );

  const handleCopy = (key: string, value: string) => {
    void navigator.clipboard?.writeText(value);
    setCopiedKey(key);
    setTimeout(() => setCopiedKey(''), 1800);
  };

  const handleExportCsv = () => {
    const header = [
      'BookingRef',
      'Date',
      'Service',
      'Route',
      'PaymentMethod',
      'TransactionRef',
      'PaymentStatus',
      'BaseAmount',
      'MarkupAndFees',
      'Tax',
      'Discount',
      'PromoCode',
      'TotalAmount',
      'Currency',
    ];
    const rows = bookings.map((b) => [
      b.bookingRef,
      b.updatedAt || b.createdAt,
      b.title,
      b.origin ? `${b.origin} -> ${b.destination}` : b.destination,
      b.paymentMethod || 'Pending',
      extractPaymentTransactionRef(b.notes) || '-',
      b.paymentStatus,
      b.baseAmount,
      b.markupAmount,
      b.taxAmount,
      b.discountAmount ?? 0,
      b.promoCode || '-',
      b.totalAmount,
      b.currency,
    ]);
    const csv = [header, ...rows]
      .map((r) => r.map((v) => `"${String(v ?? '').replace(/"/g, '""')}"`).join(','))
      .join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `mti-payment-history-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  if (!firebaseUser) {
    return (
      <section className="max-w-3xl mx-auto px-4 sm:px-6 py-16">
        <div className="mti-panel-enter bg-white border border-slate-200 rounded-2xl p-10 text-center space-y-4 shadow-sm">
          <span className="h-14 w-14 rounded-2xl bg-[#00026E] text-[#FCCD03] mx-auto flex items-center justify-center">
            <Receipt className="h-7 w-7" />
          </span>
          <h1 className="text-2xl font-extrabold text-[#00026E]">Sign in to view your Payment History</h1>
          <p className="text-sm text-slate-600 max-w-md mx-auto">
            Access itemized payment receipts, mobile wallet &amp; card transaction references, promo savings, and official e-ticket invoices.
          </p>
          <div className="pt-2 flex flex-wrap justify-center gap-3">
            <button
              type="button"
              onClick={onOpenAuth}
              className="mti-cta-sheen px-6 py-2.5 bg-[#00026E] hover:bg-[#0B1D8F] text-white text-sm font-extrabold rounded-xl cursor-pointer"
            >
              Sign In or Register
            </button>
            <button
              type="button"
              onClick={onGoToBook}
              className="px-5 py-2.5 border border-slate-300 bg-white hover:bg-slate-50 text-slate-800 text-sm font-bold rounded-xl cursor-pointer"
            >
              Explore Flights &amp; Hotels
            </button>
          </div>
        </div>
      </section>
    );
  }

  return (
    <div className="bg-[#F5F7FA] min-h-screen py-8">
      <section className="max-w-[1220px] mx-auto px-4 sm:px-6 space-y-6">
        {/* Header */}
        <div className="mti-panel-enter rounded-2xl bg-[#00026E] text-white p-6 flex flex-col md:flex-row md:items-center justify-between gap-4 shadow-sm">
          <div>
            <span className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-[#FCCD03]">
              <ShieldCheck className="h-3.5 w-3.5" /> Verified Billing &amp; Settlement Ledger ·{' '}
              {userProfile?.email || firebaseUser.email}
            </span>
            <h1 className="text-2xl sm:text-3xl font-extrabold mt-1">
              Payment History &amp; Digital Receipts
            </h1>
            <p className="text-xs text-blue-100/85 mt-1">
              Track every card, MFS (bKash/Nagad), EMI, and bank transfer payment, download itemized tax invoices, and verify airline PNR issuance.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={onGoToTrips}
              className="px-3.5 py-2 rounded-lg bg-white/15 hover:bg-white/25 text-xs font-bold text-white cursor-pointer inline-flex items-center gap-1.5"
            >
              <Plane className="h-3.5 w-3.5" /> My Trips
            </button>
            {bookings.length > 0 && (
              <button
                type="button"
                onClick={handleExportCsv}
                className="px-3.5 py-2 rounded-lg bg-white/15 hover:bg-white/25 text-xs font-bold text-white cursor-pointer inline-flex items-center gap-1.5"
              >
                <Download className="h-3.5 w-3.5" /> Export CSV
              </button>
            )}
            <button
              type="button"
              onClick={() => void loadPayments()}
              className="px-3.5 py-2 rounded-lg bg-white/15 hover:bg-white/25 text-xs font-bold text-white cursor-pointer inline-flex items-center gap-1.5"
            >
              {loading ? <InlineSpinner size="xs" tone="gold" /> : <RefreshCw className="h-3.5 w-3.5" />}
              <span>{loading ? 'Syncing...' : 'Refresh'}</span>
            </button>
            <button
              type="button"
              onClick={onGoToBook}
              className="mti-cta-sheen px-4 py-2 rounded-lg bg-[#FCCD03] hover:bg-[#eab308] text-xs font-extrabold text-[#00026E] cursor-pointer"
            >
              New Booking
            </button>
          </div>
        </div>

        {/* 4 Staggered KPI Cards */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <button
            type="button"
            onClick={() => {
              setStatusFilter('paid');
              setPage(1);
            }}
            className="mti-stagger-1 mti-card-interactive text-left rounded-2xl bg-white border border-slate-200 p-5 cursor-pointer"
          >
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                Total Settled
              </span>
              <span className="h-9 w-9 rounded-xl bg-emerald-50 text-emerald-700 flex items-center justify-center">
                <CheckCircle2 className="h-4 w-4" />
              </span>
            </div>
            <p className="text-2xl font-extrabold text-[#00026E] mt-2 tabular-nums">
              {formatPrice(summary.paidRevenue, 'USD')}
            </p>
            <p className="text-[11px] text-emerald-700 font-semibold mt-1">
              {summary.paidCount} completed payment{summary.paidCount === 1 ? '' : 's'}
            </p>
          </button>

          <button
            type="button"
            onClick={() => {
              setStatusFilter('unpaid');
              setPage(1);
            }}
            className="mti-stagger-2 mti-card-interactive text-left rounded-2xl bg-white border border-slate-200 p-5 cursor-pointer"
          >
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                Pending Payment
              </span>
              <span className="h-9 w-9 rounded-xl bg-amber-50 text-amber-700 flex items-center justify-center">
                <Clock className="h-4 w-4" />
              </span>
            </div>
            <p className="text-2xl font-extrabold text-amber-700 mt-2 tabular-nums">
              {formatPrice(summary.unpaidDue, 'USD')}
            </p>
            <p className="text-[11px] text-slate-500 font-semibold mt-1">
              {summary.unpaidCount} awaiting checkout
            </p>
          </button>

          <button
            type="button"
            onClick={() => {
              setStatusFilter('all');
              setPage(1);
            }}
            className="mti-stagger-3 mti-card-interactive text-left rounded-2xl bg-white border border-slate-200 p-5 cursor-pointer"
          >
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                All Transactions
              </span>
              <span className="h-9 w-9 rounded-xl bg-blue-50 text-[#00026E] flex items-center justify-center">
                <CreditCard className="h-4 w-4" />
              </span>
            </div>
            <p className="text-2xl font-extrabold text-[#00026E] mt-2 tabular-nums">
              {summary.totalTransactions}
            </p>
            <p className="text-[11px] text-slate-500 font-semibold mt-1">
              {summary.refundedCount} refunded · {formatPrice(summary.refundedAmount, 'USD')}
            </p>
          </button>

          <div className="mti-stagger-4 mti-card-interactive rounded-2xl bg-white border border-slate-200 p-5">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                Promo Savings
              </span>
              <span className="h-9 w-9 rounded-xl bg-[#FCCD03]/25 text-[#00026E] flex items-center justify-center">
                <Sparkles className="h-4 w-4" />
              </span>
            </div>
            <p className="text-2xl font-extrabold text-emerald-700 mt-2 tabular-nums">
              {formatPrice(summary.totalDiscountsSaved, 'USD')}
            </p>
            <p className="text-[11px] text-slate-500 font-semibold mt-1">
              Coupon &amp; VIP instant discounts
            </p>
          </div>
        </div>

        {/* Payment Channel Breakdown Strip */}
        {summary.channelBreakdown.length > 0 && (
          <div className="mti-panel-enter rounded-2xl bg-white border border-slate-200 p-5">
            <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
              <div>
                <h2 className="text-sm font-extrabold text-[#00026E]">Payment Channels Used</h2>
                <p className="text-[11px] text-slate-500">
                  Distribution across Cards, bKash, Nagad, 0% EMI, and Bank / NPSB gateways
                </p>
              </div>
              {channelFilter !== 'all' && (
                <button
                  type="button"
                  onClick={() => {
                    setChannelFilter('all');
                    setPage(1);
                  }}
                  className="text-xs font-bold text-[#00026E] hover:underline cursor-pointer"
                >
                  Clear Channel Filter
                </button>
              )}
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
              {summary.channelBreakdown.map((ch, idx) => {
                const pct = Math.max(12, Math.round((ch.count / maxChannelCount) * 100));
                return (
                  <div
                    key={ch.channel}
                    className="rounded-xl bg-[#F5F7FA] border border-slate-200 p-3 flex flex-col justify-between gap-2"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <PaymentLogo id={ch.brandKey} size="sm" />
                      <span className="text-[11px] font-extrabold text-[#00026E] tabular-nums">
                        {ch.count}x
                      </span>
                    </div>
                    <div>
                      <p className="text-xs font-bold text-slate-800">{ch.channel}</p>
                      <p className="text-[11px] font-extrabold text-[#00026E] tabular-nums">
                        {formatPrice(ch.amount, 'USD')}
                      </p>
                    </div>
                    <div className="h-1.5 rounded-full bg-slate-200 overflow-hidden">
                      <div
                        className="h-full bg-[#00026E] mti-step-fill"
                        style={{
                          transform: `scaleX(${pct / 100})`,
                          transitionDelay: `${idx * 60}ms`,
                        }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {error && (
          <div role="alert" className="rounded-xl bg-rose-50 border border-rose-200 p-4 text-xs font-semibold text-rose-800">
            {error}
          </div>
        )}

        {/* Filter Bar */}
        <div className="rounded-2xl bg-white border border-slate-200 p-4 flex flex-wrap items-center justify-between gap-3">
          <div className="relative flex-1 min-w-[240px] max-w-md">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="search"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              placeholder="Search ref, TrxID, card, bKash, promo code, route..."
              className="mti-search-box w-full pl-9 pr-3 py-2 text-xs border border-slate-200 rounded-xl bg-white"
            />
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {(['all', 'paid', 'unpaid', 'refunded'] as const).map((st) => (
              <button
                key={st}
                type="button"
                onClick={() => {
                  setStatusFilter(st);
                  setPage(1);
                }}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold capitalize cursor-pointer ${
                  statusFilter === st
                    ? 'bg-[#00026E] text-white'
                    : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                }`}
              >
                {st === 'all' ? 'All Status' : st}
              </button>
            ))}
            <AnimatedSelectField
              ariaLabel="Filter by payment channel"
              size="sm"
              showDescriptionInTrigger={false}
              className="w-[225px]"
              dropdownMinWidth={245}
              value={channelFilter}
              onChange={(val) => {
                setChannelFilter(val);
                setPage(1);
              }}
              options={[
                { value: 'all', label: 'All Gateways' },
                { value: 'card', label: 'Cards (VISA/MC/AMEX/Nexus)' },
                { value: 'bkash', label: 'bKash' },
                { value: 'nagad', label: 'Nagad' },
                { value: 'mfs', label: 'All Mobile Wallets' },
                { value: 'emi', label: '0% EMI' },
                { value: 'bank', label: 'Bank / NPSB / Net Banking' },
              ]}
            />
          </div>
        </div>

        {/* Payment Transaction List */}
        {loading ? (
          <AviationLoader
            mode="general"
            title="Syncing your payment ledger & digital receipts..."
            subtitle="Checking gateway confirmations, promo discounts, and issued airline PNRs."
            compact
          />
        ) : paginated.items.length === 0 ? (
          <div className="mti-panel-enter rounded-2xl bg-white border border-slate-200 p-12 text-center space-y-3">
            <Wallet className="h-12 w-12 text-slate-300 mx-auto" />
            <h2 className="text-lg font-extrabold text-[#00026E]">No matching payment transactions</h2>
            <p className="text-xs text-slate-500 max-w-md mx-auto">
              {bookings.length === 0
                ? 'Once you book a flight, hotel, tour, or gift card, every receipt and gateway reference appears here.'
                : 'Try clearing your search or status filters to inspect other transactions.'}
            </p>
            <div className="pt-2">
              <button
                type="button"
                onClick={bookings.length === 0 ? onGoToBook : () => { setSearch(''); setStatusFilter('all'); setChannelFilter('all'); }}
                className="mti-cta-sheen px-5 py-2.5 rounded-xl bg-[#00026E] text-white text-xs font-extrabold cursor-pointer"
              >
                {bookings.length === 0 ? 'Search Flights & Hotels' : 'Reset Filters'}
              </button>
            </div>
          </div>
        ) : (
          <div className="space-y-4">
            {paginated.items.map((b, index) => {
              const brandKey = resolvePaymentBrandKey(b.paymentMethod);
              const trxRef = extractPaymentTransactionRef(b.notes);
              const badge = getPaymentStatusBadge(b.paymentStatus, b.status);
              const TypeIcon = BOOKING_TYPE_ICON[b.bookingType] || Plane;
              const ticketInfo = getCustomerTicketDisplay(b);
              const carrierLinks =
                b.bookingType === 'flight' &&
                (ticketInfo.isReady || b.status === 'confirmed' || b.status === 'checked_in' || b.status === 'completed')
                  ? resolveAirlineOfficialLinks(b)
                  : null;

              return (
                <article
                  key={b.id}
                  style={{ animationDelay: `${Math.min(index, 5) * 45}ms` }}
                  className="mti-panel-enter mti-feature-card rounded-2xl bg-white border border-slate-200 p-5 sm:p-6 space-y-4"
                >
                  <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                    <div className="flex items-start gap-3.5">
                      <div className="shrink-0">
                        <PaymentLogo id={brandKey} size="md" />
                      </div>
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <button
                            type="button"
                            onClick={() => handleCopy(`ref-${b.id}`, b.bookingRef)}
                            className="inline-flex items-center gap-1 font-mono text-xs font-extrabold text-[#00026E] hover:underline cursor-pointer"
                            title="Copy Booking Reference"
                          >
                            {b.bookingRef}
                            {copiedKey === `ref-${b.id}` ? (
                              <Check className="h-3 w-3 text-emerald-600" />
                            ) : (
                              <Copy className="h-3 w-3 text-slate-400" />
                            )}
                          </button>
                          <span className={`px-2 py-0.5 rounded-md border text-[10px] font-extrabold uppercase ${badge.cls}`}>
                            {badge.label}
                          </span>
                          {b.promoCode && (
                            <span className="px-2 py-0.5 rounded-md bg-[#FCCD03]/25 text-[#00026E] text-[10px] font-extrabold uppercase">
                              Promo: {b.promoCode}
                            </span>
                          )}
                        </div>
                        <h3 className="text-sm sm:text-base font-extrabold text-slate-900 mt-1 flex items-center gap-1.5">
                          <TypeIcon className="h-4 w-4 text-[#00026E] shrink-0" />
                          <span className="truncate">{b.title}</span>
                        </h3>
                        <p className="text-xs text-slate-500 mt-0.5">
                          {b.origin ? `${b.origin} → ${b.destination}` : b.destination} · Travel Date {b.checkInDate} ·{' '}
                          {b.paymentMethod || 'Gateway Selected at Checkout'}
                          {trxRef ? ` · ${trxRef}` : ''}
                        </p>
                        <p className="text-[11px] text-slate-400 mt-0.5">
                          Updated {formatTimestampDisplay(b.updatedAt || b.createdAt)}
                        </p>
                      </div>
                    </div>

                    <div className="flex flex-col sm:flex-row lg:flex-col sm:items-center lg:items-end justify-between gap-2 shrink-0 border-t lg:border-t-0 border-slate-100 pt-3 lg:pt-0">
                      <div className="lg:text-right">
                        <span className="text-[10px] font-bold uppercase text-slate-400 block">
                          {b.paymentStatus === 'paid' ? 'Net Amount Paid' : b.paymentStatus === 'refunded' ? 'Refunded Amount' : 'Amount Due'}
                        </span>
                        <p className="text-xl font-extrabold text-[#00026E] tabular-nums">
                          {formatPrice(b.totalAmount, b.currency)}
                        </p>
                        {(b.discountAmount ?? 0) > 0 && (
                          <span className="text-[11px] font-bold text-emerald-700 tabular-nums">
                            Saved {formatPrice(b.discountAmount ?? 0, b.currency)}
                          </span>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* Financial & Action Strip */}
                  <div className="rounded-xl bg-[#F5F7FA] border border-slate-200 px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-xs">
                    <div className="flex flex-wrap items-center gap-x-5 gap-y-1 text-slate-600">
                      <span>
                        Base <strong className="text-slate-900 tabular-nums">{formatPrice(b.baseAmount, b.currency)}</strong>
                      </span>
                      <span>
                        Fee/Markup <strong className="text-slate-900 tabular-nums">{formatPrice(b.markupAmount, b.currency)}</strong>
                      </span>
                      <span>
                        Tax <strong className="text-slate-900 tabular-nums">{formatPrice(b.taxAmount, b.currency)}</strong>
                      </span>
                      {(b.discountAmount ?? 0) > 0 && (
                        <span className="text-emerald-700">
                          Discount <strong>-{formatPrice(b.discountAmount ?? 0, b.currency)}</strong>
                        </span>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      {b.paymentStatus === 'unpaid' && b.status !== 'cancelled' && (
                        <button
                          type="button"
                          onClick={() => onPayBooking(b)}
                          className="mti-cta-sheen rounded-lg bg-[#FCCD03] hover:bg-[#eab308] px-3.5 py-1.5 text-xs font-extrabold text-[#00026E] cursor-pointer inline-flex items-center gap-1"
                        >
                          Pay Now <ArrowRight className="h-3.5 w-3.5" />
                        </button>
                      )}
                      {carrierLinks && (
                        <a
                          href={carrierLinks.manageBookingUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="rounded-lg border border-blue-200 bg-blue-50 hover:bg-blue-100 px-2.5 py-1.5 text-[11px] font-bold text-[#00026E] inline-flex items-center gap-1"
                        >
                          Verify {carrierLinks.airlineCode} PNR <ExternalLink className="h-3 w-3" />
                        </a>
                      )}
                      <button
                        type="button"
                        onClick={() => setSelectedReceipt(b)}
                        className="rounded-lg bg-[#00026E] hover:bg-[#0B1D8F] text-white px-3.5 py-1.5 text-xs font-bold cursor-pointer inline-flex items-center gap-1.5"
                      >
                        <Receipt className="h-3.5 w-3.5" /> Payment Receipt
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          void downloadETicketPdf(b, settings, {
                            withPrice: true,
                            displayCurrency: currency,
                            exchangeRateBdt: settings.exchangeRateBdt || 120,
                          })
                        }
                        className="rounded-lg border border-slate-300 bg-white hover:bg-slate-50 px-3 py-1.5 text-xs font-bold text-slate-700 cursor-pointer inline-flex items-center gap-1"
                      >
                        <Download className="h-3.5 w-3.5" /> Invoice PDF
                      </button>
                    </div>
                  </div>
                </article>
              );
            })}

            {paginated.totalPages > 1 && (
              <div className="flex items-center justify-between rounded-xl bg-white border border-slate-200 px-4 py-3 text-xs text-slate-600">
                <span>
                  Page {paginated.currentPage} of {paginated.totalPages} ({paginated.totalItems} transactions)
                </span>
                <div className="flex gap-2">
                  <button
                    type="button"
                    disabled={paginated.currentPage <= 1}
                    onClick={() => setPage((p) => Math.max(1, p - 1))}
                    className="rounded-lg border border-slate-200 px-3 py-1.5 font-bold disabled:opacity-40 cursor-pointer"
                  >
                    Previous
                  </button>
                  <button
                    type="button"
                    disabled={paginated.currentPage >= paginated.totalPages}
                    onClick={() => setPage((p) => p + 1)}
                    className="rounded-lg border border-slate-200 px-3 py-1.5 font-bold disabled:opacity-40 cursor-pointer"
                  >
                    Next
                  </button>
                </div>
              </div>
            )}
          </div>
        )}
      </section>

      {/* PAYMENT RECEIPT & GATEWAY VERIFICATION MODAL */}
      {selectedReceipt && (() => {
        const brandKey = resolvePaymentBrandKey(selectedReceipt.paymentMethod);
        const trxRef = extractPaymentTransactionRef(selectedReceipt.notes);
        const badge = getPaymentStatusBadge(selectedReceipt.paymentStatus, selectedReceipt.status);
        const ticketReady = getCustomerTicketDisplay(selectedReceipt).isReady;
        const stepCount =
          selectedReceipt.paymentStatus === 'paid'
            ? ticketReady
              ? 4
              : 3
            : selectedReceipt.paymentMethod
              ? 2
              : 1;

        return (
          <div
            role="dialog"
            aria-modal="true"
            className="fixed inset-0 z-50 bg-slate-950/60 flex items-center justify-center p-4 overflow-y-auto"
            onClick={() => setSelectedReceipt(null)}
          >
            <div
              className="mti-modal-enter w-full max-w-2xl rounded-2xl bg-white border border-slate-200 p-6 sm:p-7 space-y-5 shadow-2xl my-8 max-h-[92vh] overflow-y-auto"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-start justify-between gap-4 border-b border-slate-200 pb-4">
                <div className="flex items-center gap-3">
                  <PaymentLogo id={brandKey} size="lg" />
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className={`px-2 py-0.5 rounded-md border text-[10px] font-extrabold uppercase ${badge.cls}`}>
                        {badge.label}
                      </span>
                      <span className="font-mono text-xs font-bold text-slate-500">
                        {selectedReceipt.bookingRef}
                      </span>
                    </div>
                    <h2 className="text-lg sm:text-xl font-extrabold text-[#00026E] mt-1">
                      Payment Slip &amp; Settlement Receipt
                    </h2>
                  </div>
                </div>
                <button
                  type="button"
                  aria-label="Close payment receipt"
                  onClick={() => setSelectedReceipt(null)}
                  className="p-2 rounded-lg text-slate-400 hover:bg-slate-100 hover:text-slate-700 cursor-pointer"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>

              {/* Settlement Progress Stepper */}
              <div className="rounded-xl bg-[#F5F7FA] border border-slate-200 p-4 space-y-3">
                <div className="flex items-center justify-between text-[11px] font-bold text-[#00026E]">
                  <span>Settlement Lifecycle</span>
                  <span>Step {stepCount} of 4</span>
                </div>
                <div className="h-2 rounded-full bg-slate-200 overflow-hidden">
                  <div
                    className="h-full bg-[#00026E] mti-step-fill"
                    style={{ transform: `scaleX(${stepCount / 4})` }}
                  />
                </div>
                <div className="grid grid-cols-4 gap-2 text-[10px] font-bold">
                  {[
                    ['1. Checkout Created', stepCount >= 1],
                    ['2. Method Verified', stepCount >= 2],
                    ['3. Payment Settled', stepCount >= 3],
                    ['4. Ticket / Voucher Ready', stepCount >= 4],
                  ].map(([lbl, active]) => (
                    <div key={String(lbl)} className={active ? 'text-[#00026E]' : 'text-slate-400'}>
                      {String(lbl)}
                    </div>
                  ))}
                </div>
              </div>

              {/* Gateway Metadata */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                <div className="rounded-xl border border-slate-200 p-3.5 space-y-1.5">
                  <span className="text-[10px] font-bold uppercase text-slate-400 block">
                    Payment Channel &amp; Reference
                  </span>
                  <p className="font-extrabold text-[#00026E]">
                    {selectedReceipt.paymentMethod || 'Pending Gateway Selection'}
                  </p>
                  {trxRef ? (
                    <button
                      type="button"
                      onClick={() => handleCopy('modal-trx', trxRef)}
                      className="inline-flex items-center gap-1 font-mono text-[11px] font-bold text-emerald-700 hover:underline cursor-pointer"
                    >
                      {trxRef}
                      {copiedKey === 'modal-trx' ? <Check className="h-3 w-3" /> : <Copy className="h-3 w-3" />}
                    </button>
                  ) : (
                    <span className="text-[11px] text-slate-500 block">
                      Timestamp: {formatTimestampDisplay(selectedReceipt.updatedAt || selectedReceipt.createdAt)}
                    </span>
                  )}
                </div>

                <div className="rounded-xl border border-slate-200 p-3.5 space-y-1.5">
                  <span className="text-[10px] font-bold uppercase text-slate-400 block">
                    Traveler &amp; Service
                  </span>
                  <p className="font-extrabold text-slate-900">{selectedReceipt.customerName}</p>
                  <p className="text-slate-600">{selectedReceipt.title}</p>
                  <p className="text-[11px] text-slate-500">
                    {selectedReceipt.origin ? `${selectedReceipt.origin} → ${selectedReceipt.destination}` : selectedReceipt.destination} · {selectedReceipt.checkInDate}
                  </p>
                </div>
              </div>

              {selectedReceipt.notes && (
                <div className="rounded-xl bg-slate-50 border border-slate-200 p-3.5 text-xs text-slate-700">
                  <span className="text-[10px] font-bold uppercase text-slate-400 block mb-1">
                    Gateway Audit &amp; Remarks
                  </span>
                  {selectedReceipt.notes}
                </div>
              )}

              {/* Itemized Receipt Breakdown */}
              <div className="rounded-xl border border-slate-200 p-4 space-y-2 text-xs">
                <div className="flex justify-between text-slate-600">
                  <span>Base Fare / Package Rate</span>
                  <span className="font-mono font-semibold text-slate-900 tabular-nums">
                    {formatPrice(selectedReceipt.baseAmount, selectedReceipt.currency)}
                  </span>
                </div>
                <div className="flex justify-between text-slate-600">
                  <span>Service Fee, Add-ons &amp; Processing</span>
                  <span className="font-mono font-semibold text-slate-900 tabular-nums">
                    {formatPrice(selectedReceipt.markupAmount, selectedReceipt.currency)}
                  </span>
                </div>
                <div className="flex justify-between text-slate-600">
                  <span>Taxes &amp; Airport Surcharges</span>
                  <span className="font-mono font-semibold text-slate-900 tabular-nums">
                    {formatPrice(selectedReceipt.taxAmount, selectedReceipt.currency)}
                  </span>
                </div>
                {(selectedReceipt.discountAmount ?? 0) > 0 && (
                  <div className="flex justify-between text-emerald-700 font-bold">
                    <span>Promo Discount {selectedReceipt.promoCode ? `(${selectedReceipt.promoCode})` : ''}</span>
                    <span className="font-mono tabular-nums">
                      -{formatPrice(selectedReceipt.discountAmount ?? 0, selectedReceipt.currency)}
                    </span>
                  </div>
                )}
                <div className="flex justify-between pt-2.5 border-t border-slate-200 text-sm font-extrabold text-[#00026E]">
                  <span>{selectedReceipt.paymentStatus === 'paid' ? 'Total Paid' : 'Total Payable'}</span>
                  <span className="font-mono tabular-nums">
                    {formatPrice(selectedReceipt.totalAmount, selectedReceipt.currency)}
                  </span>
                </div>
              </div>

              {(selectedReceipt.bookingType === 'flight' || ticketReady) && (
                <AirlineVerificationPanel
                  booking={selectedReceipt}
                  compact
                  onDownloadPdf={(withPrice) =>
                    void downloadETicketPdf(selectedReceipt, settings, {
                      withPrice,
                      displayCurrency: currency,
                      exchangeRateBdt: settings.exchangeRateBdt || 120,
                    })
                  }
                />
              )}

              <div className="flex flex-wrap items-center justify-end gap-2 pt-2 border-t border-slate-100">
                {selectedReceipt.paymentStatus === 'unpaid' && selectedReceipt.status !== 'cancelled' && (
                  <button
                    type="button"
                    onClick={() => {
                      const bk = selectedReceipt;
                      setSelectedReceipt(null);
                      onPayBooking(bk);
                    }}
                    className="mti-cta-sheen px-4 py-2 rounded-lg bg-[#FCCD03] hover:bg-[#eab308] text-xs font-extrabold text-[#00026E] cursor-pointer"
                  >
                    Complete Payment Now
                  </button>
                )}
                <button
                  type="button"
                  onClick={() =>
                    void downloadETicketPdf(selectedReceipt, settings, {
                      withPrice: true,
                      displayCurrency: currency,
                      exchangeRateBdt: settings.exchangeRateBdt || 120,
                    })
                  }
                  className="px-3.5 py-2 rounded-lg bg-[#00026E] text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Download className="h-3.5 w-3.5" /> PDF (With Price)
                </button>
                <button
                  type="button"
                  onClick={() =>
                    void downloadETicketPdf(selectedReceipt, settings, {
                      withPrice: false,
                      displayCurrency: currency,
                      exchangeRateBdt: settings.exchangeRateBdt || 120,
                    })
                  }
                  className="px-3.5 py-2 rounded-lg border border-[#00026E] text-[#00026E] text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <FileText className="h-3.5 w-3.5" /> PDF (No Price)
                </button>
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="px-3.5 py-2 rounded-lg border border-slate-300 text-slate-700 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Printer className="h-3.5 w-3.5" /> Print
                </button>
              </div>
            </div>
          </div>
        );
      })()}
    </div>
  );
}
