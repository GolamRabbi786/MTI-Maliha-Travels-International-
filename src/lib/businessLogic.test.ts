import test from 'node:test';
import assert from 'node:assert/strict';
import {
  calculateBookingPricing,
  calculatePromoDiscount,
  canAccessAdminConsole,
  canAccessManagerPortal,
  canAccessStaffDesk,
  computeAdminMetrics,
  DEFAULT_BUSINESS_SETTINGS,
  filterAndPaginate,
  formatMoneyDisplay,
  formatUserFacingError,
  generateBookingRef,
  getCustomerTicketDisplay,
  isCustomerTicketReady,
  validateBookingInput,
  validateManualFlightInput,
  validatePackageInput,
  validateSettingsInput,
} from './businessLogic.ts';
import {
  buildFallbackFlights,
  buildFallbackHotels,
  combineMultiCityFlightLegs,
  computeNightsBetween,
  mapManualFlightToResult,
  normalizeBookingHotels,
  normalizePricelineFlights,
  STARTER_MANUAL_FLIGHTS,
  STARTER_PROMOTIONS,
} from './travelNormalizers.ts';
import {
  calculateGreatCircleDistanceKm,
  countryCodeToFlag,
  findAirportByCode,
  formatFlightDistance,
  getAirlineLogoPaths,
  getGlobalAirportsCount,
  IATA_AIRLINES,
  IATA_AIRPORTS,
  mergeGlobalAirportRecords,
  resolveAirlineCodeForBooking,
  resolveAirportTerminalAndRoad,
  resolveFlightSegmentDistance,
  searchHotelDestinations,
  searchIataAirlines,
  searchIataAirportsAndAirlines,
} from './iataDirectory.ts';
import {
  buildETicketViewModel,
  buildFlightItineraryMeta,
  parseItineraryMeta,
  toPdfSafeText,
} from './eticketPdf.ts';
import { resolveAirlineOfficialLinks } from './airlineLinks.ts';
import type { Booking, FlightFareOption, FlightResult, TravelPackage, UserProfile } from './types.ts';

test('calculateBookingPricing applies markup, flat service fee, tax, and promo discount accurately', () => {
  const promo = STARTER_PROMOTIONS[0]; // 7% discount, maxDiscount 45
  const result = calculateBookingPricing({
    unitBasePrice: 500,
    bookingType: 'flight',
    travelersCount: 2,
    settings: {
      ...DEFAULT_BUSINESS_SETTINGS,
      flightMarkupPercent: 6.5,
      serviceFeeFlat: 18,
      taxPercent: 5,
    },
    addonsTotal: 10,
    promo,
  });

  // Base: 500 * 2 = 1000
  // Markup: 1000 * 6.5% + 18 + 10 = 65 + 28 = 93
  // Subtotal: 1093; Tax (5%): 54.65; Pre-discount: 1147.65
  // Promo 7% capped at 45 => discountAmount = 45; Total = 1102.65
  assert.equal(result.baseAmount, 1000);
  assert.equal(result.markupAmount, 93);
  assert.equal(result.taxAmount, 54.65);
  assert.equal(result.discountAmount, 45);
  assert.equal(result.totalAmount, 1102.65);

  // Gift card has zero markup and zero tax
  const gift = calculateBookingPricing({
    unitBasePrice: 100,
    bookingType: 'giftcard',
    travelersCount: 1,
    settings: DEFAULT_BUSINESS_SETTINGS,
  });
  assert.equal(gift.markupAmount, 0);
  assert.equal(gift.taxAmount, 0);
  assert.equal(gift.totalAmount, 100);
});

test('calculatePromoDiscount respects minSpend, inactive state, and caps', () => {
  const promo = STARTER_PROMOTIONS[0];
  assert.equal(calculatePromoDiscount(promo, 10), 0); // Below minSpend (20)
  assert.equal(calculatePromoDiscount({ ...promo, active: false }, 200), 0);
  assert.equal(calculatePromoDiscount(promo, 100), 7);
});

test('formatMoneyDisplay converts USD to BDT cleanly and generates MTI INVWE ref', () => {
  assert.equal(formatMoneyDisplay(50, 'BDT', 120, 'USD'), 'BDT 6,000');
  assert.equal(formatMoneyDisplay(50, 'USD', 120, 'USD'), '$50.00');
  assert.match(generateBookingRef(), /^INVWE\d{8}$/);
  assert.equal(DEFAULT_BUSINESS_SETTINGS.companyName, 'Maliha Travels International (MTI)');
  assert.equal(DEFAULT_BUSINESS_SETTINGS.brandShortName, 'MTI');
  assert.equal(DEFAULT_BUSINESS_SETTINGS.enableFlights, true);
  assert.equal(DEFAULT_BUSINESS_SETTINGS.enableHotels, true);
  assert.equal(DEFAULT_BUSINESS_SETTINGS.enableTours, true);
  assert.equal(DEFAULT_BUSINESS_SETTINGS.enableVisa, true);
  assert.equal(DEFAULT_BUSINESS_SETTINGS.enableGiftCards, true);
});

test('filterAndPaginate filters by search and status and returns bounded page slices', () => {
  const rows = [
    { id: '1', name: 'Dubai Flight', status: 'confirmed' },
    { id: '2', name: 'London Hotel', status: 'pending' },
    { id: '3', name: 'Dubai Hotel', status: 'confirmed' },
    { id: '4', name: 'Tokyo Package', status: 'confirmed' },
  ];

  const page1 = filterAndPaginate({
    items: rows,
    search: 'dubai',
    searchFields: (r) => [r.name],
    filterFn: (r) => r.status === 'confirmed',
    page: 1,
    pageSize: 1,
  });

  assert.equal(page1.totalItems, 2);
  assert.equal(page1.totalPages, 2);
  assert.equal(page1.items.length, 1);
  assert.equal(page1.items[0].id, '1');
});

test('computeAdminMetrics excludes cancelled bookings and aggregates tour & giftcard revenue', () => {
  const bookings: Booking[] = [
    {
      id: 'b1',
      bookingRef: 'INVWE20261001',
      userId: 'u1',
      customerName: 'Amina',
      customerEmail: 'amina@example.com',
      bookingType: 'flight',
      title: 'DAC -> DXB',
      destination: 'DXB',
      checkInDate: '2026-12-20',
      travelersCount: 1,
      baseAmount: 500,
      markupAmount: 50,
      taxAmount: 27.5,
      totalAmount: 577.5,
      currency: 'USD',
      provider: 'Priceline Live',
      status: 'confirmed',
      paymentStatus: 'paid',
      createdAt: '2026-12-01',
      updatedAt: '2026-12-01',
    },
    {
      id: 'b2',
      bookingRef: 'INVWE20261002',
      userId: 'u2',
      customerName: 'Karim',
      customerEmail: 'karim@example.com',
      bookingType: 'hotel',
      title: 'Dubai Grand',
      destination: 'Dubai',
      checkInDate: '2026-12-21',
      travelersCount: 2,
      baseAmount: 300,
      markupAmount: 30,
      taxAmount: 16.5,
      totalAmount: 346.5,
      currency: 'USD',
      provider: 'Booking.com Live',
      status: 'cancelled',
      paymentStatus: 'refunded',
      createdAt: '2026-12-01',
      updatedAt: '2026-12-01',
    },
    {
      id: 'b3',
      bookingRef: 'INVWE20261003',
      userId: 'u1',
      customerName: 'Amina',
      customerEmail: 'amina@example.com',
      bookingType: 'tour',
      title: 'Sajek Tour',
      destination: 'Sajek',
      checkInDate: '2026-12-24',
      travelersCount: 2,
      baseAmount: 100,
      markupAmount: 6,
      taxAmount: 5.3,
      totalAmount: 111.3,
      currency: 'USD',
      provider: 'MTI Tours',
      status: 'confirmed',
      paymentStatus: 'paid',
      createdAt: '2026-12-01',
      updatedAt: '2026-12-01',
    },
  ];

  const users: UserProfile[] = [
    { uid: 'u1', email: 'amina@example.com', displayName: 'Amina', role: 'customer', accountStatus: 'active', createdAt: 1, updatedAt: 1 },
    { uid: 'u2', email: 'karim@example.com', displayName: 'Karim', role: 'customer', accountStatus: 'suspended', createdAt: 1, updatedAt: 1 },
  ];

  const packages: TravelPackage[] = [
    { id: 'p1', code: 'DXB-5D', title: 'Dubai Retreat', category: 'corporate_retreat', destination: 'Dubai', durationDays: 5, basePrice: 1200, currency: 'USD', availableSlots: 8, featured: true, active: true, createdBy: 'admin1', createdAt: 1, updatedAt: 1 },
  ];

  const metrics = computeAdminMetrics(bookings, users, packages);
  assert.equal(metrics.totalRevenue, 688.8);
  assert.equal(metrics.paidRevenue, 688.8);
  assert.equal(metrics.revenueByType.tour, 111.3);
  assert.equal(metrics.cancelledCount, 1);
  assert.equal(metrics.activeUsersCount, 1);
  assert.equal(metrics.suspendedUsersCount, 1);
  assert.equal(metrics.activePackagesCount, 1);
});

test('validators reject empty or out-of-range inputs', () => {
  assert.equal(validateBookingInput({ customerName: '', customerEmail: 'bad', checkInDate: '', travelersCount: 0 }).valid, false);
  assert.equal(validatePackageInput({ code: 'A', title: 'X', category: 'hotel_stay', destination: '', durationDays: 0, basePrice: -5, availableSlots: -1 }).valid, false);
  assert.equal(validateSettingsInput({ companyName: '', supportEmail: 'invalid', flightMarkupPercent: 150, hotelMarkupPercent: -1, serviceFeeFlat: -10, taxPercent: 80 }).valid, false);
});

test('travelNormalizers handle Priceline, Booking, BD domestic flights, and Coxs Bazar hotels', () => {
  assert.equal(computeNightsBetween('2026-12-20', '2026-12-24'), 4);

  const flights = normalizePricelineFlights(
    {
      data: {
        listings: [
          {
            id: 'it_1',
            totalPriceWithTaxesAndFees: { total: 612.5, currencyCode: 'USD' },
            slices: [
              {
                durationInMinutes: 360,
                segments: [
                  {
                    flightNumber: 'EK585',
                    marketingAirline: { name: 'Emirates', code: 'EK' },
                    departInfo: { time: '10:00', airport: { code: 'DAC' } },
                    arrivalInfo: { time: '14:00', airport: { code: 'DXB' } },
                  },
                ],
              },
            ],
          },
        ],
      },
    },
    { origin: 'DAC', destination: 'DXB', cabinClass: 'ECO' },
  );
  assert.equal(flights.length, 1);
  assert.equal(flights[0].airline, 'Emirates');
  assert.equal(flights[0].basePrice, 612.5);
  assert.ok((flights[0].fareOptions?.length ?? 0) >= 4);

  const hotels = normalizeBookingHotels(
    {
      data: {
        hotels: [
          {
            property: {
              id: 'h_99',
              name: 'Address Marina',
              propertyClass: 5,
              reviewScore: 9.1,
              reviewCount: 740,
              priceBreakdown: { grossPrice: { value: 900, currency: 'USD' } },
            },
          },
        ],
      },
    },
    { city: 'Dubai', nights: 3 },
  );
  assert.equal(hotels.length, 1);
  assert.equal(hotels[0].pricePerNight, 300);
  assert.ok((hotels[0].rooms?.length ?? 0) >= 3);

  const bdFlights = buildFallbackFlights({ origin: 'DAC', destination: 'CXB', departureDate: '2026-12-20', cabinClass: 'ECO' });
  assert.ok(bdFlights.length >= 6);
  assert.equal(bdFlights[0].airline, 'US-Bangla Airlines');

  const coxHotels = buildFallbackHotels({ city: "Cox's Bazar", checkInDate: '2026-12-20', checkOutDate: '2026-12-23' });
  assert.ok(coxHotels.length >= 6);
  assert.equal(coxHotels[0].name, 'Sayeman Beach Resort');
});

test('secret VIP promos stay hidden from public storefront filters while remaining redeemable at checkout', () => {
  const publicPromos = STARTER_PROMOTIONS.filter((p) => p.active && !p.secret);
  const secretCodes = STARTER_PROMOTIONS.filter((p) => p.secret).map((p) => p.code);

  assert.ok(secretCodes.includes('MTIVIP15'));
  assert.ok(secretCodes.includes('FLYSECRET10'));
  assert.ok(secretCodes.includes('MALIHA20'));
  assert.equal(publicPromos.some((p) => p.code === 'MTIVIP15'), false);

  const vipPromo = STARTER_PROMOTIONS.find((p) => p.code === 'MTIVIP15');
  assert.ok(vipPromo);
  assert.equal(calculatePromoDiscount(vipPromo, 200), 30);
});

test('manual flights support domestic & international validation and map cleanly into search results', () => {
  assert.equal(
    validateManualFlightInput({
      airline: 'US-Bangla Airlines',
      airlineCode: 'BS',
      flightNumber: 'BS-153',
      origin: 'DAC',
      destination: 'DAC',
      departureTime: '08:30',
      arrivalTime: '09:35',
      durationMinutes: 65,
      basePrice: 39,
      availableSeats: 20,
    }).valid,
    false,
  );

  const domestic = STARTER_MANUAL_FLIGHTS.filter((f) => f.flightScope === 'domestic');
  const intl = STARTER_MANUAL_FLIGHTS.filter((f) => f.flightScope === 'international');
  assert.ok(domestic.length >= 3);
  assert.ok(intl.length >= 2);

  const mapped = mapManualFlightToResult(domestic[0], '2026-12-28');
  assert.equal(mapped.provider, 'MTI Direct Fare');
  assert.equal(mapped.flightScope, 'domestic');
  assert.equal(mapped.departureTime, '2026-12-28 08:30');
  assert.equal(mapped.fareOptions?.length, 4);
});

test('IATA directory supports searching airlines, codes, countries, airports, flags, and hotel cities', () => {
  assert.ok(IATA_AIRLINES.length >= 385);
  assert.ok(IATA_AIRPORTS.length >= 180);

  const iataCountries = new Set(IATA_AIRLINES.filter((a) => a.iataMember).map((a) => a.country));
  const airportCountries = new Set(IATA_AIRPORTS.map((ap) => ap.country));
  for (const country of iataCountries) {
    assert.ok(airportCountries.has(country), `Missing IATA airport coverage for ${country}`);
  }

  assert.equal(countryCodeToFlag('BD'), '🇧🇩');
  assert.equal(countryCodeToFlag('AE'), '🇦🇪');
  assert.equal(getAirlineLogoPaths('EK').local, '/assets/airlines/EK.png');

  const ekSearch = searchIataAirportsAndAirlines('EK', 20);
  assert.ok(ekSearch.matchedAirlines.some((a) => a.code === 'EK' && a.name === 'Emirates'));
  assert.ok(ekSearch.airports.some((a) => a.code === 'DXB'));

  const ukSearch = searchIataAirportsAndAirlines('United Kingdom', 20);
  assert.ok(ukSearch.airports.some((a) => a.code === 'LHR'));
  assert.ok(ukSearch.matchedAirlines.some((a) => a.code === 'BA'));

  const trSearch = searchIataAirportsAndAirlines('Turkey', 20);
  assert.ok(trSearch.airports.some((a) => a.code === 'IST'));
  assert.ok(trSearch.matchedAirlines.some((a) => a.code === 'TK'));

  const bimanSearch = searchIataAirlines('Biman', 10);
  assert.equal(bimanSearch[0]?.code, 'BG');
  assert.equal(bimanSearch[0]?.countryCode, 'BD');

  const prefixSearch = searchIataAirlines('176', 5);
  assert.equal(prefixSearch[0]?.code, 'EK');

  const hotelCox = searchHotelDestinations('Cox', 10);
  assert.ok(hotelCox.some((d) => d.city.includes('Cox') && d.countryCode === 'BD'));

  const hotelSwiss = searchHotelDestinations('Switzerland', 10);
  assert.ok(hotelSwiss.some((d) => d.city === 'Zurich'));
});

test('public storefront promotions include visual imagery and default settings include payment methods', () => {
  const publicPromos = STARTER_PROMOTIONS.filter((p) => p.active && !p.secret);
  assert.ok(publicPromos.length >= 6);
  for (const promo of publicPromos) {
    assert.ok(Boolean(promo.imageUrl && promo.imageUrl.length > 0), `Promo ${promo.code} missing imageUrl`);
  }
  assert.ok((DEFAULT_BUSINESS_SETTINGS.enabledPaymentMethods ?? []).includes('bkash'));
  assert.ok((DEFAULT_BUSINESS_SETTINGS.enabledPaymentMethods ?? []).includes('nagad'));
  assert.ok((DEFAULT_BUSINESS_SETTINGS.enabledPaymentMethods ?? []).includes('card'));
  assert.ok(Boolean(DEFAULT_BUSINESS_SETTINGS.paymentGatewayNote));
});

test('roundway flight search and Air Astra SVG emblem map accurately', () => {
  assert.equal(getAirlineLogoPaths('2A').local, '/assets/airlines/2A.svg');

  const oneWay = buildFallbackFlights({
    origin: 'DAC',
    destination: 'CXB',
    departureDate: '2026-12-20',
    tripType: 'oneway',
    cabinClass: 'ECO',
  });
  const roundWay = buildFallbackFlights({
    origin: 'DAC',
    destination: 'CXB',
    departureDate: '2026-12-20',
    returnDate: '2026-12-24',
    tripType: 'roundway',
    cabinClass: 'ECO',
  });

  assert.equal(roundWay.length, oneWay.length);
  assert.equal(roundWay[0].tripType, 'roundway');
  assert.equal(roundWay[0].returnDate, '2026-12-24');
  assert.equal(roundWay[0].returnLeg?.origin, 'CXB');
  assert.equal(roundWay[0].returnLeg?.destination, 'DAC');
  assert.ok(roundWay[0].basePrice > oneWay[0].basePrice);
  assert.ok(roundWay.some((f) => f.airlineCode === '2A' && f.returnLeg));

  const manualRound = mapManualFlightToResult(STARTER_MANUAL_FLIGHTS[0], '2026-12-20', {
    tripType: 'roundway',
    returnDate: '2026-12-24',
  });
  assert.equal(manualRound.tripType, 'roundway');
  assert.equal(manualRound.returnLeg?.origin, 'CXB');
  assert.equal(manualRound.returnLeg?.destination, 'DAC');
  assert.ok(manualRound.returnLeg?.departureTime.startsWith('2026-12-24'));
});

test('international flights expose Direct, 1-Stop, and 2-Stop transit segments, class seat breakdown, and live baggage safely', () => {
  const intlFlights = buildFallbackFlights({
    origin: 'DAC',
    destination: 'LHR',
    departureDate: '2026-12-20',
    returnDate: '2026-12-26',
    tripType: 'roundway',
    cabinClass: 'BUS',
  });

  assert.ok(intlFlights.some((f) => f.stops === 0));
  assert.ok(intlFlights.some((f) => f.stops === 1));
  assert.ok(intlFlights.some((f) => f.stops === 2));

  const twoStop = intlFlights.find((f) => f.stops === 2);
  assert.ok(twoStop);
  assert.equal(twoStop.segments?.length, 3);
  assert.ok((twoStop.segments?.[0].layoverMinutesAfter ?? 0) > 0);
  assert.ok(Boolean(twoStop.segments?.[0].layoverAirportCode));
  assert.ok(Boolean(twoStop.segments?.[0].nextDepartureTime));
  assert.ok(Boolean(twoStop.transitSummary && twoStop.transitSummary.includes('2 Stops')));
  assert.equal(twoStop.returnLeg?.stops, 2);
  assert.equal(twoStop.returnLeg?.segments?.length, 3);

  assert.ok((twoStop.seatBreakdown?.length ?? 0) >= 3);
  assert.ok(twoStop.seatBreakdown?.some((s) => s.cabinCode === 'BUS' && s.availableSeats > 0));
  assert.ok(Boolean(twoStop.baggageSummary?.checked.includes('40kg') || twoStop.baggageSummary?.checked.includes('50kg')));

  // Verify live Priceline 3-segment (2-stop) response with partial baggage does not crash and extracts transit + seats
  const liveMulti = normalizePricelineFlights(
    {
      data: {
        listings: [
          {
            id: 'pl_2stop_1',
            totalPriceWithTaxesAndFees: { total: 785, currencyCode: 'USD' },
            slices: [
              {
                durationInMinutes: 890,
                segments: [
                  {
                    flightNumber: 'GF-251',
                    equipmentName: 'Airbus A321neo',
                    seatCount: 6,
                    bookingClass: 'Y',
                    baggageAllowance: { checked: { weightKg: 35, pieces: 2 }, carryOn: { weightKg: 7, pieces: 1 } },
                    marketingAirline: { name: 'Gulf Air', code: 'GF' },
                    departInfo: { time: '2026-12-20 04:50', terminal: '1', airport: { code: 'DAC', city: 'Dhaka' } },
                    arrivalInfo: { time: '2026-12-20 09:45', terminal: '2', airport: { code: 'BAH', city: 'Bahrain' } },
                  },
                  {
                    flightNumber: 'GF-504',
                    equipmentName: 'Boeing 787-9',
                    seatCount: 5,
                    marketingAirline: { name: 'Gulf Air', code: 'GF' },
                    departInfo: { time: '2026-12-20 11:20', airport: { code: 'BAH', city: 'Bahrain' } },
                    arrivalInfo: { time: '2026-12-20 12:35', airport: { code: 'DXB', city: 'Dubai' } },
                  },
                  {
                    flightNumber: 'GF-007',
                    equipmentName: 'Boeing 787-9',
                    marketingAirline: { name: 'Gulf Air', code: 'GF' },
                    departInfo: { time: '2026-12-20 14:25', airport: { code: 'DXB', city: 'Dubai' } },
                    arrivalInfo: { time: '2026-12-20 18:55', airport: { code: 'LHR', city: 'London' } },
                  },
                ],
              },
            ],
          },
        ],
      },
    },
    { origin: 'DAC', destination: 'LHR', departureDate: '2026-12-20', cabinClass: 'ECO' },
  );

  assert.equal(liveMulti.length, 1);
  assert.equal(liveMulti[0].stops, 2);
  assert.equal(liveMulti[0].segments?.length, 3);
  assert.equal(liveMulti[0].segments?.[0].layoverAirportCode, 'BAH');
  assert.equal(liveMulti[0].segments?.[0].layoverMinutesAfter, 95);
  assert.equal(liveMulti[0].segments?.[0].nextFlightNumber, 'GF-504');
  assert.equal(liveMulti[0].availableSeats, 6);
  assert.equal(liveMulti[0].baggageSummary?.checked, '35kg (2 Pcs)');
  assert.equal(liveMulti[0].baggageSummary?.sourceLabel, 'Live Carrier Baggage Feed');
});

test('GDS booking classes (RBD) include exact seat counts and monotonic per-class prices for one-way, round-way, and live feeds', () => {
  // Turboprop domestic flight (ATR 72-600) => Eco RBDs + W (no widebody Business/First)
  const domFlights = buildFallbackFlights({
    origin: 'DAC',
    destination: 'CXB',
    departureDate: '2026-12-20',
    tripType: 'oneway',
    cabinClass: 'ECO',
  });
  const atrFlight = domFlights.find((f) => (f.aircraft ?? '').toLowerCase().includes('atr'));
  assert.ok(atrFlight);
  assert.ok((atrFlight.gdsClasses?.length ?? 0) >= 6);
  assert.equal(atrFlight.gdsClasses?.some((g) => g.cabinCode === 'FST'), false);
  for (let i = 1; i < (atrFlight.gdsClasses?.length ?? 0); i++) {
    const prev = atrFlight.gdsClasses![i - 1];
    const curr = atrFlight.gdsClasses![i];
    assert.ok(curr.totalPrice >= prev.totalPrice, `Expected monotonic GDS price: ${prev.rbd}=${prev.totalPrice} <= ${curr.rbd}=${curr.totalPrice}`);
    assert.ok(curr.seatsAvailable >= 1);
    assert.ok(curr.fareBasis.includes('OW'));
  }

  // Round-way widebody international flight => Eco + PEC + BUS + FST RBDs with RT fare basis
  const roundIntl = buildFallbackFlights({
    origin: 'DAC',
    destination: 'LHR',
    departureDate: '2026-12-20',
    returnDate: '2026-12-28',
    tripType: 'roundway',
    cabinClass: 'ECO',
  });
  const widebodyRound = roundIntl.find((f) => f.airlineCode === 'EK');
  assert.ok(widebodyRound);
  assert.ok((widebodyRound.gdsClasses?.length ?? 0) >= 12);
  assert.ok(widebodyRound.gdsClasses?.some((g) => g.cabinCode === 'BUS' && g.rbd === 'J'));
  assert.ok(widebodyRound.gdsClasses?.some((g) => g.cabinCode === 'FST' && g.rbd === 'F'));
  assert.ok(widebodyRound.gdsClasses?.every((g) => g.fareBasis.includes('RT')));
  for (let i = 1; i < (widebodyRound.gdsClasses?.length ?? 0); i++) {
    const prev = widebodyRound.gdsClasses![i - 1];
    const curr = widebodyRound.gdsClasses![i];
    assert.ok(curr.totalPrice >= prev.totalPrice, `Expected roundway monotonic GDS price: ${prev.rbd}=${prev.totalPrice} <= ${curr.rbd}=${curr.totalPrice}`);
  }

  // Live Priceline feed with explicit fareFamilies & RBD overrides
  const liveWithRbd = normalizePricelineFlights(
    {
      data: {
        listings: [
          {
            id: 'pl_rbd_1',
            totalPriceWithTaxesAndFees: { total: 520, currencyCode: 'USD' },
            fareFamilies: [
              { bookingClass: 'M', totalPrice: 640, seatsAvailable: 7 },
              { bookingClass: 'D', totalPrice: 1280, seatsAvailable: 3 },
            ],
            slices: [
              {
                durationInMinutes: 390,
                segments: [
                  {
                    flightNumber: 'QR-639',
                    equipmentName: 'Boeing 777-300ER',
                    seatCount: 4,
                    bookingClass: 'Q',
                    marketingAirline: { name: 'Qatar Airways', code: 'QR' },
                    departInfo: { time: '2026-12-20 03:30', airport: { code: 'DAC', city: 'Dhaka' } },
                    arrivalInfo: { time: '2026-12-20 07:00', airport: { code: 'DOH', city: 'Doha' } },
                  },
                ],
              },
            ],
          },
        ],
      },
    },
    { origin: 'DAC', destination: 'DOH', departureDate: '2026-12-20', tripType: 'oneway', cabinClass: 'ECO' },
  );

  assert.equal(liveWithRbd.length, 1);
  const qClass = liveWithRbd[0].gdsClasses?.find((g) => g.rbd === 'Q');
  const mClass = liveWithRbd[0].gdsClasses?.find((g) => g.rbd === 'M');
  const dClass = liveWithRbd[0].gdsClasses?.find((g) => g.rbd === 'D');
  assert.equal(qClass?.totalPrice, 520);
  assert.equal(qClass?.seatsAvailable, 4);
  assert.equal(qClass?.source, 'Priceline Live RBD');
  assert.equal(mClass?.totalPrice, 640);
  assert.equal(mClass?.seatsAvailable, 7);
  assert.equal(dClass?.totalPrice, 1280);
  assert.equal(dClass?.seatsAvailable, 3);

  // Verify lowest-priced GDS class is strictly index 0 and 4 fareOptions carry real RBD/seats/class pricing
  const sortedGds = widebodyRound.gdsClasses!;
  const minGdsPrice = Math.min(...sortedGds.map((g) => g.totalPrice));
  assert.equal(sortedGds[0].totalPrice, minGdsPrice);
  assert.equal(widebodyRound.bookingCode, sortedGds[0].rbd);
  assert.equal(widebodyRound.basePrice, sortedGds[0].totalPrice);

  const fareTiers = widebodyRound.fareOptions!;
  assert.equal(fareTiers.length, 4);
  assert.equal(fareTiers[0].rbd, sortedGds[0].rbd);
  assert.equal(fareTiers[0].totalPrice, sortedGds[0].totalPrice);
  assert.equal(fareTiers[0].seatsAvailable, sortedGds[0].seatsAvailable);
  for (let i = 0; i < fareTiers.length; i++) {
    assert.ok(Boolean(fareTiers[i].rbd), 'Each fare tier must expose an RBD class');
    assert.ok(Boolean(fareTiers[i].fareBasis), 'Each fare tier must expose a fareBasis');
    assert.ok((fareTiers[i].seatsAvailable ?? 0) >= 1, 'Each fare tier must expose remaining seat count');
    if (i > 0) {
      assert.ok(fareTiers[i].totalPrice >= fareTiers[i - 1].totalPrice, 'Select Fare cards must stay sorted lowest first');
    }
  }
});

test('formatUserFacingError converts serialized FirestoreErrorInfo JSON and Firebase codes cleanly', () => {
  const jsonErr = new Error(
    JSON.stringify({
      error: 'Missing or insufficient permissions.',
      operationType: 'create',
      path: 'bookings/bk_123',
    }),
  );
  const friendly = formatUserFacingError(jsonErr);
  assert.equal(friendly.includes('{'), false);
  assert.ok(friendly.toLowerCase().includes('permission'));

  assert.equal(
    formatUserFacingError(new Error('The query requires an index (failed-precondition)')),
    'This query is syncing its index. Please refresh in a moment.',
  );
  assert.equal(formatUserFacingError(null, 'Custom fallback'), 'Custom fallback');
});

test('strict 4-role RBAC matrix separates customer, staff, manager, and admin portals', () => {
  // Customer & guest access: denied everywhere
  assert.equal(canAccessAdminConsole(undefined), false);
  assert.equal(canAccessAdminConsole('customer'), false);
  assert.equal(canAccessManagerPortal('customer'), false);
  assert.equal(canAccessStaffDesk('customer'), false);

  // Staff: Ticketing & Inquiries desk ONLY
  assert.equal(canAccessStaffDesk('staff'), true);
  assert.equal(canAccessManagerPortal('staff'), false);
  assert.equal(canAccessAdminConsole('staff'), false);

  // Manager: Manager Portal + Staff Desk fallback, never Super-Admin Console
  assert.equal(canAccessStaffDesk('manager'), true);
  assert.equal(canAccessManagerPortal('manager'), true);
  assert.equal(canAccessAdminConsole('manager'), false);

  // Admin & verified bootstrap admin: full access
  assert.equal(canAccessStaffDesk('admin'), true);
  assert.equal(canAccessManagerPortal('admin'), true);
  assert.equal(canAccessAdminConsole('admin'), true);
  assert.equal(canAccessAdminConsole('customer', true), true);
});

test('customer ticket readiness masks PNR and ticket numbers until issued or delivered', () => {
  const baseBooking: Booking = {
    id: 'bk_gate_1',
    bookingRef: 'MTI-901234',
    externalRef: 'RES-9012',
    reservationPnr: 'GDS88X',
    airlinePnr: 'BG77Q9',
    ticketNumber: '997-2401199881',
    ticketDeliveryStatus: 'pending',
    userId: 'usr_1',
    customerName: 'Nadia Rahman',
    customerEmail: 'nadia@example.com',
    customerPhone: '+8801711000000',
    bookingType: 'flight',
    title: 'Biman Bangladesh Airlines (BG 347)',
    subtitle: 'BG 347 · Economy',
    origin: 'DAC',
    destination: 'DXB',
    checkInDate: '2026-12-20',
    checkOutDate: '2026-12-27',
    travelersCount: 1,
    baseAmount: 500,
    markupAmount: 25,
    taxAmount: 26,
    discountAmount: 0,
    totalAmount: 551,
    currency: 'USD',
    status: 'confirmed',
    paymentStatus: 'paid',
    provider: 'GDS',
    createdAt: '2026-12-01T10:00:00.000Z',
    updatedAt: '2026-12-01T10:05:00.000Z',
  };

  assert.equal(isCustomerTicketReady(baseBooking), false);
  const masked = getCustomerTicketDisplay(baseBooking);
  assert.equal(masked.ready, false);
  assert.equal(masked.reservationPnr, 'Pending Desk Issuance');
  assert.equal(masked.airlinePnr, 'Pending Desk Issuance');
  assert.equal(masked.ticketNumber, 'Pending Desk Issuance');

  const issuedBooking: Booking = { ...baseBooking, ticketDeliveryStatus: 'issued' };
  assert.equal(isCustomerTicketReady(issuedBooking), true);
  assert.equal(getCustomerTicketDisplay(issuedBooking).reservationPnr, 'GDS88X');

  const deliveredBooking: Booking = { ...baseBooking, ticketDeliveryStatus: 'delivered' };
  const ready = getCustomerTicketDisplay(deliveredBooking);
  assert.equal(ready.ready, true);
  assert.equal(ready.deliveryLabel, 'E-Ticket Delivered');
  assert.equal(ready.airlinePnr, 'BG77Q9');
  assert.equal(ready.ticketNumber, '997-2401199881');
});

test('mergeGlobalAirportRecords hydrates full IATA JSON directory including AAA (Anaa Airport)', () => {
  const beforeCount = getGlobalAirportsCount();
  const afterCount = mergeGlobalAirportRecords([
    {
      iata_code: 'AAA',
      name: 'Anaa Airport',
      municipality: 'Anaa',
      iso_country: 'PF',
      continent: 'OC',
      type: 'medium_airport',
      scheduled_service: 'yes',
    },
    {
      iata_code: 'DAC', // already curated — should not duplicate
      name: 'Duplicate Dhaka',
      municipality: 'Dhaka',
      iso_country: 'BD',
      type: 'large_airport',
    },
    {
      iata_code: 'ZZX', // closed airport — should skip
      name: 'Closed Strip',
      type: 'closed',
    },
  ]);

  assert.ok(afterCount >= beforeCount + 1);
  const aaa = findAirportByCode('AAA');
  assert.ok(aaa);
  assert.equal(aaa?.name, 'Anaa Airport');
  assert.equal(aaa?.countryCode, 'PF');
  assert.equal(findAirportByCode('ZZX'), undefined);

  const searchHit = searchIataAirportsAndAirlines('AAA', 10);
  assert.ok(searchHit.airports.some((ap) => ap.code === 'AAA' && ap.name === 'Anaa Airport'));
});

test('buildETicketViewModel renders both With Price and Without Price modes and honors customer PNR gate', () => {
  const sampleFlights = buildFallbackFlights({
    origin: 'DAC',
    destination: 'DXB',
    departureDate: '2026-12-22',
    cabinClass: 'ECO',
    tripType: 'oneway',
  });
  const flight = sampleFlights[0];
  const fare = flight.fareOptions![0];
  const itineraryMeta = buildFlightItineraryMeta(flight, fare);
  const parsedMeta = parseItineraryMeta(itineraryMeta);
  assert.ok(parsedMeta);
  assert.ok(parsedMeta!.legs.length >= 1);

  const booking: Booking = {
    id: 'bk_pdf_1',
    bookingRef: 'TBBR00515401',
    reservationPnr: 'P9X77M',
    airlinePnr: 'EK491B',
    ticketNumber: '176-5540991201',
    ticketDeliveryStatus: 'pending',
    userId: 'usr_2',
    customerName: 'Tariqul Islam',
    customerEmail: 'tariq@example.com',
    customerPhone: '+8801811000000',
    bookingType: 'flight',
    title: `${flight.airline} (${flight.flightNumber})`,
    subtitle: `${flight.flightNumber} · Economy`,
    origin: 'DAC',
    destination: 'DXB',
    checkInDate: '2026-12-22',
    checkOutDate: '2026-12-22',
    travelersCount: 1,
    baseAmount: 620,
    markupAmount: 28,
    taxAmount: 32,
    discountAmount: 20,
    promoCode: 'MTI20',
    totalAmount: 660,
    currency: 'USD',
    status: 'confirmed',
    paymentStatus: 'paid',
    provider: 'Emirates NDC',
    itineraryMeta,
    createdAt: '2026-12-02T08:00:00.000Z',
    updatedAt: '2026-12-02T08:10:00.000Z',
  };

  // Pending customer download masks PNR & ticket
  const pendingCustomerVm = buildETicketViewModel(booking, DEFAULT_BUSINESS_SETTINGS, { withPrice: false });
  assert.equal(pendingCustomerVm.isReleased, false);
  assert.equal(pendingCustomerVm.fareSummary, null);
  assert.equal(pendingCustomerVm.fileName, 'E-Ticket-TBBR00515401.pdf');
  assert.equal(pendingCustomerVm.metadataCells.find((c) => c.label === 'RESERVATION PNR')?.value, 'Pending issuance');

  // Desk preview forces unmasked + withPrice includes fare breakdown & grand total
  const deskWithPriceVm = buildETicketViewModel(
    { ...booking, ticketDeliveryStatus: 'delivered' },
    DEFAULT_BUSINESS_SETTINGS,
    { withPrice: true, displayCurrency: 'BDT', exchangeRateBdt: 120 },
  );
  assert.equal(deskWithPriceVm.isReleased, true);
  assert.equal(deskWithPriceVm.fileName, 'E-Ticket-TBBR00515401-with-price.pdf');
  assert.ok(deskWithPriceVm.fareSummary);
  assert.ok(deskWithPriceVm.fareSummary!.rows.length >= 4);
  assert.equal(deskWithPriceVm.metadataCells.find((c) => c.label === 'RESERVATION PNR')?.value, 'P9X77M');
  assert.equal(deskWithPriceVm.metadataCells.find((c) => c.label === 'AIRLINE PNR')?.value, 'EK491B');
  assert.equal(deskWithPriceVm.passengers[0].ticketNumber, '176-5540991201');
  assert.ok(deskWithPriceVm.fareSummary!.breakdownLines.length >= 2);
});

test('buildFlightItineraryMeta expands connecting flight segments and preserves layover notes under rules limit', () => {
  const connectingFlight: FlightResult = {
    id: 'flt_conn_1',
    tripType: 'oneway',
    airline: 'Air India',
    airlineCode: 'AI',
    flightNumber: 'AI-2184',
    aircraft: 'Airbus A320neo',
    origin: 'DAC',
    originCity: 'Dhaka',
    originAirport: 'Hazrat Shahjalal Intl Airport',
    destination: 'DXB',
    destinationCity: 'Dubai',
    destinationAirport: 'Dubai Intl Airport',
    departureTime: '2026-11-28 11:45',
    arrivalTime: '2026-11-28 21:55',
    durationMinutes: 610,
    stops: 1,
    cabinClass: 'ECO',
    cabinName: 'Economy',
    basePrice: 335,
    taxAmount: 1,
    currency: 'USD',
    provider: 'Sabre GDS',
    refundable: true,
    segments: [
      {
        flightNumber: 'AI-2184',
        airline: 'Air India',
        airlineCode: 'AI',
        aircraft: 'Airbus A320neo',
        origin: 'DAC',
        originCity: 'Dhaka',
        originAirport: 'Hazrat Shahjalal Intl Airport',
        destination: 'BOM',
        destinationCity: 'Mumbai',
        destinationAirport: 'Chhatrapati Shivaji Maharaj Intl Airport',
        departureTime: '2026-11-28 11:45',
        arrivalTime: '2026-11-28 14:45',
        durationMinutes: 210,
        layoverMinutesAfter: 310,
        layoverCity: 'Mumbai',
      },
      {
        flightNumber: 'AI-983',
        airline: 'Air India',
        airlineCode: 'AI',
        aircraft: 'Boeing 787-9',
        origin: 'BOM',
        originCity: 'Mumbai',
        originAirport: 'Chhatrapati Shivaji Maharaj Intl Airport',
        destination: 'DXB',
        destinationCity: 'Dubai',
        destinationAirport: 'Dubai Intl Airport',
        departureTime: '2026-11-28 19:55',
        arrivalTime: '2026-11-28 21:55',
        durationMinutes: 210,
      },
    ],
  };

  const fare: FlightFareOption = {
    id: 'fare_1',
    tierName: 'Economy',
    rbd: 'Y',
    baseFare: 335,
    taxFare: 1,
    totalPrice: 336,
    carryOn: '7kg',
    checkedBaggage: '30kg',
    refundable: true,
    changeable: true,
    refundPolicyNote: 'Flexible',
  };

  const rawMeta = buildFlightItineraryMeta(connectingFlight, fare);
  assert.ok(rawMeta.length <= 2400);
  const parsed = parseItineraryMeta(rawMeta);
  assert.ok(parsed);
  assert.equal(parsed!.legs.length, 2);
  assert.match(parsed!.legs[0].layoverNote || '', /Change of plane 5h:10m Layover in Mumbai/);

  const booking: Booking = {
    id: 'bk_conn_1',
    bookingRef: 'TBBR00515401',
    reservationPnr: '1B1C80',
    airlinePnr: 'FF6408',
    ticketNumber: '7799368517854',
    ticketDeliveryStatus: 'delivered',
    userId: 'usr_1',
    customerName: 'Mr Kaniz Fatema',
    customerEmail: 'kaniz@example.com',
    bookingType: 'flight',
    title: 'Air India (AI-2184)',
    origin: 'DAC',
    destination: 'DXB',
    checkInDate: '2026-11-28',
    travelersCount: 1,
    baseAmount: 334.75,
    markupAmount: 1,
    taxAmount: 0,
    discountAmount: 10.04,
    totalAmount: 325.71,
    currency: 'USD',
    provider: 'Sabre GDS',
    status: 'confirmed',
    paymentStatus: 'paid',
    itineraryMeta: rawMeta,
    createdAt: '2026-11-21T08:11:00.000Z',
    updatedAt: '2026-11-21T08:11:00.000Z',
  };

  const vm = buildETicketViewModel(booking, DEFAULT_BUSINESS_SETTINGS, { withPrice: true });
  assert.equal(vm.legs.length, 2);
  assert.ok(vm.bannerRouteText.startsWith('DAC-BOM-DXB'));
  assert.equal(vm.summaryRouteText, 'DAC - DXB');
  assert.equal(vm.stopsSummaryText, '1 Stop');
  assert.equal(vm.reminderItems.length, 5);
});

test('buildETicketViewModel preserves full structured passenger passport manifest, bold PNR highlight flags, and untruncated remarks/addons', () => {
  const longRemark =
    'Wheelchair assistance requested at DAC and DXB arrival concourse; passenger requires vegetarian halal meal and adjacent window seating near front cabin.';
  const longAddons = 'Priority Lounge Access + Extra 15kg Checked Baggage + Flexible Date Change';

  const booking: Booking = {
    id: 'bk_manifest_1',
    bookingRef: 'TBBR99887766',
    reservationPnr: 'MTIPNR99',
    airlinePnr: 'EK7788AA',
    ticketNumber: '176-9988776655, 176-9988776656',
    ticketDeliveryStatus: 'delivered',
    userId: 'usr_manifest',
    customerName: 'MR. TARIQUL ISLAM',
    customerEmail: 'tariq@example.com',
    customerPhone: '+8801711000000',
    bookingType: 'flight',
    title: 'Emirates (EK-585)',
    subtitle: 'EK-585 · Economy',
    origin: 'DAC',
    destination: 'DXB',
    checkInDate: '2026-12-25',
    checkOutDate: '2026-12-25',
    travelersCount: 2,
    passengers: [
      {
        title: 'MR.',
        paxType: 'ADULT',
        firstName: 'Tariqul',
        lastName: 'Islam',
        dob: '1991-04-12',
        gender: 'Male',
        nationality: 'Bangladesh',
        passportNumber: 'BD8877665',
        passportExpiry: '2031-08-20',
        passportCountry: 'Bangladesh',
        frequentFlyer: 'EK-449911',
        mealPreference: 'Halal (MOML)',
        seatPreference: 'Window',
      },
      {
        title: 'MISS',
        paxType: 'CHILD',
        firstName: 'Amina',
        lastName: 'Islam',
        dob: '2018-09-03',
        gender: 'Female',
        nationality: 'Bangladesh',
        passportNumber: 'BD4433221',
        passportExpiry: '2029-11-15',
        passportCountry: 'Bangladesh',
      },
    ],
    baseAmount: 980,
    markupAmount: 45,
    taxAmount: 75,
    discountAmount: 25,
    promoCode: 'FAMILY25',
    totalAmount: 1075,
    currency: 'USD',
    provider: 'Emirates NDC',
    addonsSummary: longAddons,
    notes: longRemark,
    status: 'confirmed',
    paymentStatus: 'paid',
    createdAt: '2026-12-05T10:00:00.000Z',
    updatedAt: '2026-12-05T10:15:00.000Z',
  };

  const vm = buildETicketViewModel(booking, DEFAULT_BUSINESS_SETTINGS, { withPrice: true });
  assert.equal(vm.passengers.length, 2);
  assert.equal(vm.passengers[0].name, 'MR. TARIQUL ISLAM');
  assert.equal(vm.passengers[0].type, 'ADULT');
  assert.equal(vm.passengers[0].ticketNumber, '176-9988776655');
  assert.equal(vm.passengers[0].passportNumber, 'BD8877665');
  assert.equal(vm.passengers[0].passportExpiry, '2031-08-20');
  assert.ok(vm.passengers[0].documentSummaryLines.some((l) => l.includes('DOB: 1991-04-12')));
  assert.ok(vm.passengers[0].documentSummaryLines.some((l) => l.includes('Passport / NID: BD8877665')));
  assert.ok(vm.passengers[0].documentSummaryLines.some((l) => l.includes('Freq. Flyer: EK-449911')));

  assert.equal(vm.passengers[1].name, 'MISS AMINA ISLAM');
  assert.equal(vm.passengers[1].type, 'CHILD');
  assert.equal(vm.passengers[1].ticketNumber, '176-9988776656');
  assert.ok(vm.passengers[1].documentSummaryLines.some((l) => l.includes('BD4433221')));

  assert.equal(vm.metadataCells.find((c) => c.label === 'BOOKING REFERENCE')?.highlight, true);
  assert.equal(vm.metadataCells.find((c) => c.label === 'RESERVATION PNR')?.highlight, true);
  assert.equal(vm.metadataCells.find((c) => c.label === 'AIRLINE PNR')?.highlight, true);
  assert.equal(vm.metadataCells.find((c) => c.label === 'PASSENGERS')?.value, '1 Adult, 1 Child');

  assert.equal(vm.notesText, longRemark);
  assert.equal(vm.addonsText, longAddons);
  assert.ok(vm.fareSummary!.breakdownLines.some((b) => b.label.includes(longAddons)));
});

test('toPdfSafeText sanitizes Unicode glyphs for Helvetica PDF rendering and formats addons cleanly', () => {
  const dirty = 'Multi-City 2 Legs (DAC → CXB → DXB) · Passport: A1234568 — Verified “OK” ⇄ Gate';
  const cleaned = toPdfSafeText(dirty);
  assert.equal(
    cleaned,
    'Multi-City 2 Legs (DAC -> CXB -> DXB) | Passport: A1234568 - Verified "OK" <-> Gate',
  );
  assert.equal(/[^\x20-\x7E]/.test(cleaned), false);

  const booking: Booking = {
    id: 'bk_safe_1',
    bookingRef: 'TBBR12345678',
    reservationPnr: 'PNR999',
    airlinePnr: 'AIR999',
    ticketNumber: '779-1234567890',
    ticketDeliveryStatus: 'delivered',
    userId: 'usr_safe',
    customerName: 'Mr Test Traveler',
    customerEmail: 'test@example.com',
    bookingType: 'flight',
    title: 'US-Bangla Airlines (BS-141)',
    origin: 'DAC',
    destination: 'DXB',
    checkInDate: '2026-12-20',
    travelersCount: 1,
    baseAmount: 420,
    markupAmount: 20,
    taxAmount: 30,
    discountAmount: 0,
    totalAmount: 470,
    currency: 'USD',
    provider: 'Sabre GDS',
    addonsSummary: 'smsWeather, travelInsurance',
    notes: 'Multi-City 2 Legs (DAC → CXB → DXB). Passport: A1234568 · Bank Transfer (NPSB/RTGS)',
    status: 'confirmed',
    paymentStatus: 'paid',
    createdAt: '2026-12-08T08:00:00.000Z',
    updatedAt: '2026-12-08T08:00:00.000Z',
  };

  const vm = buildETicketViewModel(booking, DEFAULT_BUSINESS_SETTINGS, { withPrice: true });
  assert.equal(vm.addonsText, 'SMS & Weather Alerts, Travel Insurance');
  assert.equal(
    vm.notesText,
    'Multi-City 2 Legs (DAC -> CXB -> DXB). Passport: A1234568 | Bank Transfer (NPSB/RTGS)',
  );
  assert.equal(/[^\x20-\x7E]/.test(vm.notesText), false);
});

test('resolveAirportTerminalAndRoad honors live terminal first and enriches terminal & airport approach road across search and PDF', () => {
  const liveOverride = resolveAirportTerminalAndRoad({
    airportCode: 'LHR',
    airlineCode: 'BA',
    isDomestic: false,
    liveTerminal: '4',
    liveGate: 'A12',
  });
  assert.match(liveOverride.terminal, /Terminal 4/);
  assert.match(liveOverride.terminal, /Gate A12/);
  assert.ok(liveOverride.road.length > 5);

  const dacDomestic = resolveAirportTerminalAndRoad({
    airportCode: 'DAC',
    airlineCode: 'BG',
    isDomestic: true,
  });
  assert.equal(dacDomestic.terminal, 'Domestic Terminal');
  assert.match(dacDomestic.road, /Airport Rd/);

  const dxbEmirates = resolveAirportTerminalAndRoad({
    airportCode: 'DXB',
    airlineCode: 'EK',
    isDomestic: false,
  });
  assert.match(dxbEmirates.terminal, /Terminal 3/);
  assert.match(dxbEmirates.road, /Airport Rd/);

  const livePricelinePayload = {
    data: {
      listings: [
        {
          id: 'pl_term_test',
          totalPriceWithTaxesAndFees: { total: 540, currencyCode: 'USD' },
          slices: [
            {
              durationInMinutes: 420,
              segments: [
                {
                  marketingAirline: { code: 'EK', name: 'Emirates' },
                  flightNumber: 'EK585',
                  aircraft: 'Boeing 777-300ER',
                  departInfo: {
                    airport: { code: 'DAC', city: 'Dhaka', name: 'Hazrat Shahjalal Intl' },
                    terminal: '2',
                    gate: 'B4',
                    time: { dateTime: '2026-12-28T10:15:00' },
                  },
                  arrivalInfo: {
                    airport: { code: 'DXB', city: 'Dubai', name: 'Dubai Intl' },
                    terminal: '3',
                    time: { dateTime: '2026-12-28T13:55:00' },
                  },
                },
              ],
            },
          ],
        },
      ],
    },
  };

  const normalizedLive = normalizePricelineFlights(livePricelinePayload, {
    origin: 'DAC',
    destination: 'DXB',
    departureDate: '2026-12-28',
    cabinClass: 'ECO',
  });
  assert.equal(normalizedLive.length, 1);
  assert.match(normalizedLive[0].originTerminal || '', /Terminal 2/);
  assert.match(normalizedLive[0].originTerminalRoad || '', /Airport Rd/);
  assert.match(normalizedLive[0].destinationTerminal || '', /Terminal 3/);
  assert.match(normalizedLive[0].destinationTerminalRoad || '', /Airport Rd/);
  assert.ok((normalizedLive[0].routeCorridor || '').includes('DAC'));

  const fallback = buildFallbackFlights({
    origin: 'DAC',
    destination: 'CXB',
    departureDate: '2026-12-28',
    cabinClass: 'ECO',
  });
  assert.ok(fallback.length > 0);
  assert.ok(fallback[0].originTerminal);
  assert.ok(fallback[0].originTerminalRoad);
  assert.ok(fallback[0].destinationTerminal);
  assert.ok(fallback[0].destinationTerminalRoad);

  const fare: FlightFareOption = {
    id: 'fare_term_1',
    tierName: 'Economy Saver',
    cabinCode: 'ECO',
    rbd: 'Y',
    baseFare: 440,
    taxFare: 100,
    totalPrice: 540,
    carryOn: '7 Kg',
    checkedBaggage: '30 Kg',
    refundable: false,
    changeable: true,
    refundPolicyNote: 'Change fee applies',
  };

  const metaRaw = buildFlightItineraryMeta(normalizedLive[0], fare);
  assert.ok(metaRaw.length <= 2400);
  const booking: Booking = {
    id: 'bk_term_1',
    bookingRef: 'TBBR77665544',
    reservationPnr: 'TERM11',
    airlinePnr: 'EKTERM',
    ticketNumber: '176-1122334455',
    ticketDeliveryStatus: 'delivered',
    userId: 'usr_term',
    customerName: 'Ms Nadia Karim',
    customerEmail: 'nadia@example.com',
    bookingType: 'flight',
    title: 'Emirates (EK-585)',
    origin: 'DAC',
    destination: 'DXB',
    checkInDate: '2026-12-28',
    travelersCount: 1,
    baseAmount: 540,
    markupAmount: 20,
    taxAmount: 30,
    discountAmount: 0,
    totalAmount: 590,
    currency: 'USD',
    provider: 'Sabre GDS',
    itineraryMeta: metaRaw,
    status: 'confirmed',
    paymentStatus: 'paid',
    createdAt: '2026-12-08T08:00:00.000Z',
    updatedAt: '2026-12-08T08:00:00.000Z',
  };

  const vm = buildETicketViewModel(booking, DEFAULT_BUSINESS_SETTINGS, { withPrice: true });
  assert.match(vm.legs[0].originTerminal || '', /Terminal 2/);
  assert.match(vm.legs[0].originTerminalRoad || '', /Airport Rd/);
  assert.match(vm.legs[0].destinationTerminal || '', /Terminal 3/);
  assert.match(vm.legs[0].destinationTerminalRoad || '', /Airport Rd/);
  assert.match(vm.terminalRouteCorridor, /DAC \(Terminal 2.*\) -> DXB \(Terminal 3\)/);
});

test('resolveAirlineCodeForBooking guarantees real IATA carrier codes even without itineraryMeta or with ICAO/generic subtitles', () => {
  assert.equal(
    resolveAirlineCodeForBooking({
      title: 'Emirates (DAC -> DXB)',
      subtitle: 'Economy Class · 30kg',
    }),
    'EK',
  );
  assert.equal(resolveAirlineCodeForBooking({ airlineCode: 'UAE' }), 'EK');
  assert.equal(resolveAirlineCodeForBooking({ airlineCode: 'GL', flightNumber: '2A-451' }), '2A');
  assert.equal(resolveAirlineCodeForBooking({ airlineName: 'Himalaya Airlines' }), 'H9');
  assert.equal(resolveAirlineCodeForBooking({ airlineName: 'Druk Air Royal Bhutan' }), 'KB');
  assert.equal(resolveAirlineCodeForBooking({ title: 'IndiGo (6E-1852)' }), '6E');

  const bookingNoMeta: Booking = {
    id: 'bk_nometa_ek',
    bookingRef: 'TBBR55443322',
    reservationPnr: 'NO_META_1',
    airlinePnr: 'EK9988',
    ticketNumber: '176-5544332211',
    ticketDeliveryStatus: 'delivered',
    userId: 'usr_nometa',
    customerName: 'Mr Rafiqul Alam',
    customerEmail: 'rafiq@example.com',
    bookingType: 'flight',
    title: 'Emirates (DAC -> DXB)',
    subtitle: 'Economy Class · 30kg',
    origin: 'DAC',
    destination: 'DXB',
    checkInDate: '2026-12-30',
    travelersCount: 1,
    baseAmount: 510,
    markupAmount: 20,
    taxAmount: 30,
    discountAmount: 0,
    totalAmount: 560,
    currency: 'USD',
    provider: 'MTI Admin Desk',
    status: 'confirmed',
    paymentStatus: 'paid',
    createdAt: '2026-12-08T08:30:00.000Z',
    updatedAt: '2026-12-08T08:30:00.000Z',
  };

  const vm = buildETicketViewModel(bookingNoMeta, DEFAULT_BUSINESS_SETTINGS, { withPrice: true });
  assert.equal(vm.legs[0].airlineCode, 'EK');
  assert.equal(vm.legs[0].airline, 'Emirates');
});

test('route and segment flight distance resolver extracts live distance, computes Haversine coordinates, and hydrates search + PDF itinerary', () => {
  // 1. Live distance priority & formatting
  const liveDist = resolveFlightSegmentDistance({
    origin: 'DAC',
    destination: 'DXB',
    durationMinutes: 330,
    liveDistanceKm: 3545,
  });
  assert.equal(liveDist.distanceKm, 3545);
  assert.equal(liveDist.distanceMiles, 2203);
  assert.equal(formatFlightDistance(liveDist.distanceKm), '3,545 km (2,203 mi)');
  assert.equal(formatFlightDistance(liveDist.distanceKm, true), '3,545 km');

  // 2. Airport directory coordinates great-circle calculation (DAC <-> DXB ~ 3540-3555 km, DAC <-> CXB ~ 295-315 km)
  const dacDxb = resolveFlightSegmentDistance({ origin: 'DAC', destination: 'DXB' });
  assert.ok(dacDxb.distanceKm >= 3520 && dacDxb.distanceKm <= 3570);
  const dacCxb = resolveFlightSegmentDistance({ origin: 'DAC', destination: 'CXB' });
  assert.ok(dacCxb.distanceKm >= 295 && dacCxb.distanceKm <= 325);
  assert.ok(calculateGreatCircleDistanceKm(23.8433, 90.3978, 25.2532, 55.3657) > 3500);

  // 3. Live Priceline payload with segment distance & coordinates
  const liveConnecting = normalizePricelineFlights(
    {
      data: {
        listings: [
          {
            id: 'pl_dist_1',
            totalPriceWithTaxesAndFees: { total: 465, currencyCode: 'USD' },
            slices: [
              {
                durationInMinutes: 590,
                segments: [
                  {
                    marketingAirline: { code: 'QR', name: 'Qatar Airways' },
                    flightNumber: 'QR-641',
                    distanceInMiles: 2436,
                    durationInMinutes: 315,
                    departInfo: { time: '2026-12-29 14:20', airport: { code: 'DAC', city: 'Dhaka', lat: 23.8433, lon: 90.3978 } },
                    arrivalInfo: { time: '2026-12-29 17:35', airport: { code: 'DOH', city: 'Doha', lat: 25.2731, lon: 51.6081 } },
                  },
                  {
                    marketingAirline: { code: 'QR', name: 'Qatar Airways' },
                    flightNumber: 'QR-1014',
                    durationInMinutes: 80,
                    departInfo: { time: '2026-12-29 19:50', airport: { code: 'DOH', city: 'Doha', latitude: 25.2731, longitude: 51.6081 } },
                    arrivalInfo: { time: '2026-12-29 22:10', airport: { code: 'DXB', city: 'Dubai', latitude: 25.2532, longitude: 55.3657 } },
                  },
                ],
              },
            ],
          },
        ],
      },
    },
    { origin: 'DAC', destination: 'DXB', departureDate: '2026-12-29', cabinClass: 'ECO' },
  );

  assert.equal(liveConnecting.length, 1);
  assert.equal(liveConnecting[0].segments?.length, 2);
  assert.equal(liveConnecting[0].segments?.[0].distanceMiles, 2436);
  assert.ok((liveConnecting[0].segments?.[1].distanceKm ?? 0) >= 360 && (liveConnecting[0].segments?.[1].distanceKm ?? 0) <= 400);
  assert.ok((liveConnecting[0].distanceKm ?? 0) > 4200);

  // 4. Multi-city combination + E-Ticket PDF metadata & ViewModel total distance
  const leg1Pool = buildFallbackFlights({
    origin: 'DAC',
    destination: 'CXB',
    departureDate: '2026-12-28',
    cabinClass: 'ECO',
  });
  const leg2Pool = buildFallbackFlights({
    origin: 'DAC',
    destination: 'DXB',
    departureDate: '2026-12-30',
    cabinClass: 'ECO',
  });
  assert.ok((leg1Pool[0].distanceKm ?? 0) > 290);
  const manualRes = mapManualFlightToResult(STARTER_MANUAL_FLIGHTS[0], '2026-12-28', { tripType: 'roundway' });
  assert.ok((manualRes.distanceKm ?? 0) > 200);
  assert.ok((manualRes.returnLeg?.distanceKm ?? 0) > 200);

  const mcCombined = combineMultiCityFlightLegs({
    legResultsMatrix: [leg1Pool, leg2Pool],
    legs: [
      { origin: 'DAC', destination: 'CXB', departureDate: '2026-12-28' },
      { origin: 'DAC', destination: 'DXB', departureDate: '2026-12-30' },
    ],
    cabinClass: 'ECO',
  });
  assert.ok(mcCombined.length > 0);
  assert.ok((mcCombined[0].distanceKm ?? 0) >= 3800);

  const metaRaw = buildFlightItineraryMeta(liveConnecting[0], liveConnecting[0].fareOptions![0]);
  assert.ok(metaRaw.length <= 2400);
  const vm = buildETicketViewModel(
    {
      id: 'bk_dist_1',
      bookingRef: 'TBBR88990011',
      reservationPnr: 'DIST99',
      airlinePnr: 'QRDIST',
      ticketNumber: '157-8899001122',
      ticketDeliveryStatus: 'delivered',
      userId: 'usr_dist',
      customerName: 'Mr Hasanuzzaman',
      customerEmail: 'hasan@example.com',
      bookingType: 'flight',
      title: 'Qatar Airways (QR-641)',
      origin: 'DAC',
      destination: 'DXB',
      checkInDate: '2026-12-29',
      travelersCount: 1,
      baseAmount: 465,
      markupAmount: 20,
      taxAmount: 30,
      discountAmount: 0,
      totalAmount: 515,
      currency: 'USD',
      provider: 'Priceline Live',
      itineraryMeta: metaRaw,
      status: 'confirmed',
      paymentStatus: 'paid',
      createdAt: '2026-12-08T09:00:00.000Z',
      updatedAt: '2026-12-08T09:00:00.000Z',
    },
    DEFAULT_BUSINESS_SETTINGS,
    { withPrice: true },
  );
  assert.equal(vm.legs.length, 2);
  assert.ok((vm.legs[0].distanceKm ?? 0) > 3800);
  assert.ok((vm.legs[1].distanceKm ?? 0) >= 360);
  assert.ok(vm.totalDistanceKm > 4200);
  assert.match(vm.totalDistanceText, /km \(\d[\d,]* mi\)/);
});

test('resolveAirlineOfficialLinks resolves carrier-specific PNR & e-ticket links and respects custom overrides', () => {
  const bgLinks = resolveAirlineOfficialLinks({
    title: 'Biman Bangladesh Airlines (BG-147)',
    airlinePnr: 'BG77Q9',
    ticketNumber: '997-2401199881',
  });
  assert.equal(bgLinks.airlineCode, 'BG');
  assert.equal(bgLinks.airlineName, 'Biman Bangladesh Airlines');
  assert.match(bgLinks.manageBookingUrl, /biman-airlines\.com/i);
  assert.match(bgLinks.ticketReceiptUrl, /biman-airlines\.com/i);
  assert.equal(bgLinks.isCustomManageUrl, false);
  assert.equal(bgLinks.isCustomTicketUrl, false);

  const customEk = resolveAirlineOfficialLinks({
    title: 'Emirates (EK-585)',
    airlineManageUrl: 'https://www.emirates.com/custom-pnr-check?ref=EK99AA',
    airlineTicketUrl: 'https://www.emirates.com/custom-ticket-pdf?tkt=1761234567890',
  });
  assert.equal(customEk.airlineCode, 'EK');
  assert.equal(customEk.isCustomManageUrl, true);
  assert.equal(customEk.isCustomTicketUrl, true);
  assert.equal(customEk.manageBookingUrl, 'https://www.emirates.com/custom-pnr-check?ref=EK99AA');
  assert.equal(customEk.ticketReceiptUrl, 'https://www.emirates.com/custom-ticket-pdf?tkt=1761234567890');
  assert.ok((DEFAULT_BUSINESS_SETTINGS.enabledCardNetworks ?? []).includes('other'));
});

test('payment ledger summary and brand helpers resolve channels, refs, and totals accurately', async () => {
  const { resolvePaymentBrandKey, extractPaymentTransactionRef, computePaymentLedgerSummary } = await import('./businessLogic.ts');

  assert.equal(resolvePaymentBrandKey('Card (Mastercard)'), 'mastercard');
  assert.equal(resolvePaymentBrandKey('Card (American Express)'), 'amex');
  assert.equal(resolvePaymentBrandKey('Card (DBBL Nexus)'), 'nexus');
  assert.equal(resolvePaymentBrandKey('bKash'), 'bkash');
  assert.equal(resolvePaymentBrandKey('Credit Card EMI (VISA · 12m)'), 'emi');
  assert.equal(resolvePaymentBrandKey('Card (UnionPay)'), 'other');

  assert.equal(
    extractPaymentTransactionRef('bKash (Wallet 01711000000 · TrxID BK9922AA)'),
    'TrxID BK9922AA',
  );
  assert.equal(
    extractPaymentTransactionRef('Card (VISA): VISA ending 4242'),
    'Card •••• 4242',
  );
  assert.equal(
    extractPaymentTransactionRef('BRAC Bank Ref: UTR990011 (2026-12-08)'),
    'Ref UTR990011',
  );

  const sample: Booking[] = [
    {
      id: 'p1',
      bookingRef: 'INVWE10000001',
      userId: 'u1',
      customerName: 'Amina',
      customerEmail: 'a@example.com',
      bookingType: 'flight',
      title: 'Emirates DAC-DXB',
      destination: 'DXB',
      checkInDate: '2026-12-20',
      travelersCount: 1,
      baseAmount: 450,
      markupAmount: 20,
      taxAmount: 25,
      discountAmount: 15,
      totalAmount: 480,
      currency: 'USD',
      provider: 'Emirates',
      paymentMethod: 'Card (Mastercard)',
      status: 'confirmed',
      paymentStatus: 'paid',
      createdAt: '2026-12-01',
      updatedAt: '2026-12-01',
    },
    {
      id: 'p2',
      bookingRef: 'INVWE10000002',
      userId: 'u1',
      customerName: 'Amina',
      customerEmail: 'a@example.com',
      bookingType: 'hotel',
      title: 'Cox Resort',
      destination: "Cox's Bazar",
      checkInDate: '2026-12-24',
      travelersCount: 2,
      baseAmount: 200,
      markupAmount: 10,
      taxAmount: 10,
      discountAmount: 10,
      totalAmount: 210,
      currency: 'USD',
      provider: 'Booking.com',
      paymentMethod: 'bKash',
      status: 'pending',
      paymentStatus: 'unpaid',
      createdAt: '2026-12-02',
      updatedAt: '2026-12-02',
    },
    {
      id: 'p3',
      bookingRef: 'INVWE10000003',
      userId: 'u1',
      customerName: 'Amina',
      customerEmail: 'a@example.com',
      bookingType: 'tour',
      title: 'Sundarbans Tour',
      destination: 'Khulna',
      checkInDate: '2026-12-28',
      travelersCount: 1,
      baseAmount: 100,
      markupAmount: 5,
      taxAmount: 5,
      discountAmount: 0,
      totalAmount: 110,
      currency: 'USD',
      provider: 'MTI Tours',
      paymentMethod: 'Nagad',
      status: 'cancelled',
      paymentStatus: 'refunded',
      createdAt: '2026-12-03',
      updatedAt: '2026-12-03',
    },
  ];

  const ledger = computePaymentLedgerSummary(sample);
  assert.equal(ledger.totalTransactions, 3);
  assert.equal(ledger.paidRevenue, 480);
  assert.equal(ledger.unpaidDue, 210);
  assert.equal(ledger.refundedAmount, 110);
  assert.equal(ledger.totalDiscountsSaved, 25);
  assert.equal(ledger.paidCount, 1);
  assert.equal(ledger.unpaidCount, 1);
  assert.equal(ledger.refundedCount, 1);
  assert.equal(ledger.channelBreakdown[0]?.channel, 'Cards');
  assert.equal(ledger.channelBreakdown[0]?.amount, 480);
});
