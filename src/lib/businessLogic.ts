import type {
  Booking,
  BookingType,
  BusinessSettings,
  PackageCategory,
  Promotion,
  TravelPackage,
  UserProfile,
} from './types.ts';

export const DEFAULT_BUSINESS_SETTINGS: BusinessSettings = {
  id: 'global',
  companyName: 'Maliha Travels International (MTI)',
  brandShortName: 'MTI',
  supportEmail: 'info@malihatravels.com',
  supportPhone: '+88 09678 332211',
  whatsappNumber: '+880 1711-000000',
  bankAccountInfo:
    'BRAC Bank PLC — Maliha Travels International (MTI) · Banani Branch · A/C: 1501203948120001 · Routing: 060260434 · SWIFT: BRAKBDDH\nEastern Bank PLC — Maliha Travels International (MTI) · Gulshan Branch · A/C: 1041070441298 · Routing: 095261724 · SWIFT: EBLDBDDH',
  officeAddress1: 'Banani Experience Center: Sheltech Ayaan, House 58, Road 6 & 11, Block C, Banani, Dhaka',
  officeAddress2: 'Motijheel Experience Center: Showroom C, Rupayan Red Crescent Tower, 86/87 Motijheel C/A, Dhaka-1000',
  officeAddress3: 'Chattogram Experience Center: 1952 Rise Tower, Golpahar Circle, Mehedibag, Chattogram',
  heroHeadline: 'Find Flights, Hotels, Tours & Visa Worldwide',
  heroSubtitle: 'Live global airfare, verified hotel inventory, curated holiday packages, and end-to-end visa assistance with Maliha Travels International.',
  storyTag: 'MTI Stories',
  storyTitle: 'Season of Travel',
  storySubtitle: 'Real traveler diaries, executive itineraries, and curated escapes crafted by Maliha Travels International.',
  enableFlights: true,
  enableHotels: true,
  enableTours: true,
  enableVisa: true,
  enableGiftCards: true,
  enabledPaymentMethods: ['card', 'bkash', 'nagad', 'upay', 'rocket', 'tap', 'npsb', 'netbanking', 'emi'],
  paymentGatewayNote: '256-bit SSL encrypted checkout. Instant e-ticket & voucher confirmation across Bangladesh and global gateways.',
  defaultCurrency: 'BDT',
  exchangeRateBdt: 120,
  flightMarkupPercent: 4.5,
  hotelMarkupPercent: 6.0,
  serviceFeeFlat: 2,
  taxPercent: 5.0,
  announcementBanner: '',
  maintenanceMode: false,
  allowNewRegistrations: true,
  updatedBy: 'system',
  updatedAt: new Date().toISOString(),
};

export interface PricingBreakdown {
  baseAmount: number;
  markupAmount: number;
  taxAmount: number;
  discountAmount: number;
  totalAmount: number;
}

function roundMoney(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

export function calculatePromoDiscount(promo: Promotion | null | undefined, subtotal: number): number {
  if (!promo || !promo.active || subtotal <= 0) return 0;
  if (promo.minSpend && subtotal < promo.minSpend) return 0;
  let discount = 0;
  if (promo.discountType === 'percent') {
    discount = subtotal * (Math.max(0, Math.min(100, promo.discountValue)) / 100);
  } else {
    discount = Math.max(0, promo.discountValue);
  }
  if (promo.maxDiscount && promo.maxDiscount > 0) {
    discount = Math.min(discount, promo.maxDiscount);
  }
  return roundMoney(Math.min(subtotal, discount));
}

export function calculateBookingPricing(params: {
  unitBasePrice: number;
  bookingType: BookingType;
  travelersCount: number;
  settings: BusinessSettings;
  addonsTotal?: number;
  promo?: Promotion | null;
}): PricingBreakdown {
  const travelers = Math.max(1, Math.min(20, Math.floor(params.travelersCount || 1)));
  const unitPrice = Math.max(0, Number(params.unitBasePrice) || 0);
  const multiplier = params.bookingType === 'hotel' || params.bookingType === 'giftcard' ? 1 : travelers;
  const baseAmount = roundMoney(unitPrice * multiplier);

  const markupRate =
    params.bookingType === 'flight'
      ? params.settings.flightMarkupPercent
      : params.bookingType === 'giftcard'
        ? 0
        : params.settings.hotelMarkupPercent;

  const serviceFee = params.bookingType === 'giftcard' ? 0 : Math.max(0, params.settings.serviceFeeFlat);
  const markupAmount = roundMoney(
    baseAmount * (Math.max(0, markupRate) / 100) + serviceFee + Math.max(0, params.addonsTotal ?? 0),
  );
  const subtotal = baseAmount + markupAmount;
  const taxRate = params.bookingType === 'giftcard' ? 0 : Math.max(0, params.settings.taxPercent);
  const taxAmount = roundMoney(subtotal * (taxRate / 100));
  const preDiscount = subtotal + taxAmount;
  const discountAmount = calculatePromoDiscount(params.promo, preDiscount);
  const totalAmount = roundMoney(Math.max(0, preDiscount - discountAmount));

  return {
    baseAmount,
    markupAmount,
    taxAmount,
    discountAmount,
    totalAmount,
  };
}

export interface PaginationInput<T> {
  items: T[];
  search?: string;
  searchFields?: (item: T) => string[];
  filterFn?: (item: T) => boolean;
  sortFn?: (a: T, b: T) => number;
  page?: number;
  pageSize?: number;
}

export interface PaginationResult<T> {
  items: T[];
  totalItems: number;
  totalPages: number;
  currentPage: number;
}

export function filterAndPaginate<T>(input: PaginationInput<T>): PaginationResult<T> {
  const queryText = (input.search ?? '').trim().toLowerCase();
  let filtered = input.items.slice();

  if (input.filterFn) {
    filtered = filtered.filter(input.filterFn);
  }

  if (queryText && input.searchFields) {
    filtered = filtered.filter((item) =>
      input
        .searchFields!(item)
        .some((val) => (val ?? '').toLowerCase().includes(queryText)),
    );
  }

  if (input.sortFn) {
    filtered.sort(input.sortFn);
  }

  const pageSize = Math.max(1, Math.floor(input.pageSize ?? 8));
  const totalItems = filtered.length;
  const totalPages = Math.max(1, Math.ceil(totalItems / pageSize));
  const currentPage = Math.min(Math.max(1, Math.floor(input.page ?? 1)), totalPages);
  const start = (currentPage - 1) * pageSize;

  return {
    items: filtered.slice(start, start + pageSize),
    totalItems,
    totalPages,
    currentPage,
  };
}

export interface AdminMetrics {
  totalRevenue: number;
  paidRevenue: number;
  markupRevenue: number;
  totalBookings: number;
  pendingCount: number;
  confirmedCount: number;
  cancelledCount: number;
  activeUsersCount: number;
  suspendedUsersCount: number;
  activePackagesCount: number;
  avgBookingValue: number;
  revenueByType: {
    flight: number;
    hotel: number;
    package: number;
    tour: number;
    giftcard: number;
  };
}

export function computeAdminMetrics(
  bookings: Booking[],
  users: UserProfile[],
  packages: TravelPackage[],
): AdminMetrics {
  let totalRevenue = 0;
  let paidRevenue = 0;
  let markupRevenue = 0;
  let pendingCount = 0;
  let confirmedCount = 0;
  let cancelledCount = 0;
  const revenueByType = { flight: 0, hotel: 0, package: 0, tour: 0, giftcard: 0 };

  for (const b of bookings) {
    if (b.status === 'cancelled') {
      cancelledCount += 1;
      continue;
    }
    if (b.status === 'pending') pendingCount += 1;
    if (b.status === 'confirmed' || b.status === 'checked_in' || b.status === 'completed') {
      confirmedCount += 1;
    }
    totalRevenue += b.totalAmount || 0;
    markupRevenue += b.markupAmount || 0;
    if (b.paymentStatus === 'paid') {
      paidRevenue += b.totalAmount || 0;
    }
    const key = b.bookingType in revenueByType ? b.bookingType : 'package';
    revenueByType[key] += b.totalAmount || 0;
  }

  const nonCancelled = bookings.length - cancelledCount;
  const activeUsersCount = users.filter((u) => u.accountStatus === 'active').length;
  const suspendedUsersCount = users.filter((u) => u.accountStatus === 'suspended').length;
  const activePackagesCount = packages.filter((p) => p.active).length;

  return {
    totalRevenue: roundMoney(totalRevenue),
    paidRevenue: roundMoney(paidRevenue),
    markupRevenue: roundMoney(markupRevenue),
    totalBookings: bookings.length,
    pendingCount,
    confirmedCount,
    cancelledCount,
    activeUsersCount,
    suspendedUsersCount,
    activePackagesCount,
    avgBookingValue: nonCancelled > 0 ? roundMoney(totalRevenue / nonCancelled) : 0,
    revenueByType: {
      flight: roundMoney(revenueByType.flight),
      hotel: roundMoney(revenueByType.hotel),
      package: roundMoney(revenueByType.package),
      tour: roundMoney(revenueByType.tour),
      giftcard: roundMoney(revenueByType.giftcard),
    },
  };
}

export function validateBookingInput(input: {
  customerName: string;
  customerEmail: string;
  checkInDate: string;
  travelersCount: number;
}): { valid: boolean; errors: string[] } {
  const errors: string[] = [];
  if (!input.customerName || input.customerName.trim().length < 2) {
    errors.push('Traveler full name is required (at least 2 characters).');
  }
  if (!input.customerEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(input.customerEmail.trim())) {
    errors.push('A valid traveler email address is required.');
  }
  if (!input.checkInDate || input.checkInDate.trim().length < 4) {
    errors.push('Check-in or departure date is required.');
  }
  if (!Number.isInteger(input.travelersCount) || input.travelersCount < 1 || input.travelersCount > 20) {
    errors.push('Travelers count must be between 1 and 20.');
  }
  return { valid: errors.length === 0, errors };
}

export function validatePackageInput(input: {
  code: string;
  title: string;
  category: PackageCategory;
  destination: string;
  durationDays: number;
  basePrice: number;
  availableSlots: number;
}): { valid: boolean; errors: string[] } {
  const errors: string[] = [];
  if (!input.code || input.code.trim().length < 2 || input.code.trim().length > 32) {
    errors.push('Package code must be 2 to 32 characters.');
  }
  if (!input.title || input.title.trim().length < 2 || input.title.trim().length > 160) {
    errors.push('Package title must be 2 to 160 characters.');
  }
  if (!input.destination || input.destination.trim().length < 2) {
    errors.push('Destination is required.');
  }
  if (!Number.isFinite(input.durationDays) || input.durationDays < 1 || input.durationDays > 90) {
    errors.push('Duration must be between 1 and 90 days.');
  }
  if (!Number.isFinite(input.basePrice) || input.basePrice < 0 || input.basePrice > 1000000) {
    errors.push('Base price must be between 0 and 1,000,000.');
  }
  if (!Number.isFinite(input.availableSlots) || input.availableSlots < 0 || input.availableSlots > 10000) {
    errors.push('Available slots must be between 0 and 10,000.');
  }
  return { valid: errors.length === 0, errors };
}

export function validateManualFlightInput(input: {
  airline: string;
  airlineCode: string;
  flightNumber: string;
  origin: string;
  destination: string;
  departureTime: string;
  arrivalTime: string;
  durationMinutes: number;
  basePrice: number;
  availableSeats: number;
}): { valid: boolean; errors: string[] } {
  const errors: string[] = [];
  if (!input.airline || input.airline.trim().length < 2) {
    errors.push('Airline name is required.');
  }
  if (!input.airlineCode || input.airlineCode.trim().length < 2 || input.airlineCode.trim().length > 4) {
    errors.push('Airline IATA code must be 2 to 4 characters.');
  }
  if (!input.flightNumber || input.flightNumber.trim().length < 2) {
    errors.push('Flight number is required.');
  }
  if (!input.origin || input.origin.trim().length !== 3 || !input.destination || input.destination.trim().length !== 3) {
    errors.push('Origin and Destination must be valid 3-letter airport IATA codes.');
  }
  if (input.origin.trim().toUpperCase() === input.destination.trim().toUpperCase()) {
    errors.push('Origin and Destination airports must differ.');
  }
  if (!input.departureTime.trim() || !input.arrivalTime.trim()) {
    errors.push('Departure and Arrival times are required.');
  }
  if (!Number.isFinite(input.durationMinutes) || input.durationMinutes < 20 || input.durationMinutes > 2400) {
    errors.push('Flight duration must be between 20 and 2,400 minutes.');
  }
  if (!Number.isFinite(input.basePrice) || input.basePrice < 5 || input.basePrice > 100000) {
    errors.push('Base fare must be between 5 and 100,000 USD.');
  }
  if (!Number.isFinite(input.availableSeats) || input.availableSeats < 0 || input.availableSeats > 600) {
    errors.push('Available seats must be between 0 and 600.');
  }
  return { valid: errors.length === 0, errors };
}

export function validateSettingsInput(input: {
  companyName: string;
  supportEmail: string;
  flightMarkupPercent: number;
  hotelMarkupPercent: number;
  serviceFeeFlat: number;
  taxPercent: number;
}): { valid: boolean; errors: string[] } {
  const errors: string[] = [];
  if (!input.companyName || input.companyName.trim().length < 2) {
    errors.push('Company name is required.');
  }
  if (!input.supportEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(input.supportEmail.trim())) {
    errors.push('Support email must be valid.');
  }
  if (input.flightMarkupPercent < 0 || input.flightMarkupPercent > 100) {
    errors.push('Flight markup must be between 0% and 100%.');
  }
  if (input.hotelMarkupPercent < 0 || input.hotelMarkupPercent > 100) {
    errors.push('Hotel markup must be between 0% and 100%.');
  }
  if (input.serviceFeeFlat < 0 || input.serviceFeeFlat > 5000) {
    errors.push('Service fee must be between 0 and 5,000.');
  }
  if (input.taxPercent < 0 || input.taxPercent > 50) {
    errors.push('Tax rate must be between 0% and 50%.');
  }
  return { valid: errors.length === 0, errors };
}

export function formatMoneyDisplay(
  amountUsd: number,
  displayCurrency = 'BDT',
  exchangeRateBdt = 120,
  sourceCurrency = 'USD',
): string {
  const safeAmount = Number(amountUsd) || 0;
  let converted = safeAmount;
  if (sourceCurrency === 'USD' && displayCurrency === 'BDT') {
    converted = Math.round(safeAmount * (exchangeRateBdt || 120));
  } else if (sourceCurrency === 'BDT' && displayCurrency === 'USD') {
    converted = roundMoney(safeAmount / (exchangeRateBdt || 120));
  }
  if (displayCurrency === 'BDT') {
    return `BDT ${Math.round(converted).toLocaleString('en-US')}`;
  }
  try {
    return new Intl.NumberFormat('en-US', {
      style: 'currency',
      currency: displayCurrency || 'USD',
      maximumFractionDigits: 2,
    }).format(converted);
  } catch {
    return `${displayCurrency} ${converted.toFixed(2)}`;
  }
}

export function formatCurrency(amount: number, currency = 'USD'): string {
  if (currency === 'BDT') {
    return `BDT ${Math.round(amount || 0).toLocaleString('en-US')}`;
  }
  try {
    return new Intl.NumberFormat('en-US', {
      style: 'currency',
      currency: currency || 'USD',
      maximumFractionDigits: 2,
    }).format(amount || 0);
  } catch {
    return `${currency} ${(amount || 0).toFixed(2)}`;
  }
}

export function generateBookingRef(): string {
  const rand = Math.floor(10000000 + Math.random() * 90000000);
  return `INVWE${rand}`;
}
