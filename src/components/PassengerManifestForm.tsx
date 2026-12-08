import React from 'react';
import { AlertTriangle, Calendar, Globe, Plane, ShieldCheck, UserCheck } from 'lucide-react';
import type { BookingPassenger, SavedTraveler, UserProfile } from '../lib/types.ts';

export function buildInitialPassengerList(params: {
  count: number;
  adults?: number;
  children?: number;
  userProfile?: UserProfile | null;
  fallbackEmailName?: string;
}): BookingPassenger[] {
  const total = Math.max(1, Math.min(20, params.count || 1));
  const adults = Math.max(1, params.adults ?? total);
  const nameParts = (params.userProfile?.displayName || params.fallbackEmailName || '').trim().split(/\s+/).filter(Boolean);
  const firstDefault = params.userProfile?.firstName || nameParts[0] || '';
  const lastDefault = params.userProfile?.lastName || nameParts.slice(1).join(' ') || '';

  return Array.from({ length: total }, (_, idx): BookingPassenger => {
    const paxType: BookingPassenger['paxType'] = idx < adults ? 'ADULT' : 'CHILD';
    const defaultTitle: BookingPassenger['title'] = paxType === 'CHILD' ? 'MSTR.' : 'MR.';
    if (idx === 0) {
      return {
        title: defaultTitle,
        paxType,
        firstName: firstDefault,
        lastName: lastDefault,
        dob: params.userProfile?.dob || '',
        gender: params.userProfile?.gender || 'Male',
        nationality: params.userProfile?.nationality || 'Bangladesh',
        passportNumber: params.userProfile?.passportNumber || '',
        passportExpiry: params.userProfile?.passportExpiry || '',
        passportCountry: params.userProfile?.passportCountry || params.userProfile?.nationality || 'Bangladesh',
        frequentFlyer: '',
        mealPreference: 'Standard',
        seatPreference: 'Any',
      };
    }
    return {
      title: defaultTitle,
      paxType,
      firstName: '',
      lastName: '',
      dob: '',
      gender: 'Male',
      nationality: params.userProfile?.nationality || 'Bangladesh',
      passportNumber: '',
      passportExpiry: '',
      passportCountry: params.userProfile?.passportCountry || 'Bangladesh',
      frequentFlyer: '',
      mealPreference: 'Standard',
      seatPreference: 'Any',
    };
  });
}

export function resizePassengerList(
  current: BookingPassenger[],
  targetCount: number,
  adultsCount?: number,
): BookingPassenger[] {
  const total = Math.max(1, Math.min(20, targetCount || 1));
  const adults = Math.max(1, adultsCount ?? total);
  if (current.length === total) return current;
  if (current.length > total) return current.slice(0, total);
  const next = current.slice();
  for (let i = current.length; i < total; i++) {
    const paxType: BookingPassenger['paxType'] = i < adults ? 'ADULT' : 'CHILD';
    next.push({
      title: paxType === 'CHILD' ? 'MSTR.' : 'MR.',
      paxType,
      firstName: '',
      lastName: '',
      dob: '',
      gender: 'Male',
      nationality: current[0]?.nationality || 'Bangladesh',
      passportNumber: '',
      passportExpiry: '',
      passportCountry: current[0]?.passportCountry || 'Bangladesh',
      frequentFlyer: '',
      mealPreference: 'Standard',
      seatPreference: 'Any',
    });
  }
  return next;
}

export function validatePassengerManifest(
  passengers: BookingPassenger[],
  options?: { requirePassport?: boolean; requireDob?: boolean; travelDate?: string },
): string | null {
  if (!passengers.length) return 'At least one passenger record is required.';
  for (let i = 0; i < passengers.length; i++) {
    const p = passengers[i];
    const label = `Traveler ${i + 1}`;
    if (!p.firstName?.trim() || p.firstName.trim().length < 2) {
      return `${label}: Please enter Given Name (as on Passport / NID).`;
    }
    if (!p.lastName?.trim() || p.lastName.trim().length < 1) {
      return `${label}: Please enter Surname / Last Name (as on Passport / NID).`;
    }
    if (options?.requireDob && !p.dob?.trim()) {
      return `${label}: Please enter Date of Birth for airline/reservation records.`;
    }
    if (options?.requirePassport && !p.passportNumber?.trim()) {
      return `${label}: Please enter Passport / Government ID number.`;
    }
    if (p.passportNumber?.trim() && options?.requirePassport && !p.passportExpiry?.trim()) {
      return `${label}: Please enter Passport Expiry Date.`;
    }
    if (p.passportExpiry?.trim()) {
      const expMs = Date.parse(p.passportExpiry);
      const refMs = options?.travelDate ? Date.parse(options.travelDate) : Date.now();
      if (!Number.isNaN(expMs) && !Number.isNaN(refMs) && expMs <= refMs) {
        return `${label}: Passport expiry date cannot be on or before the travel date.`;
      }
    }
  }
  return null;
}

function isPassportNearExpiry(expiry: string | undefined, travelDate?: string): boolean {
  if (!expiry) return false;
  const expMs = Date.parse(expiry);
  const baseMs = travelDate ? Date.parse(travelDate) : Date.now();
  if (Number.isNaN(expMs) || Number.isNaN(baseMs)) return false;
  const sixMonthsMs = 180 * 86400000;
  return expMs > baseMs && expMs - baseMs < sixMonthsMs;
}

interface PassengerManifestFormProps {
  passengers: BookingPassenger[];
  onChange: (next: BookingPassenger[]) => void;
  savedTravelers?: SavedTraveler[];
  travelDate?: string;
  requireDob?: boolean;
  requirePassport?: boolean;
  showFlightPreferences?: boolean;
  compact?: boolean;
}

const TITLES: ReadonlyArray<BookingPassenger['title']> = ['MR.', 'MS.', 'MRS.', 'MSTR.', 'MISS'];

export function PassengerManifestForm({
  passengers,
  onChange,
  savedTravelers = [],
  travelDate,
  requireDob = true,
  requirePassport = false,
  showFlightPreferences = true,
  compact = false,
}: PassengerManifestFormProps) {
  const updateAt = (index: number, patch: Partial<BookingPassenger>) => {
    const next = passengers.map((item, idx) => (idx === index ? { ...item, ...patch } : item));
    onChange(next);
  };

  return (
    <div className="space-y-4">
      {passengers.map((p, idx) => {
        const nearExpiry = isPassportNearExpiry(p.passportExpiry, travelDate);
        return (
          <div
            key={`pax_${idx}`}
            className={`rounded-xl border border-slate-200 ${compact ? 'p-3.5 bg-slate-50/70' : 'p-4 sm:p-5 bg-slate-50/50'} space-y-3.5`}
          >
            <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-slate-200/80">
              <div className="flex items-center gap-2">
                <span className="inline-flex h-6 w-6 items-center justify-center rounded-md bg-[#00026E] text-[11px] font-extrabold text-[#FCCD03]">
                  {idx + 1}
                </span>
                <div>
                  <p className="text-xs font-extrabold text-[#00026E]">
                    {idx === 0 ? 'Primary Traveler / Lead Passenger' : `Co-Traveler ${idx + 1}`}
                  </p>
                  <p className="text-[11px] text-slate-500">
                    Enter exact name and passport details matching travel ID
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <select
                  aria-label={`Passenger ${idx + 1} type`}
                  value={p.paxType}
                  onChange={(e) =>
                    updateAt(idx, { paxType: e.target.value as BookingPassenger['paxType'] })
                  }
                  className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-bold text-[#00026E]"
                >
                  <option value="ADULT">ADULT</option>
                  <option value="CHILD">CHILD</option>
                  <option value="INFANT">INFANT</option>
                </select>

                {savedTravelers.length > 0 && (
                  <select
                    aria-label={`Fill traveler ${idx + 1} from saved`}
                    defaultValue=""
                    onChange={(e) => {
                      const chosen = savedTravelers.find((t) => t.id === e.target.value);
                      if (chosen) {
                        updateAt(idx, {
                          title: chosen.title,
                          firstName: chosen.firstName,
                          lastName: chosen.lastName,
                          dob: chosen.dob || p.dob || '',
                          nationality: chosen.nationality || p.nationality || 'Bangladesh',
                          passportNumber: chosen.passportNumber || '',
                          passportExpiry: chosen.passportExpiry || '',
                          frequentFlyer: chosen.frequentFlyer || '',
                        });
                      }
                    }}
                    className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-[#00026E]"
                  >
                    <option value="">Fill from Saved Travelers</option>
                    {savedTravelers.map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.title} {t.firstName} {t.lastName}
                      </option>
                    ))}
                  </select>
                )}
              </div>
            </div>

            {/* Title selector */}
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500 mr-1">Title:</span>
              {TITLES.map((t) => (
                <button
                  key={t}
                  type="button"
                  onClick={() => updateAt(idx, { title: t })}
                  className={`px-2.5 py-1 rounded-md text-xs font-bold border cursor-pointer transition-colors ${
                    p.title === t
                      ? 'bg-[#00026E] text-white border-[#00026E]'
                      : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-100'
                  }`}
                >
                  {t}
                </button>
              ))}
            </div>

            {/* Name + DOB + Gender */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              <div>
                <label className="block text-[11px] font-bold text-slate-700 mb-1">
                  Given Name (First) <span className="text-rose-600">*</span>
                </label>
                <input
                  type="text"
                  required
                  value={p.firstName}
                  onChange={(e) => updateAt(idx, { firstName: e.target.value })}
                  placeholder="As on Passport / NID"
                  className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-900 focus:border-[#00026E]"
                />
              </div>

              <div>
                <label className="block text-[11px] font-bold text-slate-700 mb-1">
                  Last Name (Surname) <span className="text-rose-600">*</span>
                </label>
                <input
                  type="text"
                  required
                  value={p.lastName}
                  onChange={(e) => updateAt(idx, { lastName: e.target.value })}
                  placeholder="As on Passport / NID"
                  className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-900 focus:border-[#00026E]"
                />
              </div>

              <div>
                <label className="block text-[11px] font-bold text-slate-700 mb-1 flex items-center gap-1">
                  <Calendar className="h-3 w-3 text-[#00026E]" />
                  <span>Date of Birth {requireDob && <span className="text-rose-600">*</span>}</span>
                </label>
                <input
                  type="date"
                  required={requireDob}
                  max={new Date().toISOString().slice(0, 10)}
                  value={p.dob || ''}
                  onChange={(e) => updateAt(idx, { dob: e.target.value })}
                  className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium tabular-nums text-slate-900 focus:border-[#00026E]"
                />
              </div>

              <div>
                <label className="block text-[11px] font-bold text-slate-700 mb-1 flex items-center gap-1">
                  <UserCheck className="h-3 w-3 text-[#00026E]" />
                  <span>Gender</span>
                </label>
                <select
                  value={p.gender || 'Male'}
                  onChange={(e) => updateAt(idx, { gender: e.target.value })}
                  className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-900 focus:border-[#00026E]"
                >
                  <option value="Male">Male</option>
                  <option value="Female">Female</option>
                  <option value="Other">Other</option>
                </select>
              </div>
            </div>

            {/* Passport & Nationality details */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              <div>
                <label className="block text-[11px] font-bold text-slate-700 mb-1 flex items-center gap-1">
                  <Globe className="h-3 w-3 text-[#00026E]" />
                  <span>Nationality</span>
                </label>
                <input
                  type="text"
                  value={p.nationality || ''}
                  onChange={(e) => updateAt(idx, { nationality: e.target.value })}
                  placeholder="Bangladesh"
                  className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-900 focus:border-[#00026E]"
                />
              </div>

              <div>
                <label className="block text-[11px] font-bold text-slate-700 mb-1 flex items-center gap-1">
                  <ShieldCheck className="h-3 w-3 text-[#00026E]" />
                  <span>Passport / NID No {requirePassport && <span className="text-rose-600">*</span>}</span>
                </label>
                <input
                  type="text"
                  required={requirePassport}
                  value={p.passportNumber || ''}
                  onChange={(e) => updateAt(idx, { passportNumber: e.target.value.toUpperCase() })}
                  placeholder="e.g. A09283741"
                  className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-mono uppercase text-slate-900 focus:border-[#00026E]"
                />
              </div>

              <div>
                <label className="block text-[11px] font-bold text-slate-700 mb-1">
                  Passport Expiry {requirePassport && <span className="text-rose-600">*</span>}
                </label>
                <input
                  type="date"
                  required={requirePassport}
                  value={p.passportExpiry || ''}
                  onChange={(e) => updateAt(idx, { passportExpiry: e.target.value })}
                  className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium tabular-nums text-slate-900 focus:border-[#00026E]"
                />
              </div>

              <div>
                <label className="block text-[11px] font-bold text-slate-700 mb-1">Issuing Country</label>
                <input
                  type="text"
                  value={p.passportCountry || ''}
                  onChange={(e) => updateAt(idx, { passportCountry: e.target.value })}
                  placeholder="Bangladesh"
                  className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-900 focus:border-[#00026E]"
                />
              </div>
            </div>

            {nearExpiry && (
              <div className="flex items-center gap-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-1.5 text-[11px] font-semibold text-amber-800">
                <AlertTriangle className="h-3.5 w-3.5 shrink-0 text-amber-600" />
                <span>
                  Heads up: Passport expires within 6 months of departure. Most international destinations require 6+ months passport validity.
                </span>
              </div>
            )}

            {showFlightPreferences && (
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-1">
                <div>
                  <label className="block text-[11px] font-bold text-slate-700 mb-1 flex items-center gap-1">
                    <Plane className="h-3 w-3 text-[#00026E]" />
                    <span>Frequent Flyer No (Optional)</span>
                  </label>
                  <input
                    type="text"
                    value={p.frequentFlyer || ''}
                    onChange={(e) => updateAt(idx, { frequentFlyer: e.target.value.toUpperCase() })}
                    placeholder="Airline loyalty member ID"
                    className="w-full rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-mono text-slate-900"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-slate-700 mb-1">Meal Preference</label>
                  <select
                    value={p.mealPreference || 'Standard'}
                    onChange={(e) => updateAt(idx, { mealPreference: e.target.value })}
                    className="w-full rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs text-slate-900"
                  >
                    <option value="Standard">Standard Meal</option>
                    <option value="Halal">Muslim / Halal (MOML)</option>
                    <option value="Vegetarian">Asian Vegetarian (AVML)</option>
                    <option value="Vegan">Vegan (VGML)</option>
                    <option value="Child Meal">Child Meal (CHML)</option>
                    <option value="Diabetic">Diabetic (DBML)</option>
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-slate-700 mb-1">Seat Preference</label>
                  <select
                    value={p.seatPreference || 'Any'}
                    onChange={(e) => updateAt(idx, { seatPreference: e.target.value })}
                    className="w-full rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs text-slate-900"
                  >
                    <option value="Any">No Preference</option>
                    <option value="Window">Window Seat</option>
                    <option value="Aisle">Aisle Seat</option>
                    <option value="Forward Cabin">Forward Cabin</option>
                  </select>
                </div>
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}
