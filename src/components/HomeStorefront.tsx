import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeftRight,
  ArrowRight,
  Award,
  BedDouble,
  Calendar,
  CheckCircle2,
  ChevronRight,
  Copy,
  CreditCard,
  FileCheck2,
  Gift,
  Luggage,
  Map as MapIcon,
  MapPin,
  Plane,
  PlayCircle,
  Plus,
  Receipt,
  Search,
  ShieldCheck,
  Sparkles,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext.tsx';
import { computePaymentLedgerSummary, formatUserFacingError } from '../lib/businessLogic.ts';
import { createInquiryDoc, fetchUserBookings } from '../lib/firestoreService.ts';
import type { Promotion, TravelPackage } from '../lib/types.ts';
import {
  FlightLocationCombobox,
  HotelDestinationCombobox,
  TourCategoryCombobox,
  TourDestinationCombobox,
  TravelDatePicker,
  VisaCountryCombobox,
  VisaTypeCombobox,
} from './SearchControls.tsx';
import type { AppRoute } from './TopNav.tsx';
import { CountryFlag } from './AirlineLogo.tsx';
import { ServiceEmblem, type ServiceEmblemId } from './BrandEmblems.tsx';
import { PaymentLogo } from './PaymentLogos.tsx';

function getPromoFallbackImage(promo: Promotion): string {
  if (promo.imageUrl) return promo.imageUrl;
  if (promo.category === 'hotel') return '/src/assets/images/promo_hotel_resort_deal_1796684998662.jpg';
  if (promo.category === 'tour') return '/src/assets/images/hero_gozayaan_ocean_1796659113329.jpg';
  if (promo.section === 'special_offer') return '/src/assets/images/promo_europe_airline_offer_1796684998588.jpg';
  return '/src/assets/images/promo_flight_mobile_deal_1796684997999.jpg';
}

export interface FlightSearchParams {
  tripType: 'oneway' | 'roundway' | 'multicity';
  origin: string;
  destination: string;
  departureDate: string;
  returnDate: string;
  adults: number;
  children: number;
  infants: number;
  cabinClass: 'ECO' | 'PEC' | 'BUS' | 'FST';
  extraLegs?: { origin: string; destination: string; departureDate: string }[];
}

export interface HotelSearchParams {
  city: string;
  checkInDate: string;
  checkOutDate: string;
  rooms: number;
  adults: number;
  children: number;
  travelerPurpose: string[];
}

interface HomeStorefrontProps {
  activeTab: 'flight' | 'hotel' | 'tour';
  onTabChange: (tab: 'flight' | 'hotel' | 'tour') => void;
  onSearchFlights: (params: FlightSearchParams) => void;
  onSearchHotels: (params: HotelSearchParams) => void;
  onSearchTours: (destination: string, category?: string) => void;
  onSelectTour: (pkg: TravelPackage) => void;
  onSelectVisaCountry: (countryCode: string, visaType: string) => void;
  onNavigate: (route: AppRoute) => void;
  onOpenAuth: (mode?: 'signin' | 'signup') => void;
}

function defaultFutureDate(daysAhead: number): string {
  const d = new Date(Date.now() + daysAhead * 86400000);
  return d.toISOString().slice(0, 10);
}

function addDaysToIso(iso: string, days: number): string {
  const ms = Date.parse(iso);
  const base = Number.isNaN(ms) ? Date.now() : ms;
  return new Date(base + days * 86400000).toISOString().slice(0, 10);
}

export function HomeStorefront({
  activeTab,
  onTabChange,
  onSearchFlights,
  onSearchHotels,
  onSearchTours,
  onSelectTour,
  onSelectVisaCountry,
  onNavigate,
  onOpenAuth,
}: HomeStorefrontProps) {
  const { firebaseUser, userProfile, packages, promotions, visaCountries, formatPrice, settings } = useAuth();

  // Flight Search Form State
  const [tripType, setTripType] = useState<'oneway' | 'roundway' | 'multicity'>('oneway');
  const [origin, setOrigin] = useState('DAC');
  const [destination, setDestination] = useState('CXB');
  const [departureDate, setDepartureDate] = useState(defaultFutureDate(7));
  const [returnDate, setReturnDate] = useState(defaultFutureDate(11));
  const [adults, setAdults] = useState(1);
  const [children, setChildren] = useState(0);
  const [infants, setInfants] = useState(0);
  const [cabinClass, setCabinClass] = useState<'ECO' | 'PEC' | 'BUS' | 'FST'>('ECO');
  const [travelerPopover, setTravelerPopover] = useState(false);
  const [extraLegs, setExtraLegs] = useState<{ origin: string; destination: string; departureDate: string }[]>([
    { origin: 'CXB', destination: 'DAC', departureDate: defaultFutureDate(12) },
  ]);
  const [flightFormError, setFlightFormError] = useState('');

  // Hotel Search Form State
  const [hotelCity, setHotelCity] = useState("Cox's Bazar");
  const [checkInDate, setCheckInDate] = useState(defaultFutureDate(7));
  const [checkOutDate, setCheckOutDate] = useState(defaultFutureDate(10));
  const [hotelRooms, setHotelRooms] = useState(1);
  const [hotelAdults, setHotelAdults] = useState(2);
  const [hotelChildren, setHotelChildren] = useState(0);
  const [hotelGuestsPopover, setHotelGuestsPopover] = useState(false);
  const [hotelPurpose, setHotelPurpose] = useState<string[]>(['Families']);
  const [recentHotelSearches, setRecentHotelSearches] = useState<string[]>([
    "Cox's Bazar",
    'Dubai',
    'Dhaka',
  ]);

  // Tour Search Form State
  const [tourQuery, setTourQuery] = useState("Cox's Bazar");
  const [tourCategory, setTourCategory] = useState<string>('all');
  const [customTourOpen, setCustomTourOpen] = useState(false);
  const [customName, setCustomName] = useState(userProfile?.displayName || '');
  const [customEmail, setCustomEmail] = useState(userProfile?.email || '');
  const [customPhone, setCustomPhone] = useState(userProfile?.phone || '');
  const [customDest, setCustomDest] = useState("Cox's Bazar / Sajek");
  const [customMsg, setCustomMsg] = useState('');
  const [customSent, setCustomSent] = useState(false);
  const [customError, setCustomError] = useState('');

  useEffect(() => {
    if (!customName && (userProfile?.displayName || firebaseUser?.displayName)) {
      setCustomName(userProfile?.displayName || firebaseUser?.displayName || '');
    }
    if (!customEmail && (userProfile?.email || firebaseUser?.email)) {
      setCustomEmail(userProfile?.email || firebaseUser?.email || '');
    }
    if (!customPhone && userProfile?.phone) setCustomPhone(userProfile.phone);
  }, [userProfile, firebaseUser, customName, customEmail, customPhone]);

  const [tripAccountSummary, setTripAccountSummary] = useState<{
    totalTrips: number;
    confirmedTrips: number;
    paidCount: number;
    paidTotalUsd: number;
  } | null>(null);

  useEffect(() => {
    let active = true;
    if (!firebaseUser?.uid) {
      setTripAccountSummary(null);
      return;
    }
    fetchUserBookings(firebaseUser.uid)
      .then((rows) => {
        if (!active) return;
        const ledger = computePaymentLedgerSummary(rows);
        const confirmedTrips = rows.filter(
          (b) => b.status === 'confirmed' || b.status === 'checked_in' || b.status === 'completed',
        ).length;
        setTripAccountSummary({
          totalTrips: rows.length,
          confirmedTrips,
          paidCount: ledger.paidCount,
          paidTotalUsd: ledger.paidRevenue,
        });
      })
      .catch(() => {
        if (active) setTripAccountSummary(null);
      });
    return () => {
      active = false;
    };
  }, [firebaseUser?.uid]);

  // Visa Tab State
  const [visaCountryCode, setVisaCountryCode] = useState('MY');
  const [visaTypeChoice, setVisaTypeChoice] = useState('Tourist Visa');

  const tourMatchSummary = useMemo(() => {
    const q = tourQuery.trim().toLowerCase();
    const matches = packages.filter((p) => {
      if (tourCategory !== 'all' && p.category !== tourCategory) return false;
      if (q && !`${p.title} ${p.destination} ${p.description ?? ''}`.toLowerCase().includes(q)) return false;
      return true;
    });
    const minFare = matches.length > 0 ? Math.min(...matches.map((m) => m.basePrice)) : null;
    const minDays = matches.length > 0 ? Math.min(...matches.map((m) => m.durationDays)) : null;
    return { count: matches.length, minFare, minDays };
  }, [packages, tourQuery, tourCategory]);

  const activeVisaCountry = useMemo(
    () =>
      visaCountries.find((v) => v.countryCode.toUpperCase() === visaCountryCode.toUpperCase()) ??
      visaCountries[0],
    [visaCountries, visaCountryCode],
  );

  // Deals & Offers Tabs + Modals
  const [hotDealTab, setHotDealTab] = useState<'all' | 'flight' | 'hotel' | 'tour' | 'other'>('all');
  const [offerTab, setOfferTab] = useState<'all' | 'flight' | 'hotel' | 'other'>('all');
  const [selectedPromo, setSelectedPromo] = useState<Promotion | null>(null);
  const [copiedCode, setCopiedCode] = useState('');
  const [guideModal, setGuideModal] = useState<{ title: string; steps: string[] } | null>(null);
  const [filmModalOpen, setFilmModalOpen] = useState(false);

  const hotDeals = useMemo(
    () =>
      promotions
        .filter((p) => p.section === 'hot_deal' && p.active && !p.secret)
        .filter((p) => hotDealTab === 'all' || p.category === hotDealTab),
    [promotions, hotDealTab],
  );

  const specialOffers = useMemo(
    () =>
      promotions
        .filter((p) => p.section === 'special_offer' && p.active && !p.secret)
        .filter((p) => offerTab === 'all' || p.category === offerTab),
    [promotions, offerTab],
  );

  const handleCopyCode = (code: string) => {
    void navigator.clipboard?.writeText(code);
    setCopiedCode(code);
    setTimeout(() => setCopiedCode(''), 2000);
  };

  const handleHotelSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = hotelCity.trim() || "Cox's Bazar";
    const safeCheckOut = !checkOutDate || checkOutDate <= checkInDate
      ? addDaysToIso(checkInDate, 1)
      : checkOutDate;
    setRecentHotelSearches((prev) => [trimmed, ...prev.filter((c) => c !== trimmed)].slice(0, 4));
    onSearchHotels({
      city: trimmed,
      checkInDate,
      checkOutDate: safeCheckOut,
      rooms: hotelRooms,
      adults: hotelAdults,
      children: hotelChildren,
      travelerPurpose: hotelPurpose,
    });
  };

  const handleCustomTourSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setCustomError('');
    if (!firebaseUser) {
      setCustomTourOpen(false);
      onOpenAuth('signin');
      return;
    }
    if (!firebaseUser.emailVerified) {
      setCustomError('Please verify your email address in your Profile before sending a custom tour request.');
      return;
    }
    try {
      await createInquiryDoc({
        userId: firebaseUser.uid,
        inquiryType: 'custom_tour',
        name: customName.trim() || userProfile?.displayName || 'Traveler',
        email: customEmail.trim() || firebaseUser.email || 'traveler@malihatravels.com',
        phone: customPhone.trim(),
        countryOrDestination: customDest.trim(),
        message: customMsg.trim() || 'Requesting customized tour quotation.',
      });
      setCustomSent(true);
    } catch (err) {
      setCustomError(formatUserFacingError(err, 'Unable to send custom tour request.'));
    }
  };

  const totalFlightTravelers = adults + children + infants;
  const cabinName =
    cabinClass === 'BUS'
      ? 'Business'
      : cabinClass === 'FST'
        ? 'First Class'
        : cabinClass === 'PEC'
          ? 'Premium Economy'
          : 'Economy';

  const serviceTabs = useMemo(
    () =>
      [
        { id: 'flight' as const, label: 'Flight', enabled: settings.enableFlights !== false },
        { id: 'hotel' as const, label: 'Hotel', enabled: settings.enableHotels !== false },
        { id: 'tour' as const, label: 'Tour', enabled: settings.enableTours !== false },
        { id: 'visa' as const, label: 'Visa', enabled: settings.enableVisa !== false },
        { id: 'giftcard' as const, label: 'Gift Card', enabled: settings.enableGiftCards !== false },
      ].filter((t) => t.enabled),
    [settings.enableFlights, settings.enableHotels, settings.enableTours, settings.enableVisa, settings.enableGiftCards],
  );

  const [homeWidgetTab, setHomeWidgetTab] = useState<'flight' | 'hotel' | 'tour' | 'visa'>(activeTab);

  // Sync prop changes when top nav is clicked or active tab is toggled off
  React.useEffect(() => {
    setHomeWidgetTab(activeTab);
  }, [activeTab]);

  React.useEffect(() => {
    const widgetTabs = serviceTabs.filter((t): t is { id: 'flight' | 'hotel' | 'tour' | 'visa'; label: string; enabled: boolean } => t.id !== 'giftcard');
    if (widgetTabs.length > 0 && !widgetTabs.some((t) => t.id === homeWidgetTab)) {
      setHomeWidgetTab(widgetTabs[0].id);
    }
  }, [serviceTabs, homeWidgetTab]);

  return (
    <div id="top" className="bg-[#F5F7FA] min-h-screen">
      {/* HERO + SEARCH CARD */}
      <section className="relative pb-12">
        <div className="relative h-[340px] sm:h-[390px] w-full overflow-hidden">
          <img
            src="/src/assets/images/hero_gozayaan_ocean_1796659113329.jpg"
            alt="Maliha Travels International coastal panorama"
            className="h-full w-full object-cover object-center"
            referrerPolicy="no-referrer"
          />
          <div className="absolute inset-0 bg-gradient-to-b from-[#00026E]/35 via-[#00026E]/15 to-[#F5F7FA]" />
          <div className="absolute inset-x-0 top-8 sm:top-12 max-w-[1280px] mx-auto px-4 sm:px-6 text-white">
            <h1 className="text-2xl sm:text-4xl font-extrabold tracking-tight drop-shadow-sm">
              {settings.heroHeadline || 'Find Flights, Hotels, Tours & Visa Worldwide'}
            </h1>
            <p className="text-sm sm:text-base text-white/95 font-medium mt-1 drop-shadow-xs max-w-2xl">
              {settings.heroSubtitle || 'Live global airfare, verified hotel inventory, curated holiday packages, and end-to-end visa assistance with Maliha Travels International.'}
            </p>
          </div>
        </div>

        {/* Floating Search Card */}
        <div className="max-w-[1140px] mx-auto px-4 sm:px-6 -mt-44 sm:-mt-48 relative z-20">
          <div className="rounded-2xl bg-white shadow-[0_14px_40px_rgba(0,2,110,0.12)] border border-slate-200/80">
            {/* Inner Service Tabs */}
            <div className="flex flex-wrap items-center justify-center sm:justify-start gap-2 sm:gap-5 px-4 sm:px-8 border-b border-slate-200">
              {serviceTabs.map((t) => {
                const active = homeWidgetTab === t.id;
                return (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => {
                      if (t.id === 'giftcard') {
                        onNavigate('giftcard');
                        return;
                      }
                      setHomeWidgetTab(t.id);
                      if (t.id !== 'visa') onTabChange(t.id);
                    }}
                    className={`group flex items-center gap-2.5 py-3.5 px-2 sm:px-3 text-sm font-bold border-b-2 whitespace-nowrap shrink-0 transition-all cursor-pointer ${
                      active
                        ? 'border-[#00026E] text-[#00026E]'
                        : 'border-transparent text-slate-500 hover:text-[#00026E]'
                    }`}
                  >
                    <ServiceEmblem id={t.id as ServiceEmblemId} active={active} size="md" />
                    <span>{t.label}</span>
                  </button>
                );
              })}
            </div>

            <div className="p-5 sm:p-7">
              {/* FLIGHT TAB */}
              {homeWidgetTab === 'flight' && (
                <form
                  key="flight"
                  onSubmit={(e) => {
                    e.preventDefault();
                    setFlightFormError('');
                    const o1 = origin.trim().toUpperCase();
                    const d1 = destination.trim().toUpperCase();
                    if (!o1 || !d1 || o1 === d1) {
                      setFlightFormError('Origin and destination airports cannot be the same.');
                      return;
                    }
                    if (tripType === 'multicity') {
                      for (let i = 0; i < extraLegs.length; i++) {
                        const lo = extraLegs[i].origin.trim().toUpperCase();
                        const ld = extraLegs[i].destination.trim().toUpperCase();
                        if (!lo || !ld || lo === ld) {
                          setFlightFormError(`Leg ${i + 2} origin and destination airports cannot be the same.`);
                          return;
                        }
                      }
                    }
                    const depMs = Date.parse(departureDate) || Date.now();
                    const safeReturn =
                      tripType === 'roundway'
                        ? !returnDate || Date.parse(returnDate) <= depMs
                          ? new Date(depMs + 4 * 86400000).toISOString().slice(0, 10)
                          : returnDate
                        : '';
                    onSearchFlights({
                      tripType,
                      origin: o1,
                      destination: d1,
                      departureDate,
                      returnDate: safeReturn,
                      adults,
                      children,
                      infants,
                      cabinClass,
                      extraLegs: tripType === 'multicity' ? extraLegs : undefined,
                    });
                  }}
                  className="mti-panel-enter space-y-4"
                >
                  <div className="flex flex-wrap items-center justify-between gap-3 text-xs sm:text-sm font-semibold text-[#00026E]">
                    <div className="flex flex-wrap items-center gap-5">
                      {(['oneway', 'roundway', ...(settings.enableMultiCityFlights !== false ? (['multicity'] as const) : [])] as const).map((mode) => (
                        <label key={mode} className="inline-flex items-center gap-2 cursor-pointer">
                          <input
                            type="radio"
                            name="tripType"
                            checked={tripType === mode}
                            onChange={() => {
                              setFlightFormError('');
                              setTripType(mode);
                              if (mode === 'roundway') {
                                const depMs = Date.parse(departureDate) || Date.now();
                                if (!returnDate || Date.parse(returnDate) <= depMs) {
                                  setReturnDate(new Date(depMs + 4 * 86400000).toISOString().slice(0, 10));
                                }
                              }
                              if (mode === 'multicity') {
                                const maxExtra = Math.max(1, Math.min(3, (settings.multiCityMaxLegs ?? 4) - 1));
                                setExtraLegs((prev) => {
                                  const base =
                                    prev.length > 0
                                      ? prev.slice(0, maxExtra)
                                      : [{ origin: destination, destination: origin === 'DXB' ? 'LHR' : 'DXB', departureDate: addDaysToIso(departureDate, 3) }];
                                  let prevDate = departureDate;
                                  return base.map((l, i) => {
                                    const nextOrigin = i === 0 && l.origin === l.destination ? destination : l.origin;
                                    const nextDest =
                                      l.destination === nextOrigin
                                        ? nextOrigin === 'DXB'
                                          ? 'LHR'
                                          : 'DXB'
                                        : l.destination;
                                    const safeDate = l.departureDate < prevDate ? addDaysToIso(prevDate, 3) : l.departureDate;
                                    prevDate = safeDate;
                                    return { origin: nextOrigin, destination: nextDest, departureDate: safeDate };
                                  });
                                });
                              }
                            }}
                            className="accent-[#00026E] h-4 w-4"
                          />
                          <span>
                            {mode === 'oneway' ? 'One Way' : mode === 'roundway' ? 'Round Way' : 'Multi City'}
                          </span>
                        </label>
                      ))}
                    </div>
                    {tripType === 'multicity' && settings.enableMultiCityFlights !== false && (
                      <span className="text-[11px] font-bold text-slate-500">
                        {1 + Math.min(extraLegs.length, Math.max(1, Math.min(3, (settings.multiCityMaxLegs ?? 4) - 1)))} Flight Legs · Max {Math.max(2, Math.min(4, settings.multiCityMaxLegs ?? 4))} legs
                      </span>
                    )}
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-12 gap-3 items-stretch">
                    {/* Origin + Swap + Destination */}
                    <div className="md:col-span-5 grid grid-cols-1 sm:grid-cols-2 gap-3 relative">
                      <FlightLocationCombobox
                        value={origin}
                        onChange={(code) => {
                          setFlightFormError('');
                          setOrigin(code);
                        }}
                        label={tripType === 'multicity' ? 'Leg 1 From' : 'From (Airport / Airline)'}
                        placeholder="City, airport code, country or airline..."
                        excludeCode={destination}
                        variant="hero"
                      />

                      <button
                        type="button"
                        onClick={() => {
                          const tmp = origin;
                          setOrigin(destination);
                          setDestination(tmp);
                        }}
                        className="mti-swap-btn hidden sm:flex absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 h-8 w-8 rounded-full bg-white border border-slate-200 shadow-sm items-center justify-center text-[#00026E] hover:bg-[#FCCD03] hover:border-[#FCCD03] z-10 cursor-pointer"
                        aria-label="Swap origin and destination"
                      >
                        <ArrowLeftRight className="h-3.5 w-3.5" />
                      </button>

                      <FlightLocationCombobox
                        value={destination}
                        onChange={(code) => {
                          setFlightFormError('');
                          setDestination(code);
                        }}
                        label={tripType === 'multicity' ? 'Leg 1 To' : 'To (Airport / Airline)'}
                        placeholder="Destination city, country or airline..."
                        excludeCode={origin}
                        variant="hero"
                      />
                    </div>

                    {/* Dates (Upgraded Custom Calendar Picker) */}
                    <div className="md:col-span-4">
                      {tripType === 'roundway' ? (
                        <TravelDatePicker
                          mode="range"
                          startDate={departureDate}
                          endDate={returnDate}
                          onChangeRange={(s, e) => {
                            setDepartureDate(s);
                            setReturnDate(e);
                          }}
                          startLabel="Departure"
                          endLabel="Return"
                          variant="hero"
                        />
                      ) : (
                        <TravelDatePicker
                          mode="single"
                          startDate={departureDate}
                          onChangeSingle={(d) => {
                            setDepartureDate(d);
                            if (tripType === 'multicity') {
                              setExtraLegs((prev) => {
                                let prevDate = d;
                                return prev.map((leg) => {
                                  const nextDate = leg.departureDate < prevDate ? addDaysToIso(prevDate, 3) : leg.departureDate;
                                  prevDate = nextDate;
                                  return { ...leg, departureDate: nextDate };
                                });
                              });
                            }
                          }}
                          startLabel={tripType === 'multicity' ? 'Leg 1 Date' : 'Departure Date'}
                          variant="hero"
                        />
                      )}
                    </div>

                    {/* Traveler & Class Popover */}
                    <div className="md:col-span-3 relative">
                      <button
                        type="button"
                        onClick={() => setTravelerPopover((v) => !v)}
                        className="mti-search-box w-full h-full min-h-[76px] text-left rounded-xl border border-slate-200 bg-white px-4 py-3 cursor-pointer"
                      >
                        <span className="block text-[10px] font-bold uppercase tracking-wider text-slate-400">
                          Traveler &amp; Cabin Class
                        </span>
                        <span className="block font-extrabold text-[#00026E] text-sm mt-1 tabular-nums">
                          {adults} Adult · {children} Child · {infants} Infant
                        </span>
                        <span className="block text-xs font-semibold text-slate-600 mt-0.5">
                          {totalFlightTravelers} Traveler{totalFlightTravelers > 1 ? 's' : ''} · {cabinName}
                        </span>
                      </button>

                      {travelerPopover && (
                        <div className="mti-dropdown-enter absolute right-0 top-full mt-2 w-80 sm:w-[360px] rounded-2xl bg-white border border-slate-200 shadow-2xl p-5 z-40 space-y-4">
                          <div className="flex items-center justify-between border-b border-slate-100 pb-2.5">
                            <span className="text-xs font-extrabold uppercase tracking-wider text-[#00026E]">
                              Select Travelers &amp; Class
                            </span>
                            <span className="text-xs font-bold text-[#00026E] bg-[#FCCD03]/40 px-2 py-0.5 rounded-md tabular-nums">
                              {totalFlightTravelers} Total
                            </span>
                          </div>
                          <div className="flex items-center justify-between gap-3">
                            <div>
                              <p className="text-sm font-extrabold text-[#00026E]">Adults</p>
                              <p className="text-xs text-slate-500">12+ years</p>
                            </div>
                            <div className="flex items-center gap-2.5">
                              <button type="button" onClick={() => setAdults(Math.max(1, adults - 1))} className="h-8 w-8 rounded-lg border border-slate-200 hover:border-[#00026E] font-extrabold text-sm cursor-pointer">-</button>
                              <span className="w-7 text-center text-sm font-extrabold text-[#00026E] tabular-nums">{adults}</span>
                              <button type="button" onClick={() => setAdults(Math.min(9, adults + 1))} className="h-8 w-8 rounded-lg border border-slate-200 hover:border-[#00026E] font-extrabold text-sm cursor-pointer">+</button>
                            </div>
                          </div>
                          <div className="flex items-center justify-between gap-3">
                            <div>
                              <p className="text-sm font-extrabold text-[#00026E]">Children</p>
                              <p className="text-xs text-slate-500">2 - 11 years</p>
                            </div>
                            <div className="flex items-center gap-2.5">
                              <button type="button" onClick={() => setChildren(Math.max(0, children - 1))} className="h-8 w-8 rounded-lg border border-slate-200 hover:border-[#00026E] font-extrabold text-sm cursor-pointer">-</button>
                              <span className="w-7 text-center text-sm font-extrabold text-[#00026E] tabular-nums">{children}</span>
                              <button type="button" onClick={() => setChildren(Math.min(6, children + 1))} className="h-8 w-8 rounded-lg border border-slate-200 hover:border-[#00026E] font-extrabold text-sm cursor-pointer">+</button>
                            </div>
                          </div>
                          <div className="flex items-center justify-between gap-3">
                            <div>
                              <p className="text-sm font-extrabold text-[#00026E]">Infants</p>
                              <p className="text-xs text-slate-500">Under 2 years</p>
                            </div>
                            <div className="flex items-center gap-2.5">
                              <button type="button" onClick={() => setInfants(Math.max(0, infants - 1))} className="h-8 w-8 rounded-lg border border-slate-200 hover:border-[#00026E] font-extrabold text-sm cursor-pointer">-</button>
                              <span className="w-7 text-center text-sm font-extrabold text-[#00026E] tabular-nums">{infants}</span>
                              <button type="button" onClick={() => setInfants(Math.min(4, infants + 1))} className="h-8 w-8 rounded-lg border border-slate-200 hover:border-[#00026E] font-extrabold text-sm cursor-pointer">+</button>
                            </div>
                          </div>
                          <div className="pt-3 border-t border-slate-100">
                            <p className="text-xs font-extrabold text-slate-600 mb-2">Cabin Class</p>
                            <div className="grid grid-cols-2 gap-2">
                              {(
                                [
                                  ['ECO', 'Economy'],
                                  ['PEC', 'Premium Eco'],
                                  ['BUS', 'Business'],
                                  ['FST', 'First Class'],
                                ] as const
                              ).map(([code, label]) => (
                                <button
                                  key={code}
                                  type="button"
                                  onClick={() => setCabinClass(code)}
                                  className={`py-2 px-2.5 rounded-xl text-xs font-bold border cursor-pointer transition-colors ${
                                    cabinClass === code
                                      ? 'bg-[#00026E] text-white border-[#00026E]'
                                      : 'bg-slate-50 text-slate-700 border-slate-200 hover:border-[#00026E]/40'
                                  }`}
                                >
                                  {label}
                                </button>
                              ))}
                            </div>
                          </div>
                          <button
                            type="button"
                            onClick={() => setTravelerPopover(false)}
                            className="mti-cta-sheen w-full rounded-xl bg-[#FCCD03] hover:bg-[#eab308] py-2.5 text-xs font-extrabold text-[#00026E] cursor-pointer"
                          >
                            Apply Selection
                          </button>
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Multi City Rows */}
                  {tripType === 'multicity' && (
                    <div className="space-y-2.5 pt-2 border-t border-dashed border-slate-200">
                      {extraLegs.map((leg, idx) => {
                        const prevLegDate = idx === 0 ? departureDate : extraLegs[idx - 1].departureDate;
                        return (
                        <div key={idx} className="grid grid-cols-1 md:grid-cols-12 gap-3 items-center">
                          <div className="md:col-span-5 grid grid-cols-1 sm:grid-cols-2 gap-3 relative">
                            <FlightLocationCombobox
                              value={leg.origin}
                              onChange={(code) => {
                                setFlightFormError('');
                                const next = [...extraLegs];
                                next[idx] = { ...leg, origin: code };
                                setExtraLegs(next);
                              }}
                              label={`Leg ${idx + 2} From`}
                              excludeCode={leg.destination}
                              variant="compact"
                            />
                            <button
                              type="button"
                              onClick={() => {
                                setFlightFormError('');
                                const next = [...extraLegs];
                                next[idx] = { ...leg, origin: leg.destination, destination: leg.origin };
                                setExtraLegs(next);
                              }}
                              className="mti-swap-btn hidden sm:flex absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 h-7 w-7 rounded-full bg-white border border-slate-200 shadow-sm items-center justify-center text-[#00026E] hover:bg-[#FCCD03] hover:border-[#FCCD03] z-10 cursor-pointer"
                              aria-label={`Swap Leg ${idx + 2} airports`}
                            >
                              <ArrowLeftRight className="h-3 w-3" />
                            </button>
                            <FlightLocationCombobox
                              value={leg.destination}
                              onChange={(code) => {
                                setFlightFormError('');
                                const next = [...extraLegs];
                                next[idx] = { ...leg, destination: code };
                                setExtraLegs(next);
                              }}
                              label={`Leg ${idx + 2} To`}
                              excludeCode={leg.origin}
                              variant="compact"
                            />
                          </div>
                          <div className="md:col-span-4">
                            <TravelDatePicker
                              mode="single"
                              startDate={leg.departureDate}
                              minDate={prevLegDate}
                              onChangeSingle={(d) => {
                                const next = [...extraLegs];
                                next[idx] = { ...leg, departureDate: d };
                                let rolling = d;
                                for (let j = idx + 1; j < next.length; j++) {
                                  if (next[j].departureDate < rolling) {
                                    rolling = addDaysToIso(rolling, 3);
                                    next[j] = { ...next[j], departureDate: rolling };
                                  } else {
                                    rolling = next[j].departureDate;
                                  }
                                }
                                setExtraLegs(next);
                              }}
                              startLabel={`Leg ${idx + 2} Date`}
                              variant="hero"
                            />
                          </div>
                          <div className="md:col-span-3 flex items-center justify-between md:justify-end gap-2">
                            <span className="text-[11px] font-mono font-bold text-slate-500">
                              {leg.origin} → {leg.destination}
                            </span>
                            {extraLegs.length > 1 && (
                              <button
                                type="button"
                                onClick={() => {
                                  setFlightFormError('');
                                  setExtraLegs(extraLegs.filter((_, i) => i !== idx));
                                }}
                                className="p-2 rounded-lg border border-slate-200 text-slate-400 hover:text-rose-600 hover:border-rose-200 cursor-pointer"
                                aria-label={`Remove Leg ${idx + 2}`}
                              >
                                <Trash2 className="h-4 w-4" />
                              </button>
                            )}
                          </div>
                        </div>
                        );
                      })}
                      {extraLegs.length < Math.max(1, Math.min(3, (settings.multiCityMaxLegs ?? 4) - 1)) && (
                        <button
                          type="button"
                          onClick={() => {
                            const lastLeg = extraLegs[extraLegs.length - 1] ?? {
                              origin,
                              destination,
                              departureDate,
                            };
                            const nextOrigin = lastLeg.destination;
                            const nextDest =
                              nextOrigin === 'DAC'
                                ? 'DXB'
                                : nextOrigin === 'DXB'
                                  ? 'LHR'
                                  : nextOrigin === 'SIN'
                                    ? 'DAC'
                                    : 'SIN';
                            setExtraLegs([
                              ...extraLegs,
                              {
                                origin: nextOrigin,
                                destination: nextDest,
                                departureDate: addDaysToIso(lastLeg.departureDate, 3),
                              },
                            ]);
                          }}
                          className="inline-flex items-center gap-1.5 text-xs font-bold text-[#00026E] hover:underline cursor-pointer"
                        >
                          <Plus className="h-3.5 w-3.5" /> Add Another City
                        </button>
                      )}
                    </div>
                  )}

                  {flightFormError && (
                    <div className="rounded-lg bg-rose-50 border border-rose-200 px-3 py-2 text-xs font-semibold text-rose-700">
                      {flightFormError}
                    </div>
                  )}

                  <div
                    className={
                      tripType === 'multicity'
                        ? 'pt-3 border-t border-slate-100 flex flex-col sm:flex-row items-center justify-between gap-3'
                        : 'flex justify-center pt-1'
                    }
                  >
                    {tripType === 'multicity' && (
                      <span className="text-xs font-semibold text-slate-500 tabular-nums">
                        Route: {[origin, destination, ...extraLegs.flatMap((l) => [l.origin, l.destination])].filter((c, i, arr) => i === 0 || c !== arr[i - 1]).join(' → ')}
                      </span>
                    )}
                    <button
                      type="submit"
                      className="mti-cta-sheen w-full sm:w-auto rounded-xl bg-[#FCCD03] hover:bg-[#eec100] px-12 py-3 text-sm font-extrabold text-[#00026E] shadow-md cursor-pointer"
                    >
                      {tripType === 'multicity' ? 'Search Multi-City Flights' : 'Search'}
                    </button>
                  </div>
                </form>
              )}

              {/* HOTEL TAB */}
              {homeWidgetTab === 'hotel' && (
                <form key="hotel" onSubmit={handleHotelSubmit} className="mti-panel-enter space-y-4">
                  <div className="grid grid-cols-1 md:grid-cols-12 gap-3 items-stretch">
                    <div className="md:col-span-4">
                      <HotelDestinationCombobox
                        value={hotelCity}
                        onChange={(city) => setHotelCity(city)}
                        label="City / Country / Resort / Airport"
                        variant="hero"
                      />
                    </div>

                    <div className="md:col-span-4">
                      <TravelDatePicker
                        mode="range"
                        startDate={checkInDate}
                        endDate={checkOutDate}
                        onChangeRange={(s, e) => {
                          setCheckInDate(s);
                          setCheckOutDate(e);
                        }}
                        startLabel="Check In"
                        endLabel="Check Out"
                        variant="hero"
                      />
                    </div>

                    <div className="md:col-span-4 relative">
                      <button
                        type="button"
                        onClick={() => setHotelGuestsPopover((v) => !v)}
                        className="mti-search-box w-full h-full min-h-[76px] text-left rounded-xl border border-slate-200 bg-white px-4 py-3 cursor-pointer"
                      >
                        <span className="block text-[10px] font-bold uppercase tracking-wider text-slate-400">
                          Rooms &amp; Guests
                        </span>
                        <span className="block font-extrabold text-[#00026E] text-sm mt-1 tabular-nums">
                          {hotelRooms} Room{hotelRooms > 1 ? 's' : ''} · {hotelAdults + hotelChildren} Guests
                        </span>
                        <span className="block text-xs font-semibold text-slate-600 mt-0.5 tabular-nums">
                          {hotelAdults} Adult{hotelAdults > 1 ? 's' : ''} · {hotelChildren} Child{hotelChildren === 1 ? '' : 'ren'}
                        </span>
                      </button>

                      {hotelGuestsPopover && (
                        <div className="mti-dropdown-enter absolute right-0 top-full mt-2 w-72 sm:w-80 rounded-2xl bg-white border border-slate-200 shadow-2xl p-5 z-40 space-y-4">
                          <div className="flex items-center justify-between border-b border-slate-100 pb-2.5">
                            <span className="text-xs font-extrabold uppercase tracking-wider text-[#00026E]">
                              Rooms &amp; Guests
                            </span>
                            <span className="text-xs font-bold text-[#00026E] bg-[#FCCD03]/40 px-2 py-0.5 rounded-md tabular-nums">
                              {hotelAdults + hotelChildren} Guests
                            </span>
                          </div>
                          {[
                            ['Rooms', 'Private suites', hotelRooms, setHotelRooms, 1, 5],
                            ['Adults', '12+ years', hotelAdults, setHotelAdults, 1, 9],
                            ['Children', '0 - 11 years', hotelChildren, setHotelChildren, 0, 6],
                          ].map(([label, sub, val, setter, min, max]) => (
                            <div key={label as string} className="flex items-center justify-between gap-3">
                              <div>
                                <span className="block text-sm font-extrabold text-[#00026E]">{label as string}</span>
                                <span className="block text-xs text-slate-500">{sub as string}</span>
                              </div>
                              <div className="flex items-center gap-2.5">
                                <button
                                  type="button"
                                  onClick={() => (setter as (n: number) => void)(Math.max(min as number, (val as number) - 1))}
                                  className="h-8 w-8 rounded-lg border border-slate-200 hover:border-[#00026E] font-extrabold text-sm cursor-pointer"
                                >
                                  -
                                </button>
                                <span className="w-7 text-center text-sm font-extrabold text-[#00026E] tabular-nums">{val as number}</span>
                                <button
                                  type="button"
                                  onClick={() => (setter as (n: number) => void)(Math.min(max as number, (val as number) + 1))}
                                  className="h-8 w-8 rounded-lg border border-slate-200 hover:border-[#00026E] font-extrabold text-sm cursor-pointer"
                                >
                                  +
                                </button>
                              </div>
                            </div>
                          ))}
                          <button
                            type="button"
                            onClick={() => setHotelGuestsPopover(false)}
                            className="mti-cta-sheen w-full rounded-xl bg-[#FCCD03] hover:bg-[#eab308] py-2.5 text-xs font-extrabold text-[#00026E] cursor-pointer"
                          >
                            Apply Selection
                          </button>
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Search for checkboxes + Previous searches matching v1_03 */}
                  <div className="flex flex-wrap items-center justify-between gap-3 text-xs">
                    <div className="flex flex-wrap items-center gap-3 text-slate-600">
                      <span className="font-bold text-[#00026E]">Search for:</span>
                      {['Business', 'Couples', 'Families', 'Friends', 'Solo'].map((p) => (
                        <label key={p} className="inline-flex items-center gap-1.5 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={hotelPurpose.includes(p)}
                            onChange={() =>
                              setHotelPurpose((prev) =>
                                prev.includes(p) ? prev.filter((x) => x !== p) : [...prev, p],
                              )
                            }
                            className="accent-[#00026E]"
                          />
                          <span>{p}</span>
                        </label>
                      ))}
                    </div>

                    {recentHotelSearches.length > 0 && (
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-slate-400 font-medium">Previous Searches:</span>
                        {recentHotelSearches.map((city) => (
                          <button
                            key={city}
                            type="button"
                            onClick={() => setHotelCity(city)}
                            className="px-2.5 py-1 rounded-md bg-slate-100 hover:bg-slate-200 text-[#00026E] font-semibold cursor-pointer"
                          >
                            {city}
                          </button>
                        ))}
                        <button
                          type="button"
                          onClick={() => setRecentHotelSearches([])}
                          className="text-rose-600 font-semibold hover:underline cursor-pointer"
                        >
                          Clear All
                        </button>
                      </div>
                    )}
                  </div>

                  <div className="flex justify-center pt-1">
                    <button
                      type="submit"
                      className="mti-cta-sheen rounded-xl bg-[#FCCD03] hover:bg-[#eec100] px-12 py-3 text-sm font-extrabold text-[#00026E] shadow-md cursor-pointer"
                    >
                      Search
                    </button>
                  </div>
                </form>
              )}

              {/* TOUR TAB */}
              {homeWidgetTab === 'tour' && (
                <form
                  key="tour"
                  onSubmit={(e) => {
                    e.preventDefault();
                    onSearchTours(tourQuery, tourCategory);
                  }}
                  className="mti-panel-enter space-y-4"
                >
                  <div className="grid grid-cols-1 md:grid-cols-12 gap-3 items-stretch">
                    <div className="md:col-span-6">
                      <TourDestinationCombobox
                        value={tourQuery}
                        onChange={(dest) => setTourQuery(dest)}
                        packages={packages}
                        label="Location / Tour Destination"
                        variant="hero"
                      />
                    </div>
                    <div className="md:col-span-3">
                      <TourCategoryCombobox
                        value={tourCategory}
                        onChange={(cat) => setTourCategory(cat)}
                        packages={packages}
                        label="Package Style"
                      />
                    </div>
                    <div className="md:col-span-3">
                      <button
                        type="submit"
                        className="mti-search-box w-full h-full text-left rounded-xl border border-slate-200 bg-[#F8FAFC] px-3.5 py-2.5 cursor-pointer"
                      >
                        <span className="block text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-0.5">
                          Live Package Match
                        </span>
                        <p className="text-sm font-extrabold text-[#00026E] tabular-nums truncate">
                          {tourMatchSummary.count > 0
                            ? `${tourMatchSummary.count} Package${tourMatchSummary.count > 1 ? 's' : ''} Ready`
                            : 'Custom Quotation'}
                        </p>
                        <p className="text-[11px] text-slate-500 tabular-nums truncate mt-0.5">
                          {tourMatchSummary.minFare !== null
                            ? `From ${formatPrice(tourMatchSummary.minFare)} · ${tourMatchSummary.minDays}D+`
                            : 'Tailor-made itinerary on request'}
                        </p>
                      </button>
                    </div>
                  </div>

                  <div className="flex flex-col sm:flex-row items-center justify-between gap-3 rounded-xl bg-[#F5F7FA] border border-slate-200 px-4 py-3">
                    <div className="flex items-center gap-2.5 text-xs text-slate-700">
                      <Sparkles className="h-4 w-4 text-[#00026E] shrink-0" />
                      <span>
                        <strong>Need a Customized Tour?</strong> Tell us your dates &amp; budget for a bespoke package.
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setCustomSent(false);
                        setCustomError('');
                        setCustomTourOpen(true);
                      }}
                      className="rounded-lg border border-[#00026E] px-3.5 py-1.5 text-xs font-bold text-[#00026E] hover:bg-[#00026E] hover:text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      Request Now
                    </button>
                  </div>

                  <div className="flex justify-center pt-1">
                    <button
                      type="submit"
                      className="mti-cta-sheen rounded-xl bg-[#FCCD03] hover:bg-[#eec100] px-12 py-3 text-sm font-extrabold text-[#00026E] shadow-md cursor-pointer"
                    >
                      Search Tours
                    </button>
                  </div>
                </form>
              )}

              {/* VISA TAB */}
              {homeWidgetTab === 'visa' && (
                <form
                  key="visa"
                  onSubmit={(e) => {
                    e.preventDefault();
                    onSelectVisaCountry(visaCountryCode, visaTypeChoice);
                  }}
                  className="mti-panel-enter space-y-4"
                >
                  <div className="grid grid-cols-1 md:grid-cols-12 gap-3 items-stretch">
                    <div className="md:col-span-5">
                      <VisaCountryCombobox
                        value={visaCountryCode}
                        onChange={(code) => setVisaCountryCode(code)}
                        visaCountries={visaCountries}
                        formatPrice={formatPrice}
                        label="Desired Destination Country"
                        variant="hero"
                      />
                    </div>
                    <div className="md:col-span-4">
                      <VisaTypeCombobox
                        value={visaTypeChoice}
                        onChange={(vt) => setVisaTypeChoice(vt)}
                        selectedCountry={activeVisaCountry}
                        label="Visa Category"
                      />
                    </div>
                    <div className="md:col-span-3">
                      <button
                        type="submit"
                        className="mti-search-box w-full h-full text-left rounded-xl border border-slate-200 bg-[#F8FAFC] px-3.5 py-2.5 cursor-pointer"
                      >
                        <span className="block text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-0.5">
                          Embassy Snapshot
                        </span>
                        <div className="flex items-center gap-2 min-w-0">
                          {activeVisaCountry && (
                            <CountryFlag
                              countryCode={activeVisaCountry.countryCode}
                              countryName={activeVisaCountry.countryName}
                              size="sm"
                            />
                          )}
                          <span className="text-sm font-extrabold text-[#00026E] tabular-nums truncate">
                            {activeVisaCountry
                              ? formatPrice(activeVisaCountry.processingFee, activeVisaCountry.currency)
                              : 'View Fee'}
                          </span>
                        </div>
                        <p className="text-[11px] text-slate-500 tabular-nums truncate mt-0.5">
                          {activeVisaCountry
                            ? `${activeVisaCountry.processingTime} · ${activeVisaCountry.countryName}`
                            : 'Check required documents'}
                        </p>
                      </button>
                    </div>
                  </div>
                  <div className="flex justify-center pt-1">
                    <button
                      type="submit"
                      className="mti-cta-sheen rounded-xl bg-[#FCCD03] hover:bg-[#eec100] px-12 py-3 text-sm font-extrabold text-[#00026E] shadow-md cursor-pointer"
                    >
                      Check Requirements
                    </button>
                  </div>
                </form>
              )}
            </div>
          </div>
        </div>
      </section>

      {/* 3 QUICK BOOKING GUIDE CARDS */}
      <section className="max-w-[1140px] mx-auto px-4 sm:px-6 mt-2">
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {[
            {
              title: 'How to Book Flights?',
              sub: 'Book domestic & international air tickets in 3 quick steps',
              bg: 'from-[#00026E] to-[#13299A]',
              steps: [
                'Choose your origin, destination airport, travel dates, and cabin class.',
                'Filter results by Domestic or International scope, Airlines, and Stops, then pick a fare tier.',
                'Enter passenger details and pay securely via Card, bKash, Nagad, or Bank Transfer for your e-ticket.',
              ],
            },
            {
              title: 'How to Book Hotels?',
              sub: 'Verified resorts & city hotels in Cox\'s Bazar & worldwide',
              bg: 'from-[#065F46] to-[#047857]',
              steps: [
                'Select your destination city, check-in/check-out dates, rooms, and guest count.',
                'Compare star ratings, guest reviews, and room amenities to choose your suite.',
                'Review guest details, apply any promo code, and confirm payment in seconds.',
              ],
            },
            {
              title: 'How to Unlock Discounts?',
              sub: 'Up to 20% instant savings via promos, wallets & bank cards',
              bg: 'from-[#1E293B] to-[#0F172A]',
              steps: [
                'Browse Hot Deals or Special Offers for public codes—or enter private VIP codes at checkout.',
                'Type your promo code into the Coupon Code field during checkout and click Apply.',
                'Verify the instant discount in your Fare Summary and complete checkout.',
              ],
            },
          ].map((card) => (
            <button
              key={card.title}
              type="button"
              onClick={() => setGuideModal({ title: card.title, steps: card.steps })}
              className={`mti-card-interactive rounded-xl bg-gradient-to-r ${card.bg} p-5 text-left text-white shadow-sm flex items-center justify-between gap-4 cursor-pointer`}
            >
              <div>
                <p className="text-base font-bold leading-snug">{card.title}</p>
                <p className="text-xs text-white/80 mt-1">{card.sub}</p>
                <span className="inline-flex items-center gap-1 mt-3 rounded-md bg-[#FCCD03] px-2.5 py-1 text-[11px] font-bold text-[#00026E]">
                  <PlayCircle className="h-3.5 w-3.5" /> View Guide
                </span>
              </div>
            </button>
          ))}
        </div>
      </section>

      {/* SEASON OF TRAVEL BANNER */}
      <section className="max-w-[1140px] mx-auto px-4 sm:px-6 mt-10">
        <div className="relative rounded-2xl overflow-hidden bg-[#00026E] text-white shadow-md">
          <img
            src="/src/assets/images/hero_aviation_lounge_1796657925060.jpg"
            alt="Season of Travel"
            className="w-full h-56 sm:h-64 object-cover opacity-50"
            referrerPolicy="no-referrer"
          />
          <div className="absolute inset-0 bg-gradient-to-r from-[#00026E]/90 via-[#00026E]/60 to-transparent p-6 sm:p-10 flex flex-col justify-center max-w-xl">
            <span className="text-xs font-bold uppercase tracking-widest text-[#FCCD03]">
              {settings.storyTag || 'MTI Stories'}
            </span>
            <h2 className="text-2xl sm:text-3xl font-extrabold mt-1">
              {settings.storyTitle || 'Season of Travel'}
            </h2>
            <p className="text-xs sm:text-sm text-blue-100 mt-2 leading-relaxed">
              {settings.storySubtitle || 'Real traveler diaries, executive itineraries, and curated escapes crafted by Maliha Travels International.'}
            </p>
            <div className="mt-4 flex flex-wrap gap-3">
              <button
                type="button"
                onClick={() => setFilmModalOpen(true)}
                className="inline-flex items-center gap-2 rounded-lg bg-[#FCCD03] px-4 py-2 text-xs font-bold text-[#00026E] cursor-pointer"
              >
                <PlayCircle className="h-4 w-4" /> Explore Highlights
              </button>
              <button
                type="button"
                onClick={() => onSearchTours('')}
                className="inline-flex items-center gap-1.5 rounded-lg border border-white/40 px-4 py-2 text-xs font-bold text-white hover:bg-white/10 cursor-pointer"
              >
                Browse Tours <ChevronRight className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* HOT DEALS SECTION */}
      <section className="max-w-[1140px] mx-auto px-4 sm:px-6 mt-12">
        <div className="flex flex-wrap items-center justify-between gap-4 mb-5">
          <div>
            <h2 className="text-xl sm:text-2xl font-extrabold text-[#00026E]">Hot Deals</h2>
            <p className="text-xs text-slate-500 mt-0.5">Live promo codes synced from {settings.brandShortName || 'MTI'} Business Admin</p>
          </div>
          <div className="flex items-center gap-1 bg-white rounded-lg border border-slate-200 p-1">
            {(
              [
                ['all', 'All'],
                ['flight', 'Flight'],
                ['hotel', 'Hotel'],
                ['tour', 'Tour'],
                ['other', 'Others'],
              ] as const
            ).map(([id, label]) => (
              <button
                key={id}
                type="button"
                onClick={() => setHotDealTab(id)}
                className={`px-3 py-1.5 rounded-md text-xs font-bold transition-colors cursor-pointer ${
                  hotDealTab === id
                    ? 'bg-[#00026E] text-white'
                    : 'text-slate-600 hover:bg-slate-50'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
          {hotDeals.map((deal) => (
            <div
              key={deal.id}
              className="mti-card-interactive group rounded-2xl bg-white border border-slate-200/90 overflow-hidden shadow-xs flex flex-col justify-between"
            >
              <div>
                <div className="relative h-40 overflow-hidden bg-slate-100">
                  <img
                    src={getPromoFallbackImage(deal)}
                    alt={deal.title}
                    className="h-full w-full object-cover group-hover:scale-105 transition-transform duration-300"
                    referrerPolicy="no-referrer"
                    onError={(e) => {
                      e.currentTarget.src = '/src/assets/images/dest_dubai_hotel_1796657924950.jpg';
                    }}
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-[#00026E]/80 via-[#00026E]/15 to-transparent" />
                  <div className="absolute left-3 right-3 top-3 flex items-center justify-between gap-2">
                    <span className="text-[11px] font-extrabold uppercase tracking-wider text-[#00026E] bg-[#FCCD03] px-2.5 py-1 rounded-md shadow-xs">
                      {deal.badgeText || `${deal.discountValue}% Off`}
                    </span>
                    <span className="text-[10px] font-bold uppercase tracking-wider bg-white/90 text-[#00026E] px-2 py-0.5 rounded">
                      {deal.category}
                    </span>
                  </div>
                  <div className="absolute left-3 right-3 bottom-2.5 flex items-center justify-between text-white">
                    <span className="font-mono text-xs font-extrabold tracking-wide bg-black/35 backdrop-blur-xs px-2 py-0.5 rounded">
                      {deal.code}
                    </span>
                    {deal.validUntil && (
                      <span className="text-[10px] font-medium text-blue-100">
                        Till {deal.validUntil}
                      </span>
                    )}
                  </div>
                </div>
                <div className="p-4 pb-2">
                  <h3 className="text-sm font-extrabold text-[#00026E] leading-snug line-clamp-2">{deal.title}</h3>
                  <p className="text-xs text-slate-500 mt-1.5 line-clamp-2">{deal.subtitle}</p>
                </div>
              </div>
              <div className="px-4 pb-4 pt-3 mt-2 border-t border-slate-100 flex items-center justify-between">
                <button
                  type="button"
                  onClick={() => handleCopyCode(deal.code)}
                  className="inline-flex items-center gap-1 text-xs font-bold text-slate-700 hover:text-[#00026E] cursor-pointer"
                >
                  <Copy className="h-3.5 w-3.5" />
                  <span>{copiedCode === deal.code ? 'Copied!' : 'Copy Code'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setSelectedPromo(deal)}
                  className="rounded-lg bg-[#FCCD03] hover:bg-[#eec100] px-3.5 py-1.5 text-xs font-extrabold text-[#00026E] cursor-pointer"
                >
                  Learn More
                </button>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* FEATURED TOURS CAROUSEL */}
      <section className="max-w-[1140px] mx-auto px-4 sm:px-6 mt-12">
        <div className="flex items-center justify-between gap-4 mb-5">
          <div>
            <h2 className="text-xl sm:text-2xl font-extrabold text-[#00026E]">Popular Tour Packages</h2>
            <p className="text-xs text-slate-500 mt-0.5">Handpicked domestic &amp; international tours ready to book</p>
          </div>
          <button
            type="button"
            onClick={() => onSearchTours('')}
            className="text-xs font-bold text-[#00026E] hover:underline inline-flex items-center gap-1 cursor-pointer"
          >
            View All Tours <ChevronRight className="h-4 w-4" />
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
          {packages.slice(0, 3).map((pkg) => (
            <div
              key={pkg.id}
              onClick={() => onSelectTour(pkg)}
              className="mti-card-interactive group rounded-xl bg-white border border-slate-200 overflow-hidden shadow-xs cursor-pointer flex flex-col justify-between"
            >
              <div>
                <div className="h-44 overflow-hidden bg-slate-100 relative">
                  <img
                    src={pkg.imageUrl || '/src/assets/images/dest_dubai_hotel_1796657924950.jpg'}
                    alt={pkg.title}
                    className="h-full w-full object-cover group-hover:scale-105 transition-transform duration-300"
                    referrerPolicy="no-referrer"
                  />
                  <span className="absolute left-3 top-3 rounded bg-[#00026E] text-white text-[10px] font-bold px-2 py-0.5">
                    {pkg.durationDays} Days · {pkg.destination}
                  </span>
                </div>
                <div className="p-4">
                  <h3 className="text-sm font-bold text-[#00026E] line-clamp-2">{pkg.title}</h3>
                  <p className="text-xs text-slate-500 mt-1 line-clamp-2">{pkg.description}</p>
                </div>
              </div>
              <div className="px-4 pb-4 flex items-center justify-between">
                <div>
                  <span className="text-[11px] text-slate-400 block">Starts From</span>
                  <span className="text-sm font-extrabold text-[#00026E] tabular-nums">
                    {formatPrice(pkg.basePrice, pkg.currency)}
                  </span>
                </div>
                <span className="rounded-lg bg-[#FCCD03] px-3 py-1.5 text-xs font-bold text-[#00026E]">
                  View Details
                </span>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* SPECIAL OFFERS SECTION */}
      <section className="max-w-[1140px] mx-auto px-4 sm:px-6 mt-12">
        <div className="flex flex-wrap items-center justify-between gap-4 mb-5">
          <h2 className="text-xl sm:text-2xl font-extrabold text-[#00026E]">Special Offers</h2>
          <div className="flex items-center gap-1 bg-white rounded-lg border border-slate-200 p-1">
            {(
              [
                ['all', 'All'],
                ['flight', 'Flight'],
                ['hotel', 'Hotel'],
                ['other', 'Other'],
              ] as const
            ).map(([id, label]) => (
              <button
                key={id}
                type="button"
                onClick={() => setOfferTab(id)}
                className={`px-3 py-1.5 rounded-md text-xs font-bold transition-colors cursor-pointer ${
                  offerTab === id ? 'bg-[#00026E] text-white' : 'text-slate-600 hover:bg-slate-50'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {specialOffers.map((offer) => (
            <div
              key={offer.id}
              onClick={() => setSelectedPromo(offer)}
              className="group rounded-2xl bg-white border border-slate-200 overflow-hidden shadow-xs hover:shadow-lg transition-all cursor-pointer flex flex-col justify-between"
            >
              <div>
                <div className="relative h-36 overflow-hidden bg-slate-100">
                  <img
                    src={getPromoFallbackImage(offer)}
                    alt={offer.title}
                    className="h-full w-full object-cover group-hover:scale-105 transition-transform duration-300"
                    referrerPolicy="no-referrer"
                    onError={(e) => {
                      e.currentTarget.src = '/src/assets/images/dest_london_suite_1796657926337.jpg';
                    }}
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-[#00026E]/85 via-[#00026E]/20 to-transparent" />
                  <span className="absolute left-3 top-3 rounded-md bg-[#FCCD03] px-2 py-0.5 text-[10px] font-extrabold uppercase text-[#00026E]">
                    {offer.badgeText || 'Special Offer'}
                  </span>
                  <div className="absolute left-3 right-3 bottom-2.5 flex items-center justify-between text-white">
                    <span className="font-mono text-xs font-extrabold">{offer.code}</span>
                    <span className="text-[10px] uppercase font-bold text-blue-100">{offer.category}</span>
                  </div>
                </div>
                <div className="p-4 pb-2">
                  <h3 className="text-sm font-extrabold text-[#00026E] line-clamp-2">{offer.title}</h3>
                  <p className="text-xs text-slate-500 mt-1 line-clamp-2">{offer.subtitle}</p>
                </div>
              </div>
              <div className="px-4 pb-4 pt-2 flex items-center justify-between">
                <span className="text-xs font-bold text-blue-700 inline-flex items-center gap-1">
                  View Offer <ChevronRight className="h-3.5 w-3.5" />
                </span>
                <span className="text-[10px] font-bold text-slate-400">
                  {offer.validUntil || '2026'}
                </span>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* GIFT CARDS + CLUB LIMITLESS BANNERS */}
      <section className="max-w-[1140px] mx-auto px-4 sm:px-6 mt-12 grid grid-cols-1 md:grid-cols-2 gap-5">
        {settings.enableGiftCards !== false && (
          <div className="rounded-2xl bg-gradient-to-br from-[#00026E] to-[#13227A] text-white p-6 sm:p-8 flex flex-col sm:flex-row sm:items-center justify-between gap-5 shadow-md">
            <div className="flex-1">
              <span className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-[#FCCD03]">
                <Gift className="h-4 w-4" /> Introducing
              </span>
              <h3 className="text-2xl font-extrabold mt-2">GIFT CARDS</h3>
              <p className="text-xs sm:text-sm text-blue-100 mt-2">
                Share unforgettable trips for Eid, weddings, birthdays, or corporate appreciation with instant digital delivery.
              </p>
              <div className="mt-5">
                <button
                  type="button"
                  onClick={() => onNavigate('giftcard')}
                  className="rounded-lg bg-[#FCCD03] hover:bg-[#eec100] px-5 py-2.5 text-xs font-extrabold text-[#00026E] cursor-pointer"
                >
                  Explore Gift Cards
                </button>
              </div>
            </div>
            <div
              onClick={() => onNavigate('giftcard')}
              className="shrink-0 w-full sm:w-44 h-28 rounded-xl overflow-hidden border border-[#FCCD03]/50 shadow-lg cursor-pointer relative group"
            >
              <img
                src="/src/assets/images/giftcard_luxury_gold_1796662525272.jpg"
                alt="MTI Luxury Travel Gift Card"
                className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                referrerPolicy="no-referrer"
                onError={(e) => {
                  (e.currentTarget as HTMLImageElement).style.display = 'none';
                }}
              />
              <div className="absolute inset-0 bg-gradient-to-t from-[#00026E]/80 via-transparent to-transparent flex items-end p-2.5">
                <span className="text-[10px] font-extrabold text-[#FCCD03] tracking-wider uppercase">MTI Gold E-Card</span>
              </div>
            </div>
          </div>
        )}

        <div className={`rounded-2xl bg-gradient-to-br from-[#0F172A] to-[#1E293B] text-white p-6 sm:p-8 flex flex-col justify-between shadow-md ${settings.enableGiftCards === false ? 'md:col-span-2' : ''}`}>
          <div>
            <span className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-[#FCCD03]">
              <Award className="h-4 w-4" /> Rewards Program
            </span>
            <h3 className="text-2xl font-extrabold mt-2">Welcome to Club Limitless</h3>
            <p className="text-xs sm:text-sm text-slate-300 mt-2">
              Earn {settings.brandShortName || 'MTI'} Club Limitless points on every flight &amp; hotel stay and unlock Bronze, Silver, Gold, and Platinum lounge benefits.
            </p>
          </div>
          <div className="mt-6">
            <button
              type="button"
              onClick={() => (firebaseUser ? onNavigate('profile') : onOpenAuth('signin'))}
              className="rounded-lg bg-white px-5 py-2.5 text-xs font-extrabold text-[#00026E] cursor-pointer"
            >
              {firebaseUser ? `My Tier: ${userProfile?.loyaltyTier || 'Bronze'}` : 'Join Now'}
            </button>
          </div>
        </div>
      </section>

      {/* MY TRIPS + PAYMENT HISTORY & RECEIPTS SHOWCASE ROW */}
      <section className="max-w-[1140px] mx-auto px-4 sm:px-6 mt-8 grid grid-cols-1 md:grid-cols-2 gap-5">
        {/* Card 1: My Trips & Detailed Itineraries */}
        <div className="mti-feature-card mti-stagger-1 rounded-2xl bg-white border border-slate-200 p-6 flex flex-col justify-between gap-5">
          <div className="flex items-start justify-between gap-4">
            <div className="space-y-1.5">
              <span className="inline-flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wider text-[#00026E]">
                <Luggage className="h-4 w-4 text-blue-600" /> Live Itinerary Hub
              </span>
              <h3 className="text-xl font-extrabold text-[#00026E]">
                My Trips &amp; E-Tickets
              </h3>
              <p className="text-xs text-slate-600 leading-relaxed">
                Track flight segments, airport terminals &amp; approach roads, passenger manifests, official carrier PNR verification links, and downloadable e-tickets.
              </p>
            </div>
            <div className="h-12 w-12 rounded-2xl bg-[#00026E] text-[#FCCD03] flex items-center justify-center shrink-0 shadow-sm">
              <Plane className="h-6 w-6" />
            </div>
          </div>

          <div className="rounded-xl bg-[#F5F7FA] border border-slate-200 px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 text-[11px]">
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 font-bold text-[#00026E]">
              <span>PNR &amp; Gate Guide</span>
              <span className="text-slate-300">·</span>
              <span>Airline Verify</span>
              <span className="text-slate-300">·</span>
              <span>PDF Tickets</span>
            </div>
            {tripAccountSummary ? (
              <span className="font-extrabold text-emerald-700 tabular-nums">
                {tripAccountSummary.totalTrips} Trip{tripAccountSummary.totalTrips === 1 ? '' : 's'} ({tripAccountSummary.confirmedTrips} Confirmed)
              </span>
            ) : (
              <span className="font-semibold text-slate-500">Instant Sync</span>
            )}
          </div>

          <div className="flex items-center justify-between gap-3">
            <span className="text-[11px] font-semibold text-slate-500">
              View live booking status, baggage &amp; PDFs
            </span>
            <button
              type="button"
              onClick={() => onNavigate('bookings')}
              className="mti-cta-sheen shrink-0 inline-flex items-center gap-1.5 rounded-xl bg-[#00026E] hover:bg-[#0B1D8F] px-5 py-2.5 text-xs font-extrabold text-white cursor-pointer"
            >
              <span>My Trips</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>

        {/* Card 2: Payment History & Digital Receipts */}
        <div className="mti-feature-card mti-stagger-2 rounded-2xl bg-white border border-slate-200 p-6 flex flex-col justify-between gap-5">
          <div className="flex items-start justify-between gap-4">
            <div className="space-y-1.5">
              <span className="inline-flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wider text-emerald-700">
                <ShieldCheck className="h-4 w-4 text-emerald-600" /> Verified Billing Ledger
              </span>
              <h3 className="text-xl font-extrabold text-[#00026E]">
                Payment History &amp; Receipts
              </h3>
              <p className="text-xs text-slate-600 leading-relaxed">
                Review every settled payment across Cards, bKash, Nagad, 0% EMI &amp; NPSB banks, inspect TrxIDs, promo savings, and download official tax invoices.
              </p>
            </div>
            <div className="h-12 w-12 rounded-2xl bg-[#FCCD03] text-[#00026E] flex items-center justify-center shrink-0 shadow-sm">
              <Receipt className="h-6 w-6" />
            </div>
          </div>

          <div className="rounded-xl bg-[#F5F7FA] border border-slate-200 px-3.5 py-2 flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-1.5">
              <PaymentLogo id="visa" size="sm" className="h-5 w-10" />
              <PaymentLogo id="mastercard" size="sm" className="h-5 w-10" />
              <PaymentLogo id="bkash" size="sm" className="h-5 w-10" />
              <PaymentLogo id="nagad" size="sm" className="h-5 w-10" />
              <PaymentLogo id="emi" size="sm" className="h-5 w-10" />
            </div>
            {tripAccountSummary ? (
              <span className="text-[11px] font-extrabold text-[#00026E] tabular-nums">
                {tripAccountSummary.paidCount} Paid · {formatPrice(tripAccountSummary.paidTotalUsd, 'USD')}
              </span>
            ) : (
              <span className="text-[11px] font-semibold text-slate-500">All Receipts &amp; Slips</span>
            )}
          </div>

          <div className="flex items-center justify-between gap-3">
            <span className="text-[11px] font-semibold text-slate-500 inline-flex items-center gap-1">
              <CreditCard className="h-3.5 w-3.5 text-[#00026E]" />
              Complete payment history &amp; CSV export
            </span>
            <button
              type="button"
              onClick={() => onNavigate('payments')}
              className="mti-cta-sheen shrink-0 inline-flex items-center gap-1.5 rounded-xl bg-[#FCCD03] hover:bg-[#eab308] px-5 py-2.5 text-xs font-extrabold text-[#00026E] cursor-pointer"
            >
              <span>Payment History</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      </section>

      {/* PROMO DETAIL MODAL */}
      {selectedPromo && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4" onClick={() => setSelectedPromo(null)}>
          <div className="w-full max-w-md rounded-2xl bg-white overflow-hidden shadow-2xl relative" onClick={(e) => e.stopPropagation()}>
            <button type="button" onClick={() => setSelectedPromo(null)} className="absolute right-3 top-3 z-10 h-8 w-8 rounded-full bg-white/90 text-slate-700 hover:bg-white flex items-center justify-center shadow-sm cursor-pointer">
              <X className="h-4 w-4" />
            </button>
            <div className="relative h-44 bg-slate-100">
              <img
                src={getPromoFallbackImage(selectedPromo)}
                alt={selectedPromo.title}
                className="h-full w-full object-cover"
                referrerPolicy="no-referrer"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-[#00026E]/80 via-transparent to-transparent" />
              <span className="absolute left-4 bottom-3 text-xs font-extrabold uppercase text-[#00026E] bg-[#FCCD03] px-2.5 py-1 rounded">
                {selectedPromo.badgeText || 'Special Offer'}
              </span>
            </div>
            <div className="p-6">
              <h3 className="text-lg font-extrabold text-[#00026E]">{selectedPromo.title}</h3>
              <p className="text-xs text-slate-600 mt-2">{selectedPromo.subtitle}</p>
              <div className="mt-4 rounded-xl bg-slate-50 border border-slate-200 p-3 flex items-center justify-between">
                <div>
                  <span className="text-[10px] font-bold uppercase text-slate-400 block">Promo Code</span>
                  <span className="font-mono text-base font-extrabold text-[#00026E]">{selectedPromo.code}</span>
                </div>
                <button
                  type="button"
                  onClick={() => handleCopyCode(selectedPromo.code)}
                  className="rounded-lg bg-[#00026E] text-white px-3 py-1.5 text-xs font-bold cursor-pointer"
                >
                  {copiedCode === selectedPromo.code ? 'Copied' : 'Copy Code'}
                </button>
              </div>
              {selectedPromo.terms && (
                <p className="text-xs text-slate-500 mt-3 leading-relaxed">
                  <strong>Terms:</strong> {selectedPromo.terms} (Valid until {selectedPromo.validUntil || '31 Dec 2026'})
                </p>
              )}
            </div>
          </div>
        </div>
      )}

      {/* QUICK BOOKING GUIDE MODAL */}
      {guideModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4" onClick={() => setGuideModal(null)}>
          <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-2xl relative" onClick={(e) => e.stopPropagation()}>
            <button type="button" onClick={() => setGuideModal(null)} className="absolute right-4 top-4 text-slate-400 hover:text-slate-700 cursor-pointer">
              <X className="h-5 w-5" />
            </button>
            <h3 className="text-lg font-extrabold text-[#00026E]">{guideModal.title}</h3>
            <ol className="mt-4 space-y-3 text-sm text-slate-700">
              {guideModal.steps.map((s, idx) => (
                <li key={idx} className="flex items-start gap-2.5">
                  <span className="h-6 w-6 rounded-full bg-[#FCCD03] text-[#00026E] text-xs font-bold flex items-center justify-center shrink-0">
                    {idx + 1}
                  </span>
                  <span>{s}</span>
                </li>
              ))}
            </ol>
            <button
              type="button"
              onClick={() => setGuideModal(null)}
              className="mt-5 w-full rounded-lg bg-[#00026E] py-2.5 text-xs font-bold text-white cursor-pointer"
            >
              Got It
            </button>
          </div>
        </div>
      )}

      {/* CUSTOM TOUR REQUEST MODAL */}
      {customTourOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4" onClick={() => setCustomTourOpen(false)}>
          <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-2xl relative" onClick={(e) => e.stopPropagation()}>
            <button type="button" onClick={() => setCustomTourOpen(false)} className="absolute right-4 top-4 text-slate-400 hover:text-slate-700 cursor-pointer">
              <X className="h-5 w-5" />
            </button>
            <h3 className="text-lg font-extrabold text-[#00026E]">Request a Customized Tour</h3>
            <p className="text-xs text-slate-500 mt-1">Our holiday planners will prepare a tailored itinerary &amp; price quote.</p>
            {customSent ? (
              <div className="mt-4 rounded-xl bg-emerald-50 border border-emerald-200 p-4 text-xs text-emerald-900 flex items-start gap-2">
                <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0 mt-0.5" />
                <span>Your custom tour request has been saved to our Admin CRM! We will reach out shortly.</span>
              </div>
            ) : (
              <form onSubmit={handleCustomTourSubmit} className="mt-4 space-y-3">
                {customError && <div className="rounded bg-rose-50 p-2 text-xs text-rose-700">{customError}</div>}
                <input
                  type="text"
                  required
                  value={customName}
                  onChange={(e) => setCustomName(e.target.value)}
                  placeholder="Full Name"
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
                />
                <input
                  type="email"
                  required
                  value={customEmail}
                  onChange={(e) => setCustomEmail(e.target.value)}
                  placeholder="Email Address"
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
                />
                <input
                  type="text"
                  value={customPhone}
                  onChange={(e) => setCustomPhone(e.target.value)}
                  placeholder="Phone Number (+880...)"
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
                />
                <input
                  type="text"
                  required
                  value={customDest}
                  onChange={(e) => setCustomDest(e.target.value)}
                  placeholder="Desired Destination"
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
                />
                <textarea
                  rows={3}
                  value={customMsg}
                  onChange={(e) => setCustomMsg(e.target.value)}
                  placeholder="Travelers, dates, hotel category preferences..."
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
                />
                <button type="submit" className="w-full rounded-lg bg-[#FCCD03] py-2.5 text-sm font-bold text-[#00026E] cursor-pointer">
                  Submit Custom Request
                </button>
              </form>
            )}
          </div>
        </div>
      )}

      {/* SEASON OF TRAVEL HIGHLIGHTS MODAL */}
      {filmModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 p-4" onClick={() => setFilmModalOpen(false)}>
          <div className="w-full max-w-lg rounded-2xl bg-white overflow-hidden shadow-2xl relative" onClick={(e) => e.stopPropagation()}>
            <button type="button" onClick={() => setFilmModalOpen(false)} className="absolute right-3 top-3 z-10 h-8 w-8 rounded-full bg-white/90 flex items-center justify-center text-slate-700 cursor-pointer">
              <X className="h-4 w-4" />
            </button>
            <img src="/src/assets/images/hero_gozayaan_ocean_1796659113329.jpg" alt="Season of Travel Showcase" className="w-full h-56 object-cover" referrerPolicy="no-referrer" />
            <div className="p-6">
              <h3 className="text-lg font-extrabold text-[#00026E]">Season of Travel — Featured Routes</h3>
              <p className="text-xs text-slate-600 mt-2">
                Explore Dhaka to Cox&apos;s Bazar quick beach hops, Sajek highland retreats, Dubai luxury getaways, and seamless e-visa processing across Asia.
              </p>
              <div className="mt-4 flex gap-3">
                <button
                  type="button"
                  onClick={() => {
                    setFilmModalOpen(false);
                    onSearchFlights({
                      tripType: 'oneway',
                      origin: 'DAC',
                      destination: 'CXB',
                      departureDate,
                      returnDate: '',
                      adults: 1,
                      children: 0,
                      infants: 0,
                      cabinClass: 'ECO',
                    });
                  }}
                  className="rounded-lg bg-[#FCCD03] px-4 py-2 text-xs font-bold text-[#00026E] cursor-pointer"
                >
                  Explore DAC → CXB Flights
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setFilmModalOpen(false);
                    onSearchTours("Cox's Bazar");
                  }}
                  className="rounded-lg border border-[#00026E] px-4 py-2 text-xs font-bold text-[#00026E] cursor-pointer"
                >
                  Browse Packages
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
