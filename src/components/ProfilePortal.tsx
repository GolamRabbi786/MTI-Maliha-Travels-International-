import React, { useCallback, useEffect, useState } from 'react';
import {
  Award,
  BedDouble,
  Bookmark,
  Briefcase,
  Calendar,
  CheckCircle2,
  Compass,
  Download,
  Edit3,
  FileCheck2,
  FileText,
  Gift,
  LogOut,
  MapPin,
  Plane,
  Plus,
  Printer,
  Settings,
  Tag,
  Trash2,
  User as UserIcon,
  Users,
  X,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext.tsx';
import {
  formatUserFacingError,
  getCustomerTicketDisplay,
} from '../lib/businessLogic.ts';
import { downloadETicketPdf } from '../lib/eticketPdf.ts';
import {
  cancelBookingCustomer,
  createReviewDoc,
  deleteReviewDoc,
  deleteSavedItemDoc,
  deleteTravelerDoc,
  fetchUserBookings,
  fetchUserReviews,
  fetchUserTravelers,
  saveTravelerDoc,
  updateOwnProfile,
} from '../lib/firestoreService.ts';
import type { Booking, Review, SavedTraveler } from '../lib/types.ts';
import {
  AnimatedCountryField,
  AnimatedGenderSelector,
  AnimatedSelectField,
  FieldDatePicker,
} from './AnimatedFormControls.tsx';
import { AirlineVerificationPanel } from './AirlineVerificationPanel.tsx';
import { InlineSpinner } from './BrandEmblems.tsx';
import { PaymentLogo, type PaymentBrandId } from './PaymentLogos.tsx';
import type { ProfileSection } from './TopNav.tsx';

function resolvePaymentBrand(method?: string): PaymentBrandId {
  const m = (method || '').toLowerCase();
  if (m.includes('bkash')) return 'bkash';
  if (m.includes('nagad')) return 'nagad';
  if (m.includes('rocket')) return 'rocket';
  if (m.includes('upay')) return 'upay';
  if (m.includes('tap')) return 'tap';
  if (m.includes('brac')) return 'brac';
  if (m.includes('eastern') || m.includes('ebl')) return 'ebl';
  if (m.includes('npsb') || m.includes('rtgs')) return 'npsb';
  if (m.includes('net banking')) return 'netbanking';
  if (m.includes('emi') || m.includes('visa') || m.includes('card')) return 'visa';
  return 'card';
}

interface ProfilePortalProps {
  mode: 'profile' | 'bookings' | 'saved' | 'reviews';
  initialSection?: ProfileSection;
  onOpenAuth: () => void;
  onPayBooking: (booking: Booking) => void;
}

export function ProfilePortal({
  mode,
  initialSection = 'personal',
  onOpenAuth,
  onPayBooking,
}: ProfilePortalProps) {
  const {
    firebaseUser,
    userProfile,
    savedItems,
    settings,
    currency,
    formatPrice,
    refreshProfile,
    resendVerification,
    signOut,
  } = useAuth();

  const [section, setSection] = useState<ProfileSection>(initialSection);
  const [editingProfile, setEditingProfile] = useState(false);
  const [savingProfile, setSavingProfile] = useState(false);
  const [profileNotice, setProfileNotice] = useState('');
  const [actionError, setActionError] = useState('');

  // KYC Profile Form
  const [form, setForm] = useState({
    firstName: '',
    lastName: '',
    phone: '',
    dob: '',
    nid: '',
    gender: 'Male',
    maritalStatus: 'Single',
    presentAddress: '',
    permanentAddress: '',
    passportNumber: '',
    passportExpiry: '',
    passportCountry: 'Bangladesh',
    emergencyContact: '',
    nationality: 'Bangladesh',
    religion: 'Islam',
    preferredLanguage: 'English',
  });

  // Travelers, Bookings, Reviews
  const [travelers, setTravelers] = useState<SavedTraveler[]>([]);
  const [newTraveler, setNewTraveler] = useState({
    title: 'MR.' as 'MR.' | 'MS.' | 'MRS.',
    firstName: '',
    lastName: '',
    nationality: 'Bangladesh',
    passportNumber: '',
  });
  const [bookings, setBookings] = useState<Booking[]>([]);
  const [bookingFilter, setBookingFilter] = useState<'all' | 'pending' | 'confirmed' | 'cancelled'>('all');
  const [reviews, setReviews] = useState<Review[]>([]);
  const [revTarget, setRevTarget] = useState('');
  const [revType, setRevType] = useState<'hotel' | 'tour' | 'flight'>('hotel');
  const [revRating, setRevRating] = useState(5);
  const [revComment, setRevComment] = useState('');
  const [invoiceBooking, setInvoiceBooking] = useState<Booking | null>(null);

  useEffect(() => {
    setSection(initialSection);
  }, [initialSection]);

  useEffect(() => {
    if (userProfile) {
      setForm({
        firstName: userProfile.firstName || userProfile.displayName?.split(' ')[0] || '',
        lastName: userProfile.lastName || userProfile.displayName?.split(' ').slice(1).join(' ') || '',
        phone: userProfile.phone || '',
        dob: userProfile.dob || '',
        nid: userProfile.nid || '',
        gender: userProfile.gender || 'Male',
        maritalStatus: userProfile.maritalStatus || 'Single',
        presentAddress: userProfile.presentAddress || '',
        permanentAddress: userProfile.permanentAddress || '',
        passportNumber: userProfile.passportNumber || '',
        passportExpiry: userProfile.passportExpiry || '',
        passportCountry: userProfile.passportCountry || 'Bangladesh',
        emergencyContact: userProfile.emergencyContact || '',
        nationality: userProfile.nationality || 'Bangladesh',
        religion: userProfile.religion || 'Islam',
        preferredLanguage: userProfile.preferredLanguage || 'English',
      });
    }
  }, [userProfile]);

  const loadData = useCallback(async () => {
    if (!firebaseUser) return;
    try {
      const [bks, trvs, revs] = await Promise.all([
        fetchUserBookings(firebaseUser.uid),
        fetchUserTravelers(firebaseUser.uid),
        fetchUserReviews(firebaseUser.uid),
      ]);
      setBookings(bks);
      setTravelers(trvs);
      setReviews(revs);
    } catch (err) {
      setActionError(formatUserFacingError(err, 'Unable to load your account records.'));
    }
  }, [firebaseUser]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  if (!firebaseUser) {
    return (
      <div className="bg-[#F5F7FA] min-h-[70vh] flex items-center justify-center p-6">
        <div className="max-w-md w-full rounded-2xl bg-white border border-slate-200 p-8 text-center shadow-sm">
          <UserIcon className="h-12 w-12 text-[#00026E] mx-auto" />
          <h2 className="text-xl font-extrabold text-[#00026E] mt-3">Sign in to access your account</h2>
          <p className="text-xs text-slate-500 mt-1">
            View your bookings, saved travelers, e-tickets, wishlist, and Club Limitless rewards.
          </p>
          <button
            type="button"
            onClick={onOpenAuth}
            className="mt-5 w-full rounded-xl bg-[#FCCD03] py-3 text-sm font-extrabold text-[#00026E] cursor-pointer"
          >
            Sign In / Sign Up
          </button>
        </div>
      </div>
    );
  }

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingProfile(true);
    setProfileNotice('');
    setActionError('');
    try {
      const displayName = `${form.firstName} ${form.lastName}`.trim() || userProfile?.displayName || 'Traveler';
      await updateOwnProfile(firebaseUser.uid, { ...form, displayName });
      await refreshProfile();
      setEditingProfile(false);
      setProfileNotice('Profile saved successfully.');
    } catch (err) {
      setActionError(formatUserFacingError(err, 'Unable to update your profile.'));
    } finally {
      setSavingProfile(false);
    }
  };

  const handleAddTraveler = async (e: React.FormEvent) => {
    e.preventDefault();
    setActionError('');
    if (!firebaseUser.emailVerified) {
      setActionError('Please verify your email address before saving co-traveler profiles.');
      return;
    }
    if (!newTraveler.firstName.trim() || !newTraveler.lastName.trim()) {
      setActionError('Please enter both first and last name for the traveler.');
      return;
    }
    try {
      await saveTravelerDoc(firebaseUser.uid, newTraveler);
      setNewTraveler({ title: 'MR.', firstName: '', lastName: '', nationality: 'Bangladesh', passportNumber: '' });
      await loadData();
    } catch (err) {
      setActionError(formatUserFacingError(err, 'Unable to save traveler.'));
    }
  };

  const handleCreateReview = async (e: React.FormEvent) => {
    e.preventDefault();
    setActionError('');
    if (!firebaseUser.emailVerified) {
      setActionError('Please verify your email address before publishing a review.');
      return;
    }
    if (revTarget.trim().length < 2 || revComment.trim().length < 2) {
      setActionError('Please enter a property/airline name and a short comment.');
      return;
    }
    try {
      await createReviewDoc({
        userId: firebaseUser.uid,
        authorName: userProfile?.displayName || 'Traveler',
        targetType: revType,
        targetTitle: revTarget.trim(),
        rating: revRating,
        comment: revComment.trim(),
      });
      setRevTarget('');
      setRevComment('');
      await loadData();
    } catch (err) {
      setActionError(formatUserFacingError(err, 'Unable to publish review.'));
    }
  };

  const filteredBookings = bookings.filter((b) => bookingFilter === 'all' || b.status === bookingFilter);

  return (
    <div className="bg-[#F5F7FA] min-h-screen py-8">
      <div className="max-w-[1180px] mx-auto px-4 sm:px-6">
        {!firebaseUser.emailVerified && (
          <div className="mb-5 rounded-xl bg-amber-50 border border-amber-200 px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-xs text-amber-900">
            <span>Please verify your email ({firebaseUser.email}) to unlock bookings &amp; inquiries.</span>
            <button
              type="button"
              onClick={async () => {
                setActionError('');
                try {
                  await resendVerification();
                  setProfileNotice('Verification email sent. Please check your inbox.');
                } catch (err) {
                  setActionError(formatUserFacingError(err, 'Unable to send verification email.'));
                }
              }}
              className="rounded-lg bg-amber-600 px-3 py-1.5 font-bold text-white cursor-pointer"
            >
              Resend Verification Email
            </button>
          </div>
        )}

        {actionError && (
          <div className="mb-5 rounded-xl bg-rose-50 border border-rose-200 px-4 py-3 flex items-center justify-between gap-3 text-xs text-rose-800">
            <span>{actionError}</span>
            <button
              type="button"
              onClick={() => setActionError('')}
              className="font-bold text-rose-700 hover:underline cursor-pointer"
            >
              Dismiss
            </button>
          </div>
        )}

        {/* BOOKINGS VIEW */}
        {mode === 'bookings' && (
          <div className="space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h1 className="text-2xl font-extrabold text-[#00026E]">My Bookings</h1>
              <div className="flex gap-1.5 bg-white p-1 rounded-lg border border-slate-200 text-xs font-bold">
                {(['all', 'pending', 'confirmed', 'cancelled'] as const).map((st) => (
                  <button
                    key={st}
                    type="button"
                    onClick={() => setBookingFilter(st)}
                    className={`px-3 py-1.5 rounded-md capitalize cursor-pointer ${
                      bookingFilter === st ? 'bg-[#00026E] text-white' : 'text-slate-600'
                    }`}
                  >
                    {st}
                  </button>
                ))}
              </div>
            </div>

            {filteredBookings.length === 0 ? (
              <div className="rounded-2xl bg-white border border-slate-200 p-10 text-center text-xs text-slate-500">
                <Briefcase className="h-10 w-10 text-slate-300 mx-auto mb-2" />
                No bookings found in this category.
              </div>
            ) : (
              <div className="space-y-3">
                {filteredBookings.map((b) => {
                  const TypeIcon =
                    b.bookingType === 'flight'
                      ? Plane
                      : b.bookingType === 'hotel'
                        ? BedDouble
                        : b.bookingType === 'tour'
                          ? Compass
                          : b.bookingType === 'giftcard'
                            ? Gift
                            : FileCheck2;

                  const ticketInfo = getCustomerTicketDisplay(b);

                  const showAirlineVerify =
                    b.bookingType === 'flight' &&
                    (ticketInfo.isReady ||
                      b.status === 'confirmed' ||
                      b.status === 'checked_in' ||
                      b.status === 'completed');

                  return (
                    <div key={b.id} className="rounded-xl bg-white border border-slate-200 p-5 flex flex-col gap-3.5 shadow-xs">
                      <div className="flex flex-wrap items-center justify-between gap-4">
                      <div className="flex items-start gap-3.5">
                        <div className="h-10 w-10 rounded-lg bg-[#00026E]/10 text-[#00026E] flex items-center justify-center shrink-0 mt-0.5">
                          <TypeIcon className="h-5 w-5" />
                        </div>
                        <div>
                          <div className="flex flex-wrap items-center gap-2 text-xs">
                            <span className="font-mono font-bold text-[#00026E]">{b.bookingRef}</span>
                            <span className="uppercase font-bold text-slate-400">· {b.bookingType}</span>
                            <span className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase ${
                              b.status === 'confirmed' || b.status === 'completed'
                                ? 'bg-emerald-100 text-emerald-800'
                                : b.status === 'cancelled'
                                  ? 'bg-rose-100 text-rose-800'
                                  : 'bg-amber-100 text-amber-800'
                            }`}>
                              {b.status}
                            </span>
                            {(ticketInfo.isReady || (b.bookingType === 'flight' && b.status !== 'cancelled')) && (
                              <span className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase ${
                                ticketInfo.deliveryStatus === 'delivered'
                                  ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                                  : ticketInfo.deliveryStatus === 'issued'
                                    ? 'bg-indigo-50 text-indigo-700 border border-indigo-200'
                                    : 'bg-amber-50 text-amber-800 border border-amber-200'
                              }`}>
                                {ticketInfo.deliveryStatus === 'delivered'
                                  ? 'E-Ticket Delivered'
                                  : ticketInfo.deliveryStatus === 'issued'
                                    ? 'PNR Issued'
                                    : 'Pending Issuance'}
                              </span>
                            )}
                            {b.promoCode && (
                              <span className="inline-flex items-center gap-1 rounded bg-emerald-50 px-2 py-0.5 text-[10px] font-bold text-emerald-700 font-mono">
                                <Tag className="h-2.5 w-2.5" /> {b.promoCode}
                              </span>
                            )}
                          </div>
                          <h3 className="text-base font-extrabold text-[#00026E] mt-1">{b.title}</h3>
                          {b.subtitle && (
                            <p className="text-xs font-medium text-slate-600 mt-0.5">{b.subtitle}</p>
                          )}
                          <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-500">
                            {(b.origin || b.destination) && (
                              <span className="inline-flex items-center gap-1">
                                <MapPin className="h-3.5 w-3.5 text-slate-400" />
                                {b.origin ? `${b.origin} → ${b.destination || ''}` : b.destination}
                              </span>
                            )}
                            {b.checkInDate && (
                              <span className="inline-flex items-center gap-1">
                                <Calendar className="h-3.5 w-3.5 text-slate-400" />
                                {b.checkInDate}{b.checkOutDate ? ` → ${b.checkOutDate}` : ''}
                              </span>
                            )}
                            <span>{b.travelersCount} Traveler(s)</span>
                          </div>
                          {ticketInfo.isReady ? (
                            <div className="mt-2.5 flex flex-wrap items-center gap-2 rounded-lg bg-[#F5F7FA] border border-slate-200 px-3 py-2 text-[11px]">
                              <span>
                                <span className="text-slate-400 font-semibold">Res PNR:</span>{' '}
                                <span className="font-mono font-extrabold text-[#00026E]">{ticketInfo.reservationPnr}</span>
                              </span>
                              <span className="border-l border-slate-200 pl-2">
                                <span className="text-slate-400 font-semibold">Airline PNR:</span>{' '}
                                <span className="font-mono font-extrabold text-[#00026E]">{ticketInfo.airlinePnr}</span>
                              </span>
                              <span className="border-l border-slate-200 pl-2">
                                <span className="text-slate-400 font-semibold">E-Ticket #:</span>{' '}
                                <span className="font-mono font-extrabold text-emerald-700">{ticketInfo.ticketNumber}</span>
                              </span>
                            </div>
                          ) : (
                            b.bookingType === 'flight' &&
                            b.status !== 'cancelled' && (
                              <p className="mt-2 rounded-lg bg-amber-50/80 border border-amber-200/80 px-3 py-1.5 text-[11px] font-medium text-amber-900">
                                Reservation PNR, Airline PNR, and E-Ticket PDF will unlock once our ticketing desk issues your reservation.
                              </p>
                            )
                          )}
                          {b.notes && (
                            <p className="mt-1.5 text-[11px] text-slate-500 line-clamp-1">{b.notes}</p>
                          )}
                          {b.paymentMethod && (
                            <div className="mt-2 flex items-center gap-2">
                              <PaymentLogo id={resolvePaymentBrand(b.paymentMethod)} size="sm" />
                              <span className="text-[11px] font-semibold text-slate-600">{b.paymentMethod}</span>
                            </div>
                          )}
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
                        <div className="text-right mr-1">
                          <span className="text-[10px] uppercase font-bold text-slate-400 block">
                            {b.paymentStatus === 'paid' ? 'Paid' : 'Payable'}
                          </span>
                          <span className="text-base font-extrabold text-[#00026E] tabular-nums">
                            {formatPrice(b.totalAmount, b.currency)}
                          </span>
                        </div>
                        {ticketInfo.isReady && (
                          <>
                            <button
                              type="button"
                              onClick={() =>
                                void downloadETicketPdf(b, settings, {
                                  withPrice: true,
                                  displayCurrency: currency,
                                  exchangeRateBdt: settings.exchangeRateBdt || 120,
                                })
                              }
                              className="rounded-lg bg-[#FCCD03] hover:bg-[#eec100] px-2.5 py-1.5 text-xs font-extrabold text-[#00026E] inline-flex items-center gap-1 cursor-pointer"
                            >
                              <Download className="h-3.5 w-3.5" /> PDF (With Price)
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                void downloadETicketPdf(b, settings, {
                                  withPrice: false,
                                  displayCurrency: currency,
                                  exchangeRateBdt: settings.exchangeRateBdt || 120,
                                })
                              }
                              className="rounded-lg border border-[#00026E] hover:bg-slate-50 px-2.5 py-1.5 text-xs font-bold text-[#00026E] inline-flex items-center gap-1 cursor-pointer"
                            >
                              <FileText className="h-3.5 w-3.5" /> PDF (Without Price)
                            </button>
                          </>
                        )}
                        <button
                          type="button"
                          onClick={() => setInvoiceBooking(b)}
                          className="rounded-lg border border-slate-200 hover:border-[#00026E] px-3 py-1.5 text-xs font-bold text-[#00026E] inline-flex items-center gap-1 cursor-pointer"
                        >
                          <Printer className="h-3.5 w-3.5" /> Details
                        </button>
                        {b.paymentStatus === 'unpaid' && b.status === 'pending' && (
                          <button
                            type="button"
                            onClick={() => onPayBooking(b)}
                            className="rounded-lg bg-[#FCCD03] hover:bg-[#eec100] px-3 py-1.5 text-xs font-bold text-[#00026E] cursor-pointer"
                          >
                            Pay Now
                          </button>
                        )}
                        {b.status !== 'cancelled' && b.status !== 'completed' && (
                          <button
                            type="button"
                            onClick={async () => {
                              setActionError('');
                              try {
                                await cancelBookingCustomer(b.id, 'Cancelled by customer');
                                await loadData();
                              } catch (err) {
                                setActionError(formatUserFacingError(err, 'Unable to cancel booking.'));
                              }
                            }}
                            className="rounded-lg border border-rose-200 hover:bg-rose-50 px-3 py-1.5 text-xs font-bold text-rose-600 cursor-pointer"
                          >
                            Cancel
                          </button>
                        )}
                      </div>
                      </div>
                      {showAirlineVerify && (
                        <AirlineVerificationPanel booking={b} compact />
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* SAVED WISHLIST VIEW */}
        {mode === 'saved' && (
          <div className="space-y-5">
            <h1 className="text-2xl font-extrabold text-[#00026E]">Saved Wishlist</h1>
            {savedItems.length === 0 ? (
              <div className="rounded-2xl bg-white border border-slate-200 p-10 text-center text-xs text-slate-500">
                <Bookmark className="h-10 w-10 text-slate-300 mx-auto mb-2" />
                You haven&apos;t saved any flights, hotels, or tours yet.
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                {savedItems.map((item) => (
                  <div key={item.id} className="rounded-xl bg-white border border-slate-200 p-4 flex flex-col justify-between">
                    <div>
                      <span className="text-[10px] font-bold uppercase text-blue-700">{item.itemType}</span>
                      <h3 className="text-sm font-extrabold text-[#00026E] mt-1">{item.title}</h3>
                      <p className="text-xs text-slate-500 mt-1">{item.subtitle}</p>
                    </div>
                    <div className="mt-4 pt-3 border-t border-slate-100 flex items-center justify-between">
                      <span className="text-sm font-extrabold text-[#00026E] tabular-nums">
                        {formatPrice(item.price, item.currency)}
                      </span>
                      <button
                        type="button"
                        onClick={async () => {
                          setActionError('');
                          try {
                            await deleteSavedItemDoc(firebaseUser.uid, item.id);
                            await refreshProfile();
                          } catch (err) {
                            setActionError(formatUserFacingError(err, 'Unable to remove saved item.'));
                          }
                        }}
                        className="text-xs font-bold text-rose-600 hover:underline cursor-pointer"
                      >
                        Remove
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* MY REVIEWS VIEW */}
        {mode === 'reviews' && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <div className="lg:col-span-5 rounded-2xl bg-white border border-slate-200 p-6 space-y-4">
              <h2 className="text-lg font-extrabold text-[#00026E]">Write a Review</h2>
              <form onSubmit={handleCreateReview} className="space-y-3">
                <AnimatedSelectField
                  ariaLabel="Review service type"
                  showDescriptionInTrigger={false}
                  dropdownMinWidth={210}
                  value={revType}
                  onChange={(val) => setRevType(val as typeof revType)}
                  options={[
                    { value: 'hotel', label: 'Hotel' },
                    { value: 'tour', label: 'Tour Package' },
                    { value: 'flight', label: 'Flight' },
                  ]}
                />
                <input
                  type="text"
                  required
                  value={revTarget}
                  onChange={(e) => setRevTarget(e.target.value)}
                  placeholder="Property / Tour / Airline Name"
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
                />
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">Rating (1-5)</label>
                  <input
                    type="number"
                    min={1}
                    max={5}
                    value={revRating}
                    onChange={(e) => setRevRating(Number(e.target.value))}
                    className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
                  />
                </div>
                <textarea
                  rows={3}
                  required
                  value={revComment}
                  onChange={(e) => setRevComment(e.target.value)}
                  placeholder="Share your travel experience..."
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
                />
                <button type="submit" className="w-full rounded-xl bg-[#FCCD03] py-2.5 text-sm font-extrabold text-[#00026E] cursor-pointer">
                  Publish Review
                </button>
              </form>
            </div>
            <div className="lg:col-span-7 space-y-3">
              <h2 className="text-lg font-extrabold text-[#00026E]">My Published Reviews</h2>
              {reviews.length === 0 ? (
                <div className="rounded-xl bg-white border border-slate-200 p-8 text-center text-xs text-slate-500">
                  No reviews submitted yet.
                </div>
              ) : (
                reviews.map((r) => (
                  <div key={r.id} className="rounded-xl bg-white border border-slate-200 p-4 flex justify-between gap-4">
                    <div>
                      <span className="text-[10px] font-bold uppercase text-blue-700">{r.targetType}</span>
                      <h3 className="text-sm font-extrabold text-[#00026E]">{r.targetTitle}</h3>
                      <p className="text-xs text-amber-500 font-bold mt-0.5">{'★'.repeat(r.rating)}</p>
                      <p className="text-xs text-slate-600 mt-1">{r.comment}</p>
                    </div>
                    <button
                      type="button"
                      onClick={async () => {
                        setActionError('');
                        try {
                          await deleteReviewDoc(r.id);
                          await loadData();
                        } catch (err) {
                          setActionError(formatUserFacingError(err, 'Unable to delete review.'));
                        }
                      }}
                      className="text-rose-600 hover:text-rose-800 cursor-pointer self-start"
                      aria-label="Delete review"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                ))
              )}
            </div>
          </div>
        )}

        {/* PROFILE VIEW */}
        {mode === 'profile' && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <aside className="lg:col-span-3">
              <div className="rounded-2xl bg-white border border-slate-200 p-5 space-y-5">
                <div className="text-center pb-4 border-b border-slate-100">
                  <div className="h-16 w-16 rounded-full bg-[#00026E] text-[#FCCD03] mx-auto flex items-center justify-center text-xl font-extrabold">
                    {(userProfile?.displayName || 'MT').slice(0, 2).toUpperCase()}
                  </div>
                  <p className="text-sm font-extrabold text-[#00026E] mt-2">{userProfile?.displayName}</p>
                  <span className="inline-flex items-center gap-1 mt-1 rounded bg-amber-100 px-2.5 py-0.5 text-[11px] font-bold text-amber-800">
                    <Award className="h-3.5 w-3.5" /> {userProfile?.loyaltyTier || 'Bronze'} · {userProfile?.loyaltyPoints ?? 120} pts
                  </span>
                </div>

                <nav className="space-y-1 text-xs font-bold">
                  {[
                    ['personal', 'Personal Info', UserIcon],
                    ['travelers', 'Travelers', Users],
                    ['settings', 'Settings', Settings],
                  ].map(([id, label, Icon]) => {
                    const IconComp = Icon as typeof UserIcon;
                    const active = section === id;
                    return (
                      <button
                        key={id as string}
                        type="button"
                        onClick={() => setSection(id as ProfileSection)}
                        className={`w-full flex items-center gap-2.5 px-3 py-2.5 rounded-lg cursor-pointer ${
                          active ? 'bg-[#00026E] text-white' : 'text-slate-600 hover:bg-slate-50'
                        }`}
                      >
                        <IconComp className="h-4 w-4" /> {label as string}
                      </button>
                    );
                  })}
                  <button
                    type="button"
                    onClick={() => void signOut()}
                    className="w-full flex items-center gap-2.5 px-3 py-2.5 rounded-lg text-rose-600 hover:bg-rose-50 cursor-pointer"
                  >
                    <LogOut className="h-4 w-4" /> Log Out
                  </button>
                </nav>
              </div>
            </aside>

            <div className="lg:col-span-9">
              {section === 'personal' && (
                <div className="rounded-2xl bg-white border border-slate-200 p-6 space-y-5">
                  <div className="flex items-center justify-between border-b border-slate-100 pb-4">
                    <div>
                      <h2 className="text-lg font-extrabold text-[#00026E]">
                        {editingProfile ? 'Edit Profile' : 'Profile'}
                      </h2>
                      <p className="text-xs text-slate-500">Basic info &amp; travel KYC used for fast booking checkout</p>
                    </div>
                    {!editingProfile && (
                      <button
                        type="button"
                        onClick={() => setEditingProfile(true)}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-[#00026E] px-3.5 py-2 text-xs font-bold text-[#00026E] cursor-pointer"
                      >
                        <Edit3 className="h-3.5 w-3.5" /> Edit
                      </button>
                    )}
                  </div>

                  {profileNotice && (
                    <div className="rounded-lg bg-emerald-50 border border-emerald-200 p-3 text-xs text-emerald-900 flex items-center gap-2">
                      <CheckCircle2 className="h-4 w-4 text-emerald-600" /> {profileNotice}
                    </div>
                  )}

                  {editingProfile ? (
                    <form onSubmit={handleSaveProfile} className="space-y-4">
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                        <div>
                          <label className="font-bold text-slate-700 block mb-1.5">First Name</label>
                          <input type="text" value={form.firstName} onChange={(e) => setForm({ ...form, firstName: e.target.value })} className="mti-field-box w-full min-h-[42px] rounded-xl border border-slate-200 px-3 py-2 bg-white font-semibold" />
                        </div>
                        <div>
                          <label className="font-bold text-slate-700 block mb-1.5">Last Name</label>
                          <input type="text" value={form.lastName} onChange={(e) => setForm({ ...form, lastName: e.target.value })} className="mti-field-box w-full min-h-[42px] rounded-xl border border-slate-200 px-3 py-2 bg-white font-semibold" />
                        </div>
                        <div>
                          <label className="font-bold text-slate-700 block mb-1.5">Date of Birth</label>
                          <FieldDatePicker
                            variant="dob"
                            value={form.dob}
                            onChange={(iso) => setForm({ ...form, dob: iso })}
                            ariaLabel="Profile Date of Birth"
                          />
                        </div>
                        <div>
                          <label className="font-bold text-slate-700 block mb-1.5">National ID</label>
                          <input type="text" value={form.nid} onChange={(e) => setForm({ ...form, nid: e.target.value })} className="mti-field-box w-full min-h-[42px] rounded-xl border border-slate-200 px-3 py-2 bg-white font-mono font-bold" />
                        </div>
                        <div>
                          <label className="font-bold text-slate-700 block mb-1.5">Gender</label>
                          <AnimatedGenderSelector
                            value={form.gender}
                            onChange={(val) => setForm({ ...form, gender: val })}
                          />
                        </div>
                        <div>
                          <label className="font-bold text-slate-700 block mb-1.5">Marital Status</label>
                          <AnimatedSelectField
                            ariaLabel="Marital Status"
                            value={form.maritalStatus}
                            onChange={(val) => setForm({ ...form, maritalStatus: val })}
                            align="right"
                            options={[
                              { value: 'Single', label: 'Single' },
                              { value: 'Married', label: 'Married' },
                            ]}
                          />
                        </div>
                        <div className="sm:col-span-2">
                          <label className="font-bold text-slate-700 block mb-1.5">Present Address</label>
                          <input type="text" value={form.presentAddress} onChange={(e) => setForm({ ...form, presentAddress: e.target.value })} className="mti-field-box w-full min-h-[42px] rounded-xl border border-slate-200 px-3 py-2 bg-white font-semibold" />
                        </div>
                        <div>
                          <label className="font-bold text-slate-700 block mb-1.5">Passport Number</label>
                          <input type="text" value={form.passportNumber} onChange={(e) => setForm({ ...form, passportNumber: e.target.value.toUpperCase() })} className="mti-field-box w-full min-h-[42px] rounded-xl border border-slate-200 px-3 py-2 bg-white font-mono font-bold uppercase" />
                        </div>
                        <div>
                          <label className="font-bold text-slate-700 block mb-1.5">Passport Expiry Date</label>
                          <FieldDatePicker
                            variant="expiry"
                            value={form.passportExpiry}
                            onChange={(iso) => setForm({ ...form, passportExpiry: iso })}
                            ariaLabel="Profile Passport Expiry Date"
                            align="right"
                          />
                        </div>
                        <div>
                          <label className="font-bold text-slate-700 block mb-1.5">Emergency Contact</label>
                          <input type="text" value={form.emergencyContact} onChange={(e) => setForm({ ...form, emergencyContact: e.target.value })} className="mti-field-box w-full min-h-[42px] rounded-xl border border-slate-200 px-3 py-2 bg-white font-semibold" />
                        </div>
                        <div>
                          <label className="font-bold text-slate-700 block mb-1.5">Nationality</label>
                          <AnimatedCountryField
                            value={form.nationality}
                            onChange={(country) => setForm({ ...form, nationality: country })}
                            ariaLabel="Profile Nationality"
                            align="right"
                          />
                        </div>
                      </div>
                      <div className="flex justify-end gap-2">
                        <button type="button" onClick={() => setEditingProfile(false)} className="rounded-lg border border-slate-300 px-4 py-2 text-xs font-bold cursor-pointer">
                          Close
                        </button>
                        <button type="submit" disabled={savingProfile} className="inline-flex items-center gap-1.5 rounded-lg bg-[#00026E] px-5 py-2 text-xs font-bold text-white cursor-pointer disabled:opacity-60">
                          {savingProfile && <InlineSpinner size="xs" tone="gold" />}
                          <span>{savingProfile ? 'Saving...' : 'Save'}</span>
                        </button>
                      </div>
                    </form>
                  ) : (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
                      {[
                        ['Name', userProfile?.displayName || '—'],
                        ['Email', userProfile?.email || '—'],
                        ['Phone', form.phone || 'Not provided'],
                        ['Date of Birth', form.dob || 'Not provided'],
                        ['Passport Number', form.passportNumber || 'Not provided'],
                        ['Nationality', form.nationality || 'Bangladesh'],
                        ['Present Address', form.presentAddress || 'Not provided'],
                        ['Emergency Contact', form.emergencyContact || 'Not provided'],
                      ].map(([k, v]) => (
                        <div key={k} className="rounded-lg bg-[#F5F7FA] p-3">
                          <span className="text-slate-400 block">{k}</span>
                          <strong className="text-[#00026E]">{v}</strong>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {section === 'travelers' && (
                <div className="rounded-2xl bg-white border border-slate-200 p-6 space-y-5">
                  <h2 className="text-lg font-extrabold text-[#00026E]">Saved Travelers</h2>
                  <div className="space-y-2.5">
                    {travelers.map((t) => (
                      <div key={t.id} className="rounded-xl border border-slate-200 p-4 flex items-center justify-between text-xs">
                        <div>
                          <p className="font-extrabold text-[#00026E]">{t.title} {t.firstName} {t.lastName}</p>
                          <p className="text-slate-500">{t.nationality} {t.passportNumber ? `· Passport ${t.passportNumber}` : ''}</p>
                        </div>
                        <button
                          type="button"
                          onClick={async () => {
                            setActionError('');
                            try {
                              await deleteTravelerDoc(firebaseUser.uid, t.id);
                              await loadData();
                            } catch (err) {
                              setActionError(formatUserFacingError(err, 'Unable to remove traveler.'));
                            }
                          }}
                          className="text-rose-600 cursor-pointer"
                          aria-label="Remove traveler"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    ))}
                  </div>

                  <form onSubmit={handleAddTraveler} className="rounded-xl bg-[#F5F7FA] p-4 space-y-3 border border-slate-200">
                    <p className="text-xs font-extrabold text-[#00026E] flex items-center gap-1"><Plus className="h-3.5 w-3.5" /> Add Traveler</p>
                    <div className="grid grid-cols-1 sm:grid-cols-4 gap-2.5 text-xs">
                      <AnimatedSelectField
                        ariaLabel="Traveler Title"
                        value={newTraveler.title}
                        onChange={(val) => setNewTraveler({ ...newTraveler, title: val as 'MR.' | 'MS.' | 'MRS.' })}
                        options={[
                          { value: 'MR.', label: 'MR.' },
                          { value: 'MS.', label: 'MS.' },
                          { value: 'MRS.', label: 'MRS.' },
                        ]}
                      />
                      <input type="text" required placeholder="First Name" value={newTraveler.firstName} onChange={(e) => setNewTraveler({ ...newTraveler, firstName: e.target.value })} className="mti-field-box min-h-[42px] rounded-xl border border-slate-200 px-3 py-2 bg-white font-semibold" />
                      <input type="text" required placeholder="Last Name" value={newTraveler.lastName} onChange={(e) => setNewTraveler({ ...newTraveler, lastName: e.target.value })} className="mti-field-box min-h-[42px] rounded-xl border border-slate-200 px-3 py-2 bg-white font-semibold" />
                      <input type="text" placeholder="Passport #" value={newTraveler.passportNumber} onChange={(e) => setNewTraveler({ ...newTraveler, passportNumber: e.target.value.toUpperCase() })} className="mti-field-box min-h-[42px] rounded-xl border border-slate-200 px-3 py-2 bg-white font-mono font-bold uppercase" />
                    </div>
                    <button type="submit" className="rounded-xl bg-[#00026E] hover:bg-[#0B177C] px-5 py-2 text-xs font-extrabold text-white cursor-pointer">
                      Save Traveler
                    </button>
                  </form>
                </div>
              )}

              {section === 'settings' && (
                <div className="rounded-2xl bg-white border border-slate-200 p-6 space-y-4">
                  <h2 className="text-lg font-extrabold text-[#00026E]">Account Settings</h2>
                  <div className="space-y-3 text-xs">
                    <div className="rounded-xl bg-[#F5F7FA] p-4 flex items-center justify-between">
                      <div>
                        <span className="text-slate-400 block">Primary Email</span>
                        <strong className="text-[#00026E]">{firebaseUser.email}</strong>
                      </div>
                      <span className={`font-bold ${firebaseUser.emailVerified ? 'text-emerald-700' : 'text-amber-700'}`}>
                        {firebaseUser.emailVerified ? 'Verified' : 'Unverified'}
                      </span>
                    </div>
                    <div className="rounded-xl bg-[#F5F7FA] p-4">
                      <span className="text-slate-400 block">Role &amp; Account Status</span>
                      <strong className="text-[#00026E] uppercase">{userProfile?.role} · {userProfile?.accountStatus}</strong>
                    </div>
                  </div>
                </div>
              )}
            </div>
          </div>
        )}
      </div>

      {/* Printable Detailed E-Ticket & Invoice Modal */}
      {invoiceBooking && (() => {
        const modalTicket = getCustomerTicketDisplay(invoiceBooking);
        return (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4" onClick={() => setInvoiceBooking(null)}>
          <div className="w-full max-w-2xl rounded-2xl bg-white shadow-2xl overflow-hidden max-h-[90vh] overflow-y-auto" onClick={(e) => e.stopPropagation()}>
            <div className="bg-[#00026E] text-white px-6 py-4 flex flex-wrap items-center justify-between gap-2">
              <div>
                <p className="text-[11px] font-bold uppercase tracking-widest text-[#FCCD03]">Maliha Travels International (MTI)</p>
                <h3 className="text-lg font-extrabold mt-0.5">Official E-Ticket &amp; Booking Voucher</h3>
                <p className="text-xs font-mono text-blue-200">
                  Ref: {invoiceBooking.bookingRef}
                  {modalTicket.isReady ? ` · Res PNR: ${modalTicket.reservationPnr} · Airline PNR: ${modalTicket.airlinePnr}` : ' · PNR Pending Desk Issuance'}
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {modalTicket.isReady && (
                  <>
                    <button
                      type="button"
                      onClick={() =>
                        void downloadETicketPdf(invoiceBooking, settings, {
                          withPrice: true,
                          displayCurrency: currency,
                          exchangeRateBdt: settings.exchangeRateBdt || 120,
                        })
                      }
                      className="rounded-lg bg-[#FCCD03] px-3 py-1.5 text-xs font-extrabold text-[#00026E] inline-flex items-center gap-1 cursor-pointer"
                    >
                      <Download className="h-3.5 w-3.5" /> PDF (With Price)
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        void downloadETicketPdf(invoiceBooking, settings, {
                          withPrice: false,
                          displayCurrency: currency,
                          exchangeRateBdt: settings.exchangeRateBdt || 120,
                        })
                      }
                      className="rounded-lg bg-white/15 hover:bg-white/25 px-3 py-1.5 text-xs font-bold text-white inline-flex items-center gap-1 cursor-pointer"
                    >
                      <FileText className="h-3.5 w-3.5" /> PDF (Without Price)
                    </button>
                  </>
                )}
                <button type="button" onClick={() => window.print()} className="rounded-lg bg-white/15 hover:bg-white/25 px-3 py-1.5 text-xs font-bold text-white inline-flex items-center gap-1 cursor-pointer">
                  <Printer className="h-3.5 w-3.5" /> Print
                </button>
                <button type="button" onClick={() => setInvoiceBooking(null)} className="rounded-lg bg-white/10 hover:bg-white/20 p-1.5 text-white cursor-pointer" aria-label="Close modal">
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>

            <div className="p-6 space-y-5 text-xs">
              {(invoiceBooking.bookingType === 'flight' || modalTicket.isReady) && (
                <div className="rounded-xl border border-indigo-200 bg-indigo-50/60 p-4">
                  <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
                    <span className="text-[10px] font-extrabold uppercase tracking-wider text-indigo-900">
                      GDS PNR &amp; E-Ticket Credentials
                    </span>
                    <span className={`px-2 py-0.5 rounded text-[10px] font-extrabold uppercase ${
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
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div className="rounded-lg bg-white border border-indigo-100 px-3 py-2">
                      <span className="text-[10px] font-bold uppercase text-slate-400 block">Reservation PNR</span>
                      <span className="font-mono text-sm font-extrabold text-[#00026E]">
                        {modalTicket.reservationPnr}
                      </span>
                    </div>
                    <div className="rounded-lg bg-white border border-indigo-100 px-3 py-2">
                      <span className="text-[10px] font-bold uppercase text-slate-400 block">Airline PNR</span>
                      <span className="font-mono text-sm font-extrabold text-[#00026E]">
                        {modalTicket.airlinePnr}
                      </span>
                    </div>
                    <div className="rounded-lg bg-white border border-indigo-100 px-3 py-2">
                      <span className="text-[10px] font-bold uppercase text-slate-400 block">E-Ticket Number(s)</span>
                      <span className={`font-mono text-sm font-extrabold break-all ${modalTicket.isReady ? 'text-emerald-700' : 'text-amber-700'}`}>
                        {modalTicket.ticketNumber}
                      </span>
                    </div>
                  </div>
                  {modalTicket.isReady && invoiceBooking.ticketDeliveredAt && (
                    <p className="mt-2 text-[11px] text-indigo-800">
                      Delivered on {new Date(invoiceBooking.ticketDeliveredAt).toLocaleString()}
                    </p>
                  )}
                </div>
              )}

              {(invoiceBooking.bookingType === 'flight' || modalTicket.isReady) && (
                <AirlineVerificationPanel
                  booking={invoiceBooking}
                  onDownloadPdf={(withPrice) =>
                    void downloadETicketPdf(invoiceBooking, settings, {
                      withPrice,
                      displayCurrency: currency,
                      exchangeRateBdt: settings.exchangeRateBdt || 120,
                    })
                  }
                />
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="rounded-xl bg-[#F5F7FA] border border-slate-200 p-4 space-y-1.5">
                  <p className="text-[10px] font-extrabold uppercase tracking-wider text-slate-400">Itinerary &amp; Schedule</p>
                  <p className="text-sm font-extrabold text-[#00026E]">{invoiceBooking.title}</p>
                  {invoiceBooking.subtitle && <p className="text-slate-600 font-medium">{invoiceBooking.subtitle}</p>}
                  {(invoiceBooking.origin || invoiceBooking.destination) && (
                    <p className="text-slate-700">
                      <strong>Route:</strong> {invoiceBooking.origin ? `${invoiceBooking.origin} → ${invoiceBooking.destination || ''}` : invoiceBooking.destination}
                    </p>
                  )}
                  <p className="text-slate-700">
                    <strong>Dates:</strong> {invoiceBooking.checkInDate || 'TBD'} {invoiceBooking.checkOutDate ? `→ ${invoiceBooking.checkOutDate}` : ''}
                  </p>
                  <p className="text-slate-700"><strong>Supplier:</strong> {invoiceBooking.provider || 'Maliha Travels International'}</p>
                  {invoiceBooking.addonsSummary && (
                    <p className="text-slate-700"><strong>Add-ons:</strong> {invoiceBooking.addonsSummary}</p>
                  )}
                </div>

                <div className="rounded-xl bg-[#F5F7FA] border border-slate-200 p-4 space-y-1.5">
                  <p className="text-[10px] font-extrabold uppercase tracking-wider text-slate-400">Traveler &amp; Payment</p>
                  <p className="text-sm font-extrabold text-[#00026E]">{invoiceBooking.customerName}</p>
                  <p className="text-slate-600">{invoiceBooking.customerEmail}</p>
                  {invoiceBooking.customerPhone && <p className="text-slate-600">{invoiceBooking.customerPhone}</p>}
                  <p className="text-slate-700"><strong>Travelers:</strong> {invoiceBooking.travelersCount}</p>
                  <div className="pt-1 flex items-center gap-2">
                    <PaymentLogo id={resolvePaymentBrand(invoiceBooking.paymentMethod)} size="sm" />
                    <span className="font-semibold text-slate-700">{invoiceBooking.paymentMethod || invoiceBooking.provider}</span>
                  </div>
                  <p className="pt-1">
                    <strong>Status:</strong>{' '}
                    <span className="uppercase font-extrabold text-[#00026E]">
                      {invoiceBooking.status} · {invoiceBooking.paymentStatus}
                    </span>
                  </p>
                </div>
              </div>

              {invoiceBooking.notes && (
                <div className="rounded-xl border border-slate-200 p-3.5 text-slate-600">
                  <span className="text-[10px] font-extrabold uppercase tracking-wider text-slate-400 block mb-1">Booking Notes &amp; Remarks</span>
                  <p>{invoiceBooking.notes}</p>
                </div>
              )}

              <div className="rounded-xl border border-slate-200 p-4 space-y-2">
                <p className="text-[10px] font-extrabold uppercase tracking-wider text-slate-400">Itemized Fare Ledger</p>
                <div className="flex justify-between">
                  <span className="text-slate-600">Base Fare</span>
                  <span className="font-bold tabular-nums">{formatPrice(invoiceBooking.baseAmount, invoiceBooking.currency)}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-600">Service &amp; Markup</span>
                  <span className="font-bold tabular-nums">{formatPrice(invoiceBooking.markupAmount, invoiceBooking.currency)}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-600">Airport &amp; Gov. Taxes</span>
                  <span className="font-bold tabular-nums">{formatPrice(invoiceBooking.taxAmount, invoiceBooking.currency)}</span>
                </div>
                {(invoiceBooking.discountAmount ?? 0) > 0 && (
                  <div className="flex justify-between text-emerald-700 font-bold">
                    <span>Promo Discount {invoiceBooking.promoCode ? `(${invoiceBooking.promoCode})` : ''}</span>
                    <span className="tabular-nums">-{formatPrice(invoiceBooking.discountAmount ?? 0, invoiceBooking.currency)}</span>
                  </div>
                )}
                <div className="pt-2.5 border-t border-slate-200 flex justify-between font-extrabold text-base text-[#00026E]">
                  <span>Total Amount</span>
                  <span className="tabular-nums">{formatPrice(invoiceBooking.totalAmount, invoiceBooking.currency)}</span>
                </div>
              </div>
            </div>
          </div>
        </div>
        );
      })()}
    </div>
  );
}
