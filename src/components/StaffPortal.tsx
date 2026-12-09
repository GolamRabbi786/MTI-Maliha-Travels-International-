import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  Download,
  ExternalLink,
  Eye,
  FileText,
  Globe2,
  Headphones,
  Inbox,
  Printer,
  RefreshCw,
  Search,
  Send,
  ShieldCheck,
  Ticket,
  X,
} from 'lucide-react';
import { AirlineVerificationPanel } from './AirlineVerificationPanel.tsx';
import { AnimatedSelectField } from './AnimatedFormControls.tsx';
import { MTILogo } from './TopNav.tsx';
import { AviationLoader, InlineSpinner } from './BrandEmblems.tsx';
import { PaymentLogo } from './PaymentLogos.tsx';
import { useAuth } from '../context/AuthContext.tsx';
import { resolveAirlineOfficialLinks } from '../lib/airlineLinks.ts';
import {
  extractPaymentTransactionRef,
  filterAndPaginate,
  formatUserFacingError,
  resolvePaymentBrandKey,
} from '../lib/businessLogic.ts';
import { downloadETicketPdf, parseItineraryMeta } from '../lib/eticketPdf.ts';
import {
  fetchAllBookingsAdmin,
  fetchAllInquiriesAdmin,
  updateBookingAdmin,
  updateInquiryAdmin,
} from '../lib/firestoreService.ts';
import type {
  Booking,
  BookingStatus,
  Inquiry,
} from '../lib/types.ts';

type StaffTab = 'bookings' | 'inquiries';

export function StaffPortal() {
  const { isStaff, userProfile, settings, currency, formatPrice } = useAuth();
  const [tab, setTab] = useState<StaffTab>('bookings');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');

  const [bookings, setBookings] = useState<Booking[]>([]);
  const [inquiries, setInquiries] = useState<Inquiry[]>([]);

  const [bkSearch, setBkSearch] = useState('');
  const [bkStatus, setBkStatus] = useState('all');
  const [bkDelivery, setBkDelivery] = useState('all');
  const [bkPayStatus, setBkPayStatus] = useState('all');
  const [bkPage, setBkPage] = useState(1);

  const [inqSearch, setInqSearch] = useState('');
  const [inqStatus, setInqStatus] = useState('all');
  const [inqPage, setInqPage] = useState(1);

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
  const [inquiryStatusDraft, setInquiryStatusDraft] = useState<Inquiry['status']>('new');
  const [inquiryNotesDraft, setInquiryNotesDraft] = useState('');

  const loadDeskData = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [bks, inqs] = await Promise.all([
        fetchAllBookingsAdmin(),
        fetchAllInquiriesAdmin(),
      ]);
      setBookings(bks);
      setInquiries(inqs);
    } catch (err) {
      setError(formatUserFacingError(err, 'Unable to load Staff Desk queues.'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (isStaff) {
      void loadDeskData();
    }
  }, [isStaff, loadDeskData]);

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
          b.reservationPnr ?? '',
          b.airlinePnr ?? '',
          b.ticketNumber ?? '',
          b.paymentMethod ?? '',
          extractPaymentTransactionRef(b.notes),
        ],
        filterFn: (b) =>
          (bkStatus === 'all' || b.status === bkStatus) &&
          (bkDelivery === 'all' || (b.ticketDeliveryStatus ?? 'pending') === bkDelivery) &&
          (bkPayStatus === 'all' || b.paymentStatus === bkPayStatus),
        page: bkPage,
        pageSize: 10,
      }),
    [bookings, bkSearch, bkStatus, bkDelivery, bkPayStatus, bkPage],
  );

  const pagedInquiries = useMemo(
    () =>
      filterAndPaginate({
        items: inquiries,
        search: inqSearch,
        searchFields: (i) => [
          i.name,
          i.email,
          i.phone ?? '',
          i.countryOrDestination ?? '',
          i.inquiryType,
          i.message ?? '',
        ],
        filterFn: (i) => inqStatus === 'all' || i.status === inqStatus,
        page: inqPage,
        pageSize: 10,
      }),
    [inquiries, inqSearch, inqStatus, inqPage],
  );

  if (!isStaff) {
    return (
      <div className="max-w-xl mx-auto my-16 rounded-2xl bg-white border border-slate-200 p-8 text-center shadow-sm mti-modal-enter">
        <ShieldCheck className="h-12 w-12 text-rose-500 mx-auto" />
        <h2 className="text-xl font-extrabold text-[#00026E] mt-3">Staff Desk Access Required</h2>
        <p className="text-xs text-slate-500 mt-1.5 leading-relaxed">
          Staff Desk accounts are provisioned strictly by the Administrator. Sign in with an Admin-approved Staff account to issue PNRs, deliver E-Tickets, and handle customer support queues.
        </p>
      </div>
    );
  }

  const pendingDeliveryCount = bookings.filter(
    (b) => (b.ticketDeliveryStatus ?? 'pending') === 'pending' && b.status !== 'cancelled',
  ).length;
  const deliveredCount = bookings.filter(
    (b) => b.ticketDeliveryStatus === 'delivered' || b.ticketDeliveryStatus === 'issued',
  ).length;
  const openInquiriesCount = inquiries.filter((i) => i.status === 'new' || i.status === 'in_progress').length;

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
      await loadDeskData();
      setNotice(`E-Ticket credentials saved & delivered for ${bkRef}.`);
    } catch (err) {
      setError(formatUserFacingError(err, 'Failed to update ticket credentials.'));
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
      await loadDeskData();
      setNotice('Inquiry response & handling status saved.');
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

  return (
    <div className="bg-[#F5F7FA] min-h-screen py-6">
      <div className="max-w-[1240px] mx-auto px-4 sm:px-6 space-y-5">
        <div className="rounded-2xl bg-[#00026E] text-white p-5 sm:p-6 flex flex-wrap items-center justify-between gap-4 shadow-sm">
          <div className="flex items-center gap-4">
            <MTILogo light compact brandShortName={settings.brandShortName || 'MTI'} />
            <div className="border-l border-white/20 pl-4">
              <span className="text-[11px] font-bold uppercase tracking-wider text-[#FCCD03] flex items-center gap-1.5">
                <Headphones className="h-3.5 w-3.5" />
                Ticketing &amp; Support Staff Desk · {userProfile?.displayName || 'Staff Member'}
              </span>
              <h1 className="text-lg sm:text-2xl font-extrabold mt-0.5">
                Reservation PNR Issuance &amp; Traveler Support
              </h1>
            </div>
          </div>
          <button
            type="button"
            onClick={() => void loadDeskData()}
            className="inline-flex items-center gap-1.5 rounded-lg bg-white/15 hover:bg-white/25 px-3.5 py-2 text-xs font-bold text-white cursor-pointer"
          >
            {loading ? <InlineSpinner size="xs" tone="gold" /> : <RefreshCw className="h-3.5 w-3.5" />}
            <span>{loading ? 'Syncing...' : 'Refresh Queue'}</span>
          </button>
        </div>

        {/* Summary Cards */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div className="mti-feature-card mti-stagger-1 rounded-xl bg-white border border-slate-200 p-4 flex items-center justify-between">
            <div>
              <p className="text-[11px] font-bold uppercase text-slate-400">Pending PNR / Ticket</p>
              <p className="text-2xl font-extrabold text-amber-600 mt-1 tabular-nums">{pendingDeliveryCount}</p>
            </div>
            <span className="h-10 w-10 rounded-xl bg-amber-50 text-amber-600 flex items-center justify-center">
              <Ticket className="h-5 w-5" />
            </span>
          </div>
          <div className="mti-feature-card mti-stagger-2 rounded-xl bg-white border border-slate-200 p-4 flex items-center justify-between">
            <div>
              <p className="text-[11px] font-bold uppercase text-slate-400">Delivered E-Tickets</p>
              <p className="text-2xl font-extrabold text-emerald-700 mt-1 tabular-nums">{deliveredCount}</p>
            </div>
            <span className="h-10 w-10 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center">
              <Send className="h-5 w-5" />
            </span>
          </div>
          <div className="mti-feature-card mti-stagger-3 rounded-xl bg-white border border-slate-200 p-4 flex items-center justify-between">
            <div>
              <p className="text-[11px] font-bold uppercase text-slate-400">Open Support Inquiries</p>
              <p className="text-2xl font-extrabold text-[#00026E] mt-1 tabular-nums">{openInquiriesCount}</p>
            </div>
            <span className="h-10 w-10 rounded-xl bg-blue-50 text-[#00026E] flex items-center justify-center">
              <Inbox className="h-5 w-5" />
            </span>
          </div>
        </div>

        {/* Staff Tabs */}
        <div className="flex items-center gap-1.5 bg-white rounded-xl border border-slate-200 p-1.5 w-fit">
          <button
            type="button"
            onClick={() => setTab('bookings')}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
              tab === 'bookings' ? 'bg-[#00026E] text-white' : 'text-slate-600 hover:bg-slate-100'
            }`}
          >
            <Ticket className="h-3.5 w-3.5" />
            <span>Bookings &amp; PNR Issuance ({bookings.length})</span>
          </button>
          <button
            type="button"
            onClick={() => setTab('inquiries')}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
              tab === 'inquiries' ? 'bg-[#00026E] text-white' : 'text-slate-600 hover:bg-slate-100'
            }`}
          >
            <Inbox className="h-3.5 w-3.5" />
            <span>Customer Inquiries ({inquiries.length})</span>
          </button>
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

        {loading && bookings.length === 0 ? (
          <AviationLoader
            title="Loading Staff Issuance Desk"
            subtitle="Syncing active flight reservations, PNR queues, and traveler support tickets."
          />
        ) : null}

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
                    className="mti-search-box rounded-lg border border-slate-200 pl-8 pr-3 py-1.5 text-xs w-64"
                  />
                </div>
                <AnimatedSelectField
                  ariaLabel="Filter bookings by ticket delivery status"
                  size="sm"
                  showDescriptionInTrigger={false}
                  className="w-[185px]"
                  dropdownMinWidth={220}
                  value={bkDelivery}
                  onChange={(val) => {
                    setBkDelivery(val);
                    setBkPage(1);
                  }}
                  options={[
                    { value: 'all', label: 'All Delivery States' },
                    { value: 'pending', label: 'Ticket Pending' },
                    { value: 'issued', label: 'PNR Issued' },
                    { value: 'delivered', label: 'Delivered to Customer' },
                  ]}
                />
                <AnimatedSelectField
                  ariaLabel="Filter bookings by booking status"
                  size="sm"
                  showDescriptionInTrigger={false}
                  className="w-[155px]"
                  dropdownMinWidth={185}
                  value={bkStatus}
                  onChange={(val) => {
                    setBkStatus(val);
                    setBkPage(1);
                  }}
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
                  ariaLabel="Filter bookings by payment status"
                  size="sm"
                  showDescriptionInTrigger={false}
                  className="w-[155px]"
                  dropdownMinWidth={185}
                  value={bkPayStatus}
                  onChange={(val) => {
                    setBkPayStatus(val);
                    setBkPage(1);
                  }}
                  options={[
                    { value: 'all', label: 'All Payments' },
                    { value: 'paid', label: 'Paid' },
                    { value: 'unpaid', label: 'Unpaid' },
                    { value: 'refunded', label: 'Refunded' },
                  ]}
                />
              </div>
              <span className="text-[11px] font-semibold text-slate-500">
                Enter Reservation PNR, Airline PNR &amp; Ticket Number to unlock customer E-Tickets
              </span>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-xs text-left">
                <thead className="bg-[#F5F7FA] text-slate-500">
                  <tr>
                    <th className="p-2.5">Ref &amp; PNR Credentials</th>
                    <th className="p-2.5">Traveler</th>
                    <th className="p-2.5">Itinerary</th>
                    <th className="p-2.5">Total</th>
                    <th className="p-2.5">Booking / Payment</th>
                    <th className="p-2.5 text-right">Issue &amp; E-Ticket PDF</th>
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
                          <span
                            className={`inline-block mt-1 px-1.5 py-0.5 rounded text-[9px] font-extrabold uppercase ${
                              deliveryState === 'delivered'
                                ? 'bg-emerald-100 text-emerald-800'
                                : deliveryState === 'issued'
                                  ? 'bg-blue-100 text-blue-800'
                                  : 'bg-amber-100 text-amber-800'
                            }`}
                          >
                            {deliveryState === 'delivered'
                              ? 'Delivered'
                              : deliveryState === 'issued'
                                ? 'Issued'
                                : 'Pending Issuance'}
                          </span>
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
                            {b.bookingType} · {b.origin ? `${b.origin} → ` : ''}{b.destination} · {b.checkInDate} · {b.travelersCount} Pax
                          </p>
                        </td>
                        <td className="p-2.5 font-extrabold tabular-nums align-top">
                          {formatPrice(b.totalAmount, b.currency)}
                        </td>
                        <td className="p-2.5 align-top space-y-1">
                          <span className="block px-2 py-0.5 rounded bg-slate-100 text-slate-700 font-bold uppercase w-fit">
                            {b.status}
                          </span>
                          <span
                            className={`block px-2 py-0.5 rounded font-bold uppercase w-fit ${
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
                            <span className="block text-[10px] font-semibold text-slate-600 max-w-[140px] truncate" title={b.paymentMethod}>
                              {b.paymentMethod}
                            </span>
                          )}
                          {extractPaymentTransactionRef(b.notes) && (
                            <span className="block text-[10px] font-mono font-bold text-emerald-700">
                              {extractPaymentTransactionRef(b.notes)}
                            </span>
                          )}
                        </td>
                        <td className="p-2.5 text-right whitespace-nowrap align-top space-x-1.5">
                          <button
                            type="button"
                            onClick={() => openDeliveryModal(b)}
                            className="mti-cta-sheen rounded-md bg-[#00026E] hover:bg-[#0B1D8F] text-white px-2.5 py-1 text-[11px] font-bold cursor-pointer inline-flex items-center gap-1"
                          >
                            <Send className="h-3 w-3" /> {b.ticketNumber || b.reservationPnr ? 'Update PNR' : 'Deliver Ticket'}
                          </button>
                          <button
                            type="button"
                            onClick={() => setTicketBooking(b)}
                            className="rounded-md border border-slate-200 px-2 py-1 text-[11px] font-bold text-slate-700 hover:bg-slate-50 cursor-pointer inline-flex items-center gap-1"
                          >
                            <Eye className="h-3 w-3" /> View
                          </button>
                          <button
                            type="button"
                            onClick={() => void handleDownloadPdf(b, true)}
                            className="rounded-md bg-[#FCCD03]/25 hover:bg-[#FCCD03]/50 px-2 py-1 text-[11px] font-bold text-[#00026E] cursor-pointer inline-flex items-center gap-1"
                            title="Download PDF With Price"
                          >
                            <Download className="h-3 w-3" /> PDF
                          </button>
                          <button
                            type="button"
                            onClick={() => void handleDownloadPdf(b, false)}
                            className="rounded-md border border-slate-200 hover:bg-slate-50 px-2 py-1 text-[11px] font-semibold text-slate-600 cursor-pointer inline-flex items-center gap-1"
                            title="Download PDF Without Price"
                          >
                            <FileText className="h-3 w-3" /> No Price
                          </button>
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

        {tab === 'inquiries' && (
          <div className="mti-panel-enter rounded-xl bg-white border border-slate-200 p-5 space-y-4">
            <div className="flex flex-wrap gap-2">
              <input
                type="text"
                value={inqSearch}
                onChange={(e) => {
                  setInqSearch(e.target.value);
                  setInqPage(1);
                }}
                placeholder="Search customer, destination, inquiry..."
                className="mti-search-box rounded-lg border border-slate-200 px-3 py-1.5 text-xs w-64"
              />
              <AnimatedSelectField
                ariaLabel="Filter inquiries by lead status"
                size="sm"
                showDescriptionInTrigger={false}
                className="w-[175px]"
                dropdownMinWidth={200}
                value={inqStatus}
                onChange={(val) => {
                  setInqStatus(val);
                  setInqPage(1);
                }}
                options={[
                  { value: 'all', label: 'All Lead Statuses' },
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
                    <th className="p-2.5">Lead Type</th>
                    <th className="p-2.5">Customer</th>
                    <th className="p-2.5">Destination / Details</th>
                    <th className="p-2.5">Status</th>
                    <th className="p-2.5 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {pagedInquiries.items.map((inq) => (
                    <tr key={inq.id}>
                      <td className="p-2.5 font-bold uppercase text-[#00026E]">{inq.inquiryType.replace(/_/g, ' ')}</td>
                      <td className="p-2.5">
                        <p className="font-bold">{inq.name}</p>
                        <p className="text-[11px] text-slate-500">{inq.email} {inq.phone ? `· ${inq.phone}` : ''}</p>
                      </td>
                      <td className="p-2.5 max-w-md">
                        <p className="font-semibold">{inq.countryOrDestination || 'General Desk Inquiry'}</p>
                        <p className="text-[11px] text-slate-600 line-clamp-2">{inq.message}</p>
                      </td>
                      <td className="p-2.5">
                        <span className={`px-2 py-0.5 rounded font-bold uppercase text-[10px] ${
                          inq.status === 'resolved' ? 'bg-emerald-100 text-emerald-800' : 'bg-amber-100 text-amber-800'
                        }`}>
                          {inq.status.replace('_', ' ')}
                        </span>
                      </td>
                      <td className="p-2.5 text-right">
                        <button
                          type="button"
                          onClick={() => {
                            setInspectingInquiry(inq);
                            setInquiryStatusDraft(inq.status);
                            setInquiryNotesDraft(inq.adminNotes || '');
                          }}
                          className="rounded-md bg-[#00026E] text-white px-2.5 py-1 font-bold cursor-pointer inline-flex items-center gap-1"
                        >
                          <Eye className="h-3 w-3" /> Respond
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* MODAL: DELIVER TICKET / UPDATE PNR */}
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
                    <span className="text-[11px] font-bold text-slate-400 uppercase">Staff Desk · Flight Ticket Delivery</span>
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
                  <span className="text-[10px] font-bold uppercase text-slate-400 block">Itinerary</span>
                  <p className="font-extrabold text-[#00026E] text-sm mt-0.5">{deliveringBooking.title}</p>
                  {deliveringBooking.subtitle && <p className="text-slate-600 mt-0.5">{deliveringBooking.subtitle}</p>}
                  <p className="text-slate-600 mt-0.5">
                    {deliveringBooking.origin ? `${deliveringBooking.origin} → ` : ''}{deliveringBooking.destination} · Date: {deliveringBooking.checkInDate}
                  </p>
                </div>
                <div>
                  <span className="text-[10px] font-bold uppercase text-slate-400 block">Traveler Contact &amp; Payment</span>
                  <p className="font-bold text-slate-900 mt-0.5">{deliveringBooking.customerEmail}</p>
                  {deliveringBooking.customerPhone && <p className="text-slate-600">{deliveringBooking.customerPhone}</p>}
                  <p className="text-slate-700 mt-0.5">
                    {deliveringBooking.travelersCount} Traveler(s) · <strong>{formatPrice(deliveringBooking.totalAmount, deliveringBooking.currency)}</strong> ({deliveringBooking.paymentStatus.toUpperCase()})
                  </p>
                  <div className="mt-1.5 flex items-center gap-2">
                    <PaymentLogo id={resolvePaymentBrandKey(deliveringBooking.paymentMethod)} size="sm" />
                    <div className="min-w-0">
                      <span className="block text-[11px] font-bold text-[#00026E] truncate">{deliveringBooking.paymentMethod || 'Pending selection'}</span>
                      {extractPaymentTransactionRef(deliveringBooking.notes) && (
                        <span className="block text-[10px] font-mono font-bold text-emerald-700">
                          {extractPaymentTransactionRef(deliveringBooking.notes)}
                        </span>
                      )}
                    </div>
                  </div>
                </div>
              </div>

              <div className="flex items-center justify-between gap-2">
                <span className="font-bold text-[#00026E]">Reservation PNR, Airline PNR &amp; E-Ticket Number</span>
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
                    dropdownMinWidth={230}
                    value={deliveryForm.ticketDeliveryStatus}
                    onChange={(val) =>
                      setDeliveryForm({
                        ...deliveryForm,
                        ticketDeliveryStatus: val as NonNullable<Booking['ticketDeliveryStatus']>,
                      })
                    }
                    options={[
                      { value: 'pending', label: 'Pending', description: 'Hidden from traveler' },
                      { value: 'issued', label: 'PNR Issued', description: 'Visible to traveler' },
                      { value: 'delivered', label: 'Delivered', description: 'Unlocked for traveler' },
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
                    dropdownMinWidth={185}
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
                      Auto-Fill Official Airline Links
                    </button>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <div>
                      <div className="flex items-center justify-between mb-1">
                        <label className="font-semibold text-slate-600">Official PNR Check URL</label>
                        {deliveryForm.airlineManageUrl && (
                          <a
                            href={deliveryForm.airlineManageUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-0.5 text-[10px] font-bold text-blue-700 hover:underline"
                          >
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
                          <a
                            href={deliveryForm.airlineTicketUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-0.5 text-[10px] font-bold text-emerald-700 hover:underline"
                          >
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
                  <label className="block font-semibold text-slate-600 mb-1">Delivery Notes &amp; Check-in Guidance</label>
                  <textarea
                    rows={2}
                    value={deliveryForm.notes}
                    onChange={(e) => setDeliveryForm({ ...deliveryForm, notes: e.target.value })}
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
                  <span>{saving ? 'Delivering...' : 'Save & Deliver Ticket'}</span>
                </button>
              </div>
            </form>
          </div>
        )}

        {/* MODAL: E-TICKET PREVIEW + PDF DOWNLOADS */}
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

              {(() => {
                const meta = parseItineraryMeta(ticketBooking.itineraryMeta);
                return (
                  <div className="rounded-xl bg-[#F5F7FA] p-4 grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <span className="text-[10px] font-bold uppercase text-slate-400 block">Passenger</span>
                      <strong className="text-[#00026E] text-sm">{ticketBooking.customerName}</strong>
                      <p className="text-slate-600">{ticketBooking.customerEmail}</p>
                      <p className="text-slate-600">Travelers: {ticketBooking.travelersCount}</p>
                    </div>
                    <div>
                      <span className="text-[10px] font-bold uppercase text-slate-400 block">Route &amp; Schedule</span>
                      <strong className="text-[#00026E] text-sm">{ticketBooking.title}</strong>
                      <p className="text-slate-600">
                        {ticketBooking.origin ? `${ticketBooking.origin} → ` : ''}{ticketBooking.destination}
                      </p>
                      <p className="text-slate-600">
                        Date: {ticketBooking.checkInDate}
                        {meta?.checkedBaggage ? ` · Baggage: ${meta.checkedBaggage}` : ''}
                      </p>
                      <div className="mt-2 pt-2 border-t border-slate-200/80 flex items-center gap-2">
                        <PaymentLogo id={resolvePaymentBrandKey(ticketBooking.paymentMethod)} size="sm" />
                        <span className="text-[11px] font-bold text-[#00026E]">
                          {ticketBooking.paymentMethod || 'Pending'} · {formatPrice(ticketBooking.totalAmount, ticketBooking.currency)}
                        </span>
                      </div>
                    </div>
                  </div>
                );
              })()}

              <div className="flex flex-wrap justify-end gap-2 print:hidden pt-2 border-t border-slate-100">
                <button type="button" onClick={() => setTicketBooking(null)} className="rounded-lg border border-slate-300 px-4 py-2 font-bold cursor-pointer">
                  Close
                </button>
                <button
                  type="button"
                  onClick={() => void handleDownloadPdf(ticketBooking, false)}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-[#00026E] text-[#00026E] hover:bg-slate-50 px-3.5 py-2 font-bold cursor-pointer"
                >
                  <FileText className="h-3.5 w-3.5" /> PDF (Without Price)
                </button>
                <button
                  type="button"
                  onClick={() => void handleDownloadPdf(ticketBooking, true)}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-[#FCCD03] hover:bg-[#eab308] text-[#00026E] px-3.5 py-2 font-extrabold cursor-pointer"
                >
                  <Download className="h-3.5 w-3.5" /> PDF (With Price)
                </button>
                <button type="button" onClick={() => window.print()} className="inline-flex items-center gap-1.5 rounded-lg bg-[#00026E] px-4 py-2 font-bold text-white cursor-pointer">
                  <Printer className="h-3.5 w-3.5" /> Print
                </button>
              </div>
            </div>
          </div>
        )}

        {/* MODAL: INSPECT & RESPOND INQUIRY */}
        {inspectingInquiry && (
          <div className="fixed inset-0 z-50 bg-slate-950/60 flex items-center justify-center p-4">
            <form
              onSubmit={handleSaveInquiry}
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
                <p className="pt-1 text-slate-700 whitespace-pre-wrap"><strong>Customer Message:</strong>{'\n'}{inspectingInquiry.message || 'No message body.'}</p>
              </div>
              <div>
                <label className="block font-semibold text-slate-600 mb-1">Lead Status</label>
                <AnimatedSelectField
                  ariaLabel="Lead status"
                  showDescriptionInTrigger={false}
                  dropdownMinWidth={220}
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
                <label className="block font-semibold text-slate-600 mb-1">Staff Response Notes</label>
                <textarea rows={3} value={inquiryNotesDraft} onChange={(e) => setInquiryNotesDraft(e.target.value)} className="w-full rounded border border-slate-200 px-3 py-2" />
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
