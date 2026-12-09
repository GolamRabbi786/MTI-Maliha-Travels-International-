/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState } from 'react';
import { AuthProvider, useAuth } from './context/AuthContext.tsx';
import { AuthModal } from './components/AuthModal.tsx';
import { ErrorBoundary } from './components/ErrorBoundary.tsx';
import { Footer } from './components/Footer.tsx';
import { FlightCheckoutView, FlightResultsView } from './components/FlightViews.tsx';
import { GiftCardView } from './components/GiftCardView.tsx';
import { HomeStorefront, type FlightSearchParams, type HotelSearchParams } from './components/HomeStorefront.tsx';
import { HotelCheckoutView, HotelDetailsView, HotelResultsView } from './components/HotelViews.tsx';
import { MyTripsPortal } from './components/MyTripsPortal.tsx';
import { PaymentHistoryPortal } from './components/PaymentHistoryPortal.tsx';
import { ProfilePortal } from './components/ProfilePortal.tsx';
import { SupportChatDrawer } from './components/SupportChatDrawer.tsx';
import { TopNav, type AppRoute, type ProfileSection } from './components/TopNav.tsx';
import { TourDetailsView, TourResultsView } from './components/TourViews.tsx';
import { VisaView } from './components/VisaView.tsx';
import { PaymentGatewayView } from './components/PaymentGatewayView.tsx';
import { AdminDashboard } from './components/AdminDashboard.tsx';
import { ManagerPortal } from './components/ManagerPortal.tsx';
import { StaffPortal } from './components/StaffPortal.tsx';
import { ensureGlobalAirportsLoaded } from './lib/iataDirectory.ts';
import { buildMultiCityManualFlights, mapManualFlightToResult } from './lib/travelNormalizers.ts';
import { applyMotionMode, getMotionMode } from './components/BrandEmblems.tsx';
import type {
  Booking,
  FlightFareOption,
  FlightResult,
  HotelResult,
  HotelRoomOption,
  TravelPackage,
} from './lib/types.ts';

function MTIAppShell() {
  React.useEffect(() => {
    applyMotionMode(getMotionMode());
    void ensureGlobalAirportsLoaded();
  }, []);

  const { settings, isAdmin, isManager, isStaff, isStaffOrAdmin, manualFlights } = useAuth();
  const [route, setRoute] = useState<AppRoute>('home');
  const [homeServiceTab, setHomeServiceTab] = useState<'flight' | 'hotel' | 'tour'>('flight');
  const [profileSection, setProfileSection] = useState<ProfileSection>('personal');

  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [authMode, setAuthMode] = useState<'signin' | 'signup'>('signin');
  const [chatOpen, setChatOpen] = useState(false);

  // Flight Search & Selection State
  const [flightParams, setFlightParams] = useState<FlightSearchParams>({
    tripType: 'oneway',
    origin: 'DAC',
    destination: 'CXB',
    departureDate: new Date(Date.now() + 7 * 86400000).toISOString().slice(0, 10),
    returnDate: '',
    adults: 1,
    children: 0,
    infants: 0,
    cabinClass: 'ECO',
  });
  const [apiFlightResults, setApiFlightResults] = useState<FlightResult[]>([]);
  const [flightLoading, setFlightLoading] = useState(false);
  const [flightNote, setFlightNote] = useState('');
  const [flightLive, setFlightLive] = useState(false);
  const [selectedFlight, setSelectedFlight] = useState<FlightResult | null>(null);
  const [selectedFare, setSelectedFare] = useState<FlightFareOption | null>(null);

  const flightResults = React.useMemo(() => {
    const o = flightParams.origin.trim().toUpperCase();
    const d = flightParams.destination.trim().toUpperCase();
    const isMultiCity = flightParams.tripType === 'multicity';

    if (isMultiCity) {
      const allLegs = [
        {
          origin: o,
          destination: d,
          departureDate: flightParams.departureDate,
        },
        ...(flightParams.extraLegs ?? []).map((leg) => ({
          origin: leg.origin.trim().toUpperCase(),
          destination: leg.destination.trim().toUpperCase(),
          departureDate: leg.departureDate,
        })),
      ].filter((leg) => leg.origin && leg.destination && leg.origin !== leg.destination && leg.departureDate);

      const customMulti = buildMultiCityManualFlights({
        manualFlights,
        legs: allLegs,
        cabinClass: flightParams.cabinClass,
      });
      const seen = new Set(customMulti.map((f) => `${f.flightNumber}_${f.departureTime}_multicity`));
      const mergedApi = apiFlightResults.filter(
        (f) => !seen.has(`${f.flightNumber}_${f.departureTime}_${f.tripType || 'multicity'}`),
      );
      return [...customMulti, ...mergedApi];
    }

    const isRoundWay = flightParams.tripType === 'roundway';
    const effectiveReturnDate =
      flightParams.returnDate ||
      new Date((Date.parse(flightParams.departureDate) || Date.now()) + 4 * 86400000)
        .toISOString()
        .slice(0, 10);

    const reverseManualFlights = isRoundWay
      ? manualFlights.filter(
          (mf) => mf.active && mf.origin.toUpperCase() === d && mf.destination.toUpperCase() === o,
        )
      : [];

    const customMapped = manualFlights
      .filter((mf) => mf.active && mf.origin.toUpperCase() === o && mf.destination.toUpperCase() === d)
      .map((mf) => {
        const pairedReturn = isRoundWay
          ? reverseManualFlights.find((r) => r.airlineCode.toUpperCase() === mf.airlineCode.toUpperCase()) ??
            reverseManualFlights[0]
          : undefined;
        return mapManualFlightToResult(mf, flightParams.departureDate, {
          tripType: isRoundWay ? 'roundway' : 'oneway',
          returnDate: isRoundWay ? effectiveReturnDate : undefined,
          pairedReturn,
        });
      });

    const seen = new Set(customMapped.map((f) => `${f.flightNumber}_${f.departureTime}_${f.tripType || 'oneway'}`));
    const mergedApi = apiFlightResults.filter(
      (f) => !seen.has(`${f.flightNumber}_${f.departureTime}_${f.tripType || 'oneway'}`),
    );
    return [...customMapped, ...mergedApi];
  }, [
    manualFlights,
    apiFlightResults,
    flightParams.origin,
    flightParams.destination,
    flightParams.departureDate,
    flightParams.returnDate,
    flightParams.tripType,
    flightParams.cabinClass,
    flightParams.extraLegs,
  ]);

  // Hotel Search & Selection State
  const [hotelParams, setHotelParams] = useState<HotelSearchParams>({
    city: "Cox's Bazar",
    checkInDate: new Date(Date.now() + 7 * 86400000).toISOString().slice(0, 10),
    checkOutDate: new Date(Date.now() + 10 * 86400000).toISOString().slice(0, 10),
    rooms: 1,
    adults: 2,
    children: 0,
    travelerPurpose: ['Families'],
  });
  const [hotelResults, setHotelResults] = useState<HotelResult[]>([]);
  const [hotelLoading, setHotelLoading] = useState(false);
  const [hotelNote, setHotelNote] = useState('');
  const [hotelLive, setHotelLive] = useState(false);
  const [selectedHotel, setSelectedHotel] = useState<HotelResult | null>(null);
  const [selectedRooms, setSelectedRooms] = useState<{ room: HotelRoomOption; qty: number }[]>([]);

  // Tour & Visa State
  const [tourQuery, setTourQuery] = useState('');
  const [tourCategory, setTourCategory] = useState('all');
  const [selectedTour, setSelectedTour] = useState<TravelPackage | null>(null);
  const [selectedVisaCode, setSelectedVisaCode] = useState('MY');
  const [selectedVisaType, setSelectedVisaType] = useState('');

  // Payment State
  const [paymentBooking, setPaymentBooking] = useState<Booking | undefined>(undefined);
  const [paymentDraft, setPaymentDraft] = useState<Omit<Booking, 'id' | 'createdAt' | 'updatedAt'> | undefined>(undefined);

  const navigate = (
    target: AppRoute,
    opts?: { serviceTab?: 'flight' | 'hotel' | 'tour' | 'visa' | 'giftcard'; profileSection?: ProfileSection },
  ) => {
    setRoute(target);
    if (opts?.serviceTab && (opts.serviceTab === 'flight' || opts.serviceTab === 'hotel' || opts.serviceTab === 'tour')) {
      setHomeServiceTab(opts.serviceTab);
    }
    if (opts?.profileSection) {
      setProfileSection(opts.profileSection);
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const runFlightSearch = async (params: FlightSearchParams) => {
    const allowMultiCity = settings.enableMultiCityFlights !== false;
    const maxExtraLegs = Math.max(1, Math.min(3, (settings.multiCityMaxLegs ?? 4) - 1));
    const effectiveTripType =
      params.tripType === 'multicity' && !allowMultiCity ? 'oneway' : params.tripType;
    const isRoundWay = effectiveTripType === 'roundway';
    const isMultiCity = effectiveTripType === 'multicity';
    const depMs = Date.parse(params.departureDate) || Date.now();
    const validReturn =
      isRoundWay && (!params.returnDate || Date.parse(params.returnDate) <= depMs)
        ? new Date(depMs + 4 * 86400000).toISOString().slice(0, 10)
        : isRoundWay
          ? params.returnDate
          : '';

    let normalizedExtraLegs = params.extraLegs;
    if (isMultiCity) {
      const rawExtras =
        params.extraLegs && params.extraLegs.length > 0
          ? params.extraLegs
          : [
              {
                origin: params.destination.toUpperCase(),
                destination: params.origin.toUpperCase() === 'DXB' ? 'LHR' : 'DXB',
                departureDate: new Date(depMs + 3 * 86400000).toISOString().slice(0, 10),
              },
            ];
      let prevDateMs = depMs;
      normalizedExtraLegs = rawExtras.slice(0, maxExtraLegs).map((leg, idx) => {
        const legMs = Date.parse(leg.departureDate);
        const safeMs = !Number.isNaN(legMs) && legMs >= prevDateMs ? legMs : prevDateMs + (idx === 0 ? 3 : 2) * 86400000;
        prevDateMs = safeMs;
        const oCode = (leg.origin || params.destination).trim().toUpperCase().slice(0, 3);
        let dCode = (leg.destination || params.origin).trim().toUpperCase().slice(0, 3);
        if (dCode === oCode) dCode = oCode === 'DAC' ? 'DXB' : 'DAC';
        return {
          origin: oCode,
          destination: dCode,
          departureDate: new Date(safeMs).toISOString().slice(0, 10),
        };
      });
    }

    const normalizedParams: FlightSearchParams = {
      ...params,
      tripType: effectiveTripType,
      origin: params.origin.trim().toUpperCase().slice(0, 3),
      destination: params.destination.trim().toUpperCase().slice(0, 3),
      returnDate: validReturn,
      extraLegs: isMultiCity ? normalizedExtraLegs : undefined,
    };

    setFlightParams(normalizedParams);
    setRoute('flights');
    setFlightLoading(true);
    setFlightNote('');
    window.scrollTo({ top: 0, behavior: 'smooth' });
    try {
      const qs = new URLSearchParams({
        origin: normalizedParams.origin,
        destination: normalizedParams.destination,
        departureDate: normalizedParams.departureDate,
        adults: String(Math.max(1, normalizedParams.adults + normalizedParams.children)),
        cabinClass: normalizedParams.cabinClass,
        tripType: normalizedParams.tripType,
      });
      if (isRoundWay && normalizedParams.returnDate) {
        qs.set('returnDate', normalizedParams.returnDate);
      }
      if (isMultiCity && normalizedParams.extraLegs) {
        const allLegs = [
          {
            origin: normalizedParams.origin,
            destination: normalizedParams.destination,
            departureDate: normalizedParams.departureDate,
          },
          ...normalizedParams.extraLegs,
        ];
        qs.set('legs', JSON.stringify(allLegs));
      }
      const res = await fetch(`/api/flights/search?${qs.toString()}`);
      const data = await res.json();
      if (!res.ok) {
        setApiFlightResults([]);
        setFlightLive(false);
        setFlightNote(String(data?.error || 'Unable to search flights.'));
      } else {
        setApiFlightResults(Array.isArray(data.results) ? data.results : []);
        setFlightLive(Boolean(data.live));
        setFlightNote('');
      }
    } catch {
      setApiFlightResults([]);
      setFlightNote('Network error searching flights.');
    } finally {
      setFlightLoading(false);
    }
  };

  const runHotelSearch = async (params: HotelSearchParams) => {
    setHotelParams(params);
    setRoute('hotels');
    setHotelLoading(true);
    window.scrollTo({ top: 0, behavior: 'smooth' });
    try {
      const qs = new URLSearchParams({
        city: params.city,
        checkInDate: params.checkInDate,
        checkOutDate: params.checkOutDate,
        adults: String(params.adults),
        rooms: String(params.rooms),
      });
      const res = await fetch(`/api/hotels/search?${qs.toString()}`);
      const data = await res.json();
      setHotelResults(Array.isArray(data.results) ? data.results : []);
      setHotelLive(Boolean(data.live));
      setHotelNote(String(data.note || ''));
    } catch {
      setHotelResults([]);
      setHotelNote('Network error searching hotels.');
    } finally {
      setHotelLoading(false);
    }
  };

  const activeNavTab: 'flight' | 'hotel' | 'tour' | 'visa' | 'giftcard' =
    route === 'visa'
      ? 'visa'
      : route === 'giftcard'
        ? 'giftcard'
        : route === 'hotels' || route === 'hotel_details' || route === 'hotel_checkout'
          ? 'hotel'
          : route === 'tours' || route === 'tour_details'
            ? 'tour'
            : homeServiceTab;

  return (
    <div className="min-h-screen flex flex-col bg-[#F5F7FA] text-slate-900">
      <TopNav
        activeRoute={route}
        activeServiceTab={activeNavTab}
        onNavigate={navigate}
        onOpenChat={() => setChatOpen(true)}
        onOpenAuth={(mode = 'signin') => {
          setAuthMode(mode);
          setAuthModalOpen(true);
        }}
      />

      {settings.maintenanceMode && !isStaffOrAdmin ? (
        <main className="flex-1 flex items-center justify-center p-8">
          <div className="max-w-md rounded-2xl bg-white border border-slate-200 p-8 text-center shadow-sm">
            <h1 className="text-xl font-extrabold text-[#00026E]">Scheduled Maintenance</h1>
            <p className="text-xs text-slate-600 mt-2">
              {settings.companyName} is performing system upgrades. Please check back shortly or contact {settings.supportEmail}.
            </p>
          </div>
        </main>
      ) : (
        <main className="flex-1">
          {route === 'home' && (
            <HomeStorefront
              activeTab={homeServiceTab}
              onTabChange={setHomeServiceTab}
              onSearchFlights={runFlightSearch}
              onSearchHotels={runHotelSearch}
              onSearchTours={(dest, category) => {
                setTourQuery(dest);
                setTourCategory(category || 'all');
                navigate('tours');
              }}
              onSelectTour={(pkg) => {
                setSelectedTour(pkg);
                navigate('tour_details');
              }}
              onSelectVisaCountry={(code, visaType) => {
                setSelectedVisaCode(code);
                setSelectedVisaType(visaType || '');
                navigate('visa');
              }}
              onNavigate={(r) => navigate(r)}
              onOpenAuth={(mode = 'signin') => {
                setAuthMode(mode);
                setAuthModalOpen(true);
              }}
            />
          )}

          {route === 'flights' && (
            <FlightResultsView
              searchParams={flightParams}
              results={flightResults}
              loading={flightLoading}
              dataSourceNote={flightNote}
              isLive={flightLive}
              onReSearch={runFlightSearch}
              onSelectFare={(flight, fare) => {
                setSelectedFlight(flight);
                setSelectedFare(fare);
                navigate('flight_checkout');
              }}
              onOpenAuth={() => {
                setAuthMode('signin');
                setAuthModalOpen(true);
              }}
            />
          )}

          {route === 'flight_checkout' && selectedFlight && selectedFare && (
            <FlightCheckoutView
              flight={selectedFlight}
              fare={selectedFare}
              searchParams={flightParams}
              onBack={() => navigate('flights')}
              onRequireAuth={() => {
                setAuthMode('signin');
                setAuthModalOpen(true);
              }}
              onProceedToPayment={(draft) => {
                setPaymentBooking(undefined);
                setPaymentDraft(draft);
                navigate('payment');
              }}
            />
          )}

          {route === 'hotels' && (
            <HotelResultsView
              searchParams={hotelParams}
              results={hotelResults}
              loading={hotelLoading}
              dataSourceNote={hotelNote}
              isLive={hotelLive}
              onReSearch={runHotelSearch}
              onSelectHotel={(h) => {
                setSelectedHotel(h);
                navigate('hotel_details');
              }}
              onOpenAuth={() => {
                setAuthMode('signin');
                setAuthModalOpen(true);
              }}
            />
          )}

          {route === 'hotel_details' && selectedHotel && (
            <HotelDetailsView
              hotel={selectedHotel}
              searchParams={hotelParams}
              onBack={() => navigate('hotels')}
              onProceedToCheckout={(h, rms) => {
                setSelectedHotel(h);
                setSelectedRooms(rms);
                navigate('hotel_checkout');
              }}
            />
          )}

          {route === 'hotel_checkout' && selectedHotel && (
            <HotelCheckoutView
              hotel={selectedHotel}
              selectedRooms={selectedRooms}
              searchParams={hotelParams}
              onBack={() => navigate('hotel_details')}
              onProceedToPayment={(draft) => {
                setPaymentBooking(undefined);
                setPaymentDraft(draft);
                navigate('payment');
              }}
            />
          )}

          {route === 'tours' && (
            <TourResultsView
              initialQuery={tourQuery}
              initialCategory={tourCategory}
              onSelectTour={(pkg) => {
                setSelectedTour(pkg);
                navigate('tour_details');
              }}
              onOpenAuth={() => {
                setAuthMode('signin');
                setAuthModalOpen(true);
              }}
            />
          )}

          {route === 'tour_details' && selectedTour && (
            <TourDetailsView
              tour={selectedTour}
              onBack={() => navigate('tours')}
              onRequireAuth={() => {
                setAuthMode('signin');
                setAuthModalOpen(true);
              }}
              onProceedToPayment={(draft) => {
                setPaymentBooking(undefined);
                setPaymentDraft(draft);
                navigate('payment');
              }}
            />
          )}

          {route === 'visa' && (
            <VisaView
              initialCountryCode={selectedVisaCode}
              initialVisaType={selectedVisaType}
              onRequireAuth={() => {
                setAuthMode('signin');
                setAuthModalOpen(true);
              }}
            />
          )}

          {route === 'giftcard' && (
            <GiftCardView
              onProceedToPayment={(draft) => {
                setPaymentBooking(undefined);
                setPaymentDraft(draft);
                navigate('payment');
              }}
            />
          )}

          {route === 'payment' && (
            <PaymentGatewayView
              booking={paymentBooking}
              draftBooking={paymentDraft}
              onCancel={() => {
                if (paymentBooking) {
                  navigate('bookings');
                } else if (paymentDraft?.bookingType === 'flight') {
                  navigate('flight_checkout');
                } else if (paymentDraft?.bookingType === 'hotel') {
                  navigate('hotel_checkout');
                } else if (paymentDraft?.bookingType === 'tour' || paymentDraft?.bookingType === 'package') {
                  navigate(selectedTour ? 'tour_details' : 'tours');
                } else if (paymentDraft?.bookingType === 'giftcard') {
                  navigate('giftcard');
                } else {
                  navigate('home');
                }
              }}
              onRequireAuth={() => {
                setAuthMode('signin');
                setAuthModalOpen(true);
              }}
              onDone={() => {
                setPaymentBooking(undefined);
                setPaymentDraft(undefined);
                navigate('bookings');
              }}
            />
          )}

          {route === 'bookings' && (
            <MyTripsPortal
              onOpenAuth={() => {
                setAuthMode('signin');
                setAuthModalOpen(true);
              }}
              onGoToBook={() => navigate('home', { serviceTab: 'flight' })}
              onGoToPayments={() => navigate('payments')}
              onPayBooking={(bk) => {
                setPaymentBooking(bk);
                setPaymentDraft(undefined);
                navigate('payment');
              }}
            />
          )}

          {route === 'payments' && (
            <PaymentHistoryPortal
              onOpenAuth={() => {
                setAuthMode('signin');
                setAuthModalOpen(true);
              }}
              onGoToTrips={() => navigate('bookings')}
              onGoToBook={() => navigate('home', { serviceTab: 'flight' })}
              onPayBooking={(bk) => {
                setPaymentBooking(bk);
                setPaymentDraft(undefined);
                navigate('payment');
              }}
            />
          )}

          {(route === 'profile' || route === 'saved' || route === 'reviews') && (
            <ProfilePortal
              mode={route}
              initialSection={profileSection}
              onOpenAuth={() => {
                setAuthMode('signin');
                setAuthModalOpen(true);
              }}
              onPayBooking={(bk) => {
                setPaymentBooking(bk);
                setPaymentDraft(undefined);
                navigate('payment');
              }}
            />
          )}

          {route === 'staff' && (isStaff ? <StaffPortal /> : <AdminDashboard />)}

          {route === 'manager' && (isManager ? <ManagerPortal /> : <AdminDashboard />)}

          {route === 'admin' && (isAdmin ? <AdminDashboard /> : isManager ? <ManagerPortal /> : isStaff ? <StaffPortal /> : <AdminDashboard />)}
        </main>
      )}

      <Footer onNavigate={navigate} onOpenChat={() => setChatOpen(true)} />

      <AuthModal
        open={authModalOpen}
        initialMode={authMode}
        onClose={() => setAuthModalOpen(false)}
      />

      <SupportChatDrawer
        open={chatOpen}
        onClose={() => setChatOpen(false)}
        onRequireAuth={() => {
          setChatOpen(false);
          setAuthMode('signin');
          setAuthModalOpen(true);
        }}
      />
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <AuthProvider>
        <MTIAppShell />
      </AuthProvider>
    </ErrorBoundary>
  );
}
