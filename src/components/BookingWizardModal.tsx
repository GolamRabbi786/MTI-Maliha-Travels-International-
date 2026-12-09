import React, { useEffect, useMemo, useState } from 'react';
import { X } from 'lucide-react';
import { useAuth } from '../context/AuthContext.tsx';
import {
  calculateBookingPricing,
  formatCurrency,
  formatUserFacingError,
  generateBookingRef,
  validateBookingInput,
} from '../lib/businessLogic.ts';
import { createBookingDoc, fetchUserTravelers } from '../lib/firestoreService.ts';
import { InlineSpinner } from './BrandEmblems.tsx';
import { FieldDatePicker } from './AnimatedFormControls.tsx';
import {
  buildInitialPassengerList,
  PassengerManifestForm,
  resizePassengerList,
  validatePassengerManifest,
} from './PassengerManifestForm.tsx';
import type {
  BookingPassenger,
  BookingType,
  FlightResult,
  HotelResult,
  SavedTraveler,
  TravelPackage,
} from '../lib/types.ts';

export type BookingDraftTarget =
  | { type: 'flight'; item: FlightResult; checkInDate: string; checkOutDate?: string; travelers: number }
  | { type: 'hotel'; item: HotelResult; checkInDate: string; checkOutDate: string; travelers: number }
  | { type: 'package'; item: TravelPackage; checkInDate: string; travelers: number };

interface BookingWizardModalProps {
  target: BookingDraftTarget | null;
  onClose: () => void;
  onSuccess: (bookingRef: string) => void;
  onRequireAuth: () => void;
}

export function BookingWizardModal({
  target,
  onClose,
  onSuccess,
  onRequireAuth,
}: BookingWizardModalProps) {
  const { firebaseUser, userProfile, settings, resendVerification, refreshProfile } = useAuth();
  const [savedTravelers, setSavedTravelers] = useState<SavedTraveler[]>([]);
  const [travelersCount, setTravelersCount] = useState(target?.travelers ?? 1);
  const [passengers, setPassengers] = useState<BookingPassenger[]>(() =>
    buildInitialPassengerList({
      count: target?.travelers ?? 1,
      adults: target?.travelers ?? 1,
      userProfile,
      fallbackEmailName: firebaseUser?.displayName || firebaseUser?.email?.split('@')[0],
    }),
  );
  const [customerEmail, setCustomerEmail] = useState(
    userProfile?.email || firebaseUser?.email || '',
  );
  const [customerPhone, setCustomerPhone] = useState(userProfile?.phone || '');
  const [checkInDate, setCheckInDate] = useState(
    target?.checkInDate || new Date(Date.now() + 7 * 86400000).toISOString().slice(0, 10),
  );
  const [notes, setNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [verificationSent, setVerificationSent] = useState(false);

  useEffect(() => {
    if (firebaseUser) {
      void fetchUserTravelers(firebaseUser.uid).then(setSavedTravelers).catch(() => {});
    }
  }, [firebaseUser]);

  useEffect(() => {
    setPassengers((prev) => resizePassengerList(prev, travelersCount, travelersCount));
  }, [travelersCount]);

  useEffect(() => {
    setPassengers((prev) => {
      if (prev.length === 0) return prev;
      const p0 = prev[0];
      if (p0.firstName && p0.passportNumber) return prev;
      const next0: BookingPassenger = {
        ...p0,
        firstName: p0.firstName || userProfile?.firstName || userProfile?.displayName?.split(' ')[0] || '',
        lastName: p0.lastName || userProfile?.lastName || userProfile?.displayName?.split(' ').slice(1).join(' ') || '',
        dob: p0.dob || userProfile?.dob || '',
        gender: p0.gender || userProfile?.gender || 'Male',
        nationality: p0.nationality || userProfile?.nationality || 'Bangladesh',
        passportNumber: p0.passportNumber || userProfile?.passportNumber || '',
        passportExpiry: p0.passportExpiry || userProfile?.passportExpiry || '',
        passportCountry: p0.passportCountry || userProfile?.passportCountry || 'Bangladesh',
      };
      return [next0, ...prev.slice(1)];
    });
    if (!customerEmail && (userProfile?.email || firebaseUser?.email)) {
      setCustomerEmail(userProfile?.email || firebaseUser?.email || '');
    }
    if (!customerPhone && userProfile?.phone) {
      setCustomerPhone(userProfile.phone);
    }
  }, [userProfile, firebaseUser, customerEmail, customerPhone]);

  const summary = useMemo(() => {
    if (!target) return null;
    if (target.type === 'flight') {
      return {
        bookingType: 'flight' as BookingType,
        title: `${target.item.airline} ${target.item.flightNumber}`,
        subtitle: `${target.item.origin} to ${target.item.destination} · ${target.item.cabinClass}`,
        origin: target.item.origin,
        destination: target.item.destination,
        unitPrice: target.item.basePrice,
        currency: target.item.currency,
        provider: target.item.provider,
        externalRef: target.item.id,
        checkOutDate: target.checkOutDate ?? '',
      };
    }
    if (target.type === 'hotel') {
      return {
        bookingType: 'hotel' as BookingType,
        title: target.item.name,
        subtitle: `${target.item.roomType} · ${target.item.nights} night(s)`,
        origin: '',
        destination: target.item.city,
        unitPrice: target.item.totalBasePrice,
        currency: target.item.currency,
        provider: target.item.provider,
        externalRef: target.item.id,
        checkOutDate: target.checkOutDate,
      };
    }
    return {
      bookingType: 'package' as BookingType,
      title: target.item.title,
      subtitle: `${target.item.code} · ${target.item.durationDays} days`,
      origin: target.item.origin ?? '',
      destination: target.item.destination,
      unitPrice: target.item.basePrice,
      currency: target.item.currency,
      provider: 'Meridian Packages',
      externalRef: target.item.id,
      checkOutDate: '',
    };
  }, [target]);

  if (!target || !summary) return null;

  const pricing = calculateBookingPricing({
    unitBasePrice: summary.unitPrice,
    bookingType: summary.bookingType,
    travelersCount,
    settings,
  });

  const handleConfirm = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!firebaseUser) {
      onRequireAuth();
      return;
    }

    try {
      await firebaseUser.reload();
      await firebaseUser.getIdToken(true);
    } catch {
      // Proceed to check emailVerified state
    }

    if (!firebaseUser.emailVerified) {
      setError('Please verify your email address before creating a confirmed booking.');
      return;
    }

    if (userProfile?.accountStatus === 'suspended') {
      setError('Your account is currently suspended. Contact operations support.');
      return;
    }

    const manifestErr = validatePassengerManifest(passengers, {
      requireDob: target.type === 'flight' || target.type === 'package',
      requirePassport: false,
      travelDate: checkInDate,
    });
    if (manifestErr) {
      setError(manifestErr);
      return;
    }
    const lead = passengers[0];
    const resolvedCustomerName = `${lead.title} ${lead.firstName} ${lead.lastName}`.trim();

    const validation = validateBookingInput({
      customerName: resolvedCustomerName,
      customerEmail,
      checkInDate,
      travelersCount,
    });
    if (!validation.valid) {
      setError(validation.errors[0]);
      return;
    }

    setSubmitting(true);
    try {
      const bookingRef = generateBookingRef();
      await createBookingDoc({
        bookingRef,
        userId: firebaseUser.uid,
        customerName: resolvedCustomerName,
        customerEmail: customerEmail.trim(),
        customerPhone: customerPhone.trim(),
        bookingType: summary.bookingType,
        title: summary.title,
        subtitle: summary.subtitle,
        origin: summary.origin,
        destination: summary.destination,
        checkInDate,
        checkOutDate: summary.checkOutDate,
        travelersCount,
        passengers,
        baseAmount: pricing.baseAmount,
        markupAmount: pricing.markupAmount,
        taxAmount: pricing.taxAmount,
        totalAmount: pricing.totalAmount,
        currency: summary.currency || settings.defaultCurrency,
        provider: summary.provider,
        externalRef: summary.externalRef,
        status: 'pending',
        paymentStatus: 'unpaid',
        notes: notes.trim(),
      });
      onSuccess(bookingRef);
    } catch (err) {
      setError(formatUserFacingError(err, 'Unable to save booking.'));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="booking-wizard-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/55 p-4 overflow-y-auto"
    >
      <div className="mti-modal-enter w-full max-w-3xl bg-white border border-slate-200 rounded-xl p-6 sm:p-8 space-y-6 my-8 max-h-[92vh] overflow-y-auto shadow-2xl">
        <div className="flex items-start justify-between gap-4">
          <div>
            <p className="text-xs font-medium text-slate-500">
              {summary.provider} · {summary.bookingType.toUpperCase()}
            </p>
            <h2 id="booking-wizard-title" className="text-xl font-bold text-slate-900 mt-1">
              {summary.title}
            </h2>
            <p className="text-sm text-slate-600 mt-0.5">{summary.subtitle}</p>
          </div>
          <button
            type="button"
            aria-label="Close booking dialog"
            onClick={onClose}
            className="p-2 text-slate-500 hover:text-slate-800 hover:bg-slate-100 rounded-lg"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {!firebaseUser && (
          <div className="p-4 rounded-lg bg-slate-100 border border-slate-200 flex items-center justify-between gap-4">
            <p className="text-xs text-slate-700">
              Sign in to submit and track this reservation in your account.
            </p>
            <button
              type="button"
              onClick={onRequireAuth}
              className="px-3 py-1.5 text-xs font-semibold text-white bg-slate-900 rounded-lg whitespace-nowrap shrink-0 cursor-pointer"
            >
              Sign In
            </button>
          </div>
        )}

        {firebaseUser && !firebaseUser.emailVerified && (
          <div className="p-4 rounded-lg bg-amber-50 border border-amber-200 space-y-2">
            <p className="text-xs text-amber-900">
              Your email address is not verified yet. Verify your inbox before submitting a reservation.
            </p>
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={async () => {
                  setError(null);
                  try {
                    await resendVerification();
                    setVerificationSent(true);
                  } catch (err) {
                    setError(formatUserFacingError(err, 'Unable to send verification email.'));
                  }
                }}
                className="text-xs font-semibold text-amber-900 underline cursor-pointer"
              >
                {verificationSent ? 'Verification Email Sent' : 'Resend Verification Email'}
              </button>
              <button
                type="button"
                onClick={() => void refreshProfile()}
                className="text-xs font-semibold text-slate-800 underline cursor-pointer"
              >
                I have verified
              </button>
            </div>
          </div>
        )}

        {error && (
          <div role="alert" className="p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-800">
            {error}
          </div>
        )}

        <form onSubmit={(e) => void handleConfirm(e)} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label htmlFor="bk-email" className="block text-xs font-bold text-slate-700 mb-1.5">
                Confirmation Email *
              </label>
              <input
                id="bk-email"
                type="email"
                required
                value={customerEmail}
                onChange={(e) => setCustomerEmail(e.target.value)}
                placeholder="traveler@company.com"
                className="mti-field-box w-full min-h-[42px] px-3 py-2 text-xs font-semibold border border-slate-200 rounded-xl bg-white"
              />
            </div>
            <div>
              <label htmlFor="bk-phone" className="block text-xs font-bold text-slate-700 mb-1.5">
                Contact Phone
              </label>
              <input
                id="bk-phone"
                type="tel"
                value={customerPhone}
                onChange={(e) => setCustomerPhone(e.target.value)}
                placeholder="+880 1700 000000"
                className="mti-field-box w-full min-h-[42px] px-3 py-2 text-xs font-semibold border border-slate-200 rounded-xl bg-white"
              />
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-[1.65fr_1fr] gap-2.5">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1.5">
                  Start Date
                </label>
                <FieldDatePicker
                  variant="travel"
                  required
                  value={checkInDate}
                  onChange={setCheckInDate}
                  ariaLabel="Start Date"
                  align="right"
                />
              </div>
              <div>
                <label htmlFor="bk-travelers" className="block text-xs font-bold text-slate-700 mb-1.5">
                  Travelers
                </label>
                <input
                  id="bk-travelers"
                  type="number"
                  min={1}
                  max={20}
                  value={travelersCount}
                  onChange={(e) => setTravelersCount(Math.max(1, Math.min(20, Number(e.target.value) || 1)))}
                  className="mti-field-box w-full min-h-[42px] px-2.5 py-2 text-xs font-extrabold border border-slate-200 rounded-xl bg-white tabular-nums"
                />
              </div>
            </div>
          </div>

          <PassengerManifestForm
            passengers={passengers}
            onChange={setPassengers}
            savedTravelers={savedTravelers}
            travelDate={checkInDate}
            requireDob={target.type === 'flight' || target.type === 'package'}
            requirePassport={false}
            showFlightPreferences={target.type === 'flight'}
            compact
          />

          <div>
            <label htmlFor="bk-notes" className="block text-xs font-medium text-slate-700 mb-1">
              Special Requests / Corporate Cost Center (optional)
            </label>
            <textarea
              id="bk-notes"
              rows={2}
              maxLength={500}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Seat preference, airport pickup, or billing department reference"
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
            />
          </div>

          <div className="border-t border-slate-200 pt-4 space-y-2 text-sm">
            <div className="flex justify-between text-slate-600">
              <span>Base Fare / Rate</span>
              <span className="font-mono tabular-nums">
                {formatCurrency(pricing.baseAmount, summary.currency)}
              </span>
            </div>
            <div className="flex justify-between text-slate-600">
              <span>Service & Agency Markup</span>
              <span className="font-mono tabular-nums">
                {formatCurrency(pricing.markupAmount, summary.currency)}
              </span>
            </div>
            <div className="flex justify-between text-slate-600">
              <span>Taxes ({settings.taxPercent}%)</span>
              <span className="font-mono tabular-nums">
                {formatCurrency(pricing.taxAmount, summary.currency)}
              </span>
            </div>
            <div className="flex justify-between pt-2 border-t border-slate-200 text-base font-bold text-slate-900">
              <span>Total Reservation Amount</span>
              <span className="font-mono tabular-nums">
                {formatCurrency(pricing.totalAmount, summary.currency)}
              </span>
            </div>
          </div>

          <div className="flex items-center justify-end gap-3 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100 rounded-lg cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="mti-cta-sheen inline-flex items-center gap-2 px-5 py-2.5 bg-blue-700 hover:bg-blue-800 text-white text-sm font-semibold rounded-lg cursor-pointer disabled:opacity-60"
            >
              {submitting && <InlineSpinner size="sm" tone="gold" />}
              <span>{submitting ? 'Confirming Reservation...' : 'Confirm Reservation'}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
