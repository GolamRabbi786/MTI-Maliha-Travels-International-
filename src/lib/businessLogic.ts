import type {
  Booking,
  BookingType,
  BusinessSettings,
  PackageCategory,
  Promotion,
  TravelPackage,
  UserProfile,
  UserRole,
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
  enableMultiCityFlights: true,
  multiCityMaxLegs: 4,
  enableGdsClassMatrix: true,
  gdsDefaultSortOrder: 'lowest_first',
  enableHotels: true,
  enableTours: true,
  enableVisa: true,
  enableGiftCards: true,
  enabledPaymentMethods: ['card', 'bkash', 'nagad', 'upay', 'rocket', 'tap', 'npsb', 'netbanking', 'emi'],
  enabledCardNetworks: ['visa', 'mastercard', 'amex', 'nexus', 'other'],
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
  multiCityMaxLegs?: number;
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
  if (
    input.multiCityMaxLegs !== undefined &&
    (!Number.isFinite(input.multiCityMaxLegs) || input.multiCityMaxLegs < 2 || input.multiCityMaxLegs > 4)
  ) {
    errors.push('Multi-city maximum legs must be between 2 and 4.');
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

export function formatUserFacingError(
  err: unknown,
  fallback = 'Operation failed. Please try again.',
): string {
  let raw =
    err instanceof Error
      ? err.message
      : typeof err === 'string'
        ? err
        : fallback;

  if (!raw || !raw.trim()) return fallback;

  if (raw.trim().startsWith('{')) {
    try {
      const parsed = JSON.parse(raw) as { error?: string; operationType?: string };
      if (parsed?.error) raw = parsed.error;
    } catch {
      // Keep original text if JSON parse fails
    }
  }

  const lower = raw.toLowerCase();
  if (lower.includes('permission-denied') || lower.includes('missing or insufficient permissions')) {
    return 'You do not have permission for this action. Please sign in with a verified account or contact support.';
  }
  if (lower.includes('failed-precondition') || lower.includes('requires an index')) {
    return 'This query is syncing its index. Please refresh in a moment.';
  }
  if (lower.includes('unavailable') || lower.includes('client is offline') || lower.includes('network')) {
    return 'Network connection interrupted. Please check your connection and try again.';
  }
  if (lower.includes('invalid-argument')) {
    return 'One or more fields contain invalid values. Please review and try again.';
  }
  if (lower.includes('popup-closed-by-user')) {
    return 'Sign-in popup was closed before completing authentication.';
  }
  if (lower.includes('unauthorized-domain')) {
    return 'This domain is not authorized for sign-in yet. Contact support or use email sign-in.';
  }

  return raw.replace(/^Firebase:\s*/i, '').replace(/\s*\(auth\/[^)]+\)\.?$/i, '').trim() || fallback;
}

export function canAccessAdminConsole(role: UserRole | undefined | null, isBootstrapOrAdminRecord = false): boolean {
  return isBootstrapOrAdminRecord || role === 'admin';
}

export function canAccessManagerPortal(role: UserRole | undefined | null, isBootstrapOrAdminRecord = false): boolean {
  return canAccessAdminConsole(role, isBootstrapOrAdminRecord) || role === 'manager';
}

export function canAccessStaffDesk(role: UserRole | undefined | null, isBootstrapOrAdminRecord = false): boolean {
  return canAccessManagerPortal(role, isBootstrapOrAdminRecord) || role === 'staff';
}

export function isCustomerTicketReady(booking: Pick<Booking, 'ticketDeliveryStatus' | 'ticketNumber' | 'reservationPnr' | 'airlinePnr'>): boolean {
  const delivery = booking.ticketDeliveryStatus ?? 'pending';
  if (delivery !== 'delivered' && delivery !== 'issued') {
    return false;
  }
  return Boolean(
    (booking.ticketNumber && booking.ticketNumber.trim()) ||
    (booking.reservationPnr && booking.reservationPnr.trim()) ||
    (booking.airlinePnr && booking.airlinePnr.trim()),
  );
}

export function getCustomerTicketDisplay(booking: Booking): {
  ready: boolean;
  isReady: boolean;
  deliveryStatus: 'pending' | 'issued' | 'delivered';
  deliveryLabel: string;
  reservationPnr: string;
  airlinePnr: string;
  ticketNumber: string;
} {
  const ready = isCustomerTicketReady(booking);
  const deliveryStatus: 'pending' | 'issued' | 'delivered' = ready
    ? (booking.ticketDeliveryStatus === 'delivered' ? 'delivered' : 'issued')
    : 'pending';
  if (!ready) {
    return {
      ready: false,
      isReady: false,
      deliveryStatus,
      deliveryLabel: 'Pending Issuance — Awaiting MTI Desk Delivery',
      reservationPnr: 'Pending Desk Issuance',
      airlinePnr: 'Pending Desk Issuance',
      ticketNumber: 'Pending Desk Issuance',
    };
  }
  return {
    ready: true,
    isReady: true,
    deliveryStatus,
    deliveryLabel: booking.ticketDeliveryStatus === 'delivered' ? 'E-Ticket Delivered' : 'PNR Issued',
    reservationPnr: booking.reservationPnr || booking.externalRef || 'Assigned',
    airlinePnr: booking.airlinePnr || 'Assigned',
    ticketNumber: booking.ticketNumber || 'Issued at Desk',
  };
}

export type ResolvedPaymentBrandKey =
  | 'visa'
  | 'mastercard'
  | 'amex'
  | 'nexus'
  | 'bkash'
  | 'nagad'
  | 'rocket'
  | 'upay'
  | 'tap'
  | 'npsb'
  | 'brac'
  | 'ebl'
  | 'emi'
  | 'netbanking'
  | 'other'
  | 'card';

export function resolvePaymentBrandKey(method?: string): ResolvedPaymentBrandKey {
  const m = (method || '').toLowerCase();
  if (!m) return 'card';
  if (m.includes('bkash')) return 'bkash';
  if (m.includes('nagad')) return 'nagad';
  if (m.includes('rocket')) return 'rocket';
  if (m.includes('upay')) return 'upay';
  if (m.includes('tap')) return 'tap';
  if (m.includes('mastercard')) return 'mastercard';
  if (m.includes('american express') || m.includes('amex')) return 'amex';
  if (m.includes('nexus') || m.includes('dbbl')) return 'nexus';
  if (m.includes('brac')) return 'brac';
  if (m.includes('eastern') || m.includes('ebl')) return 'ebl';
  if (m.includes('npsb') || m.includes('rtgs')) return 'npsb';
  if (m.includes('net banking')) return 'netbanking';
  if (m.includes('emi')) return 'emi';
  if (m.includes('visa')) return 'visa';
  if (
    m.includes('other') ||
    m.includes('unionpay') ||
    m.includes('jcb') ||
    m.includes('discover') ||
    m.includes('rupay') ||
    m.includes('bank card')
  ) {
    return 'other';
  }
  return 'card';
}

export function extractPaymentTransactionRef(notes?: string): string {
  const raw = (notes || '').trim();
  if (!raw) return '';
  const trxMatch = raw.match(/\bTrxID\s+([A-Z0-9-]{4,32})/i);
  if (trxMatch?.[1]) return `TrxID ${trxMatch[1].toUpperCase()}`;
  const bankMatch = raw.match(/\bRef:\s*([A-Z0-9-]{4,32})/i);
  if (bankMatch?.[1]) return `Ref ${bankMatch[1]}`;
  const endingMatch = raw.match(/ending\s+(\d{4})/i);
  if (endingMatch?.[1]) return `Card •••• ${endingMatch[1]}`;
  return '';
}

export interface PaymentChannelSummary {
  channel: string;
  brandKey: ResolvedPaymentBrandKey;
  count: number;
  amount: number;
}

export interface PaymentLedgerSummary {
  totalTransactions: number;
  paidRevenue: number;
  unpaidDue: number;
  refundedAmount: number;
  totalDiscountsSaved: number;
  paidCount: number;
  unpaidCount: number;
  refundedCount: number;
  channelBreakdown: PaymentChannelSummary[];
}

export function computePaymentLedgerSummary(bookings: Booking[]): PaymentLedgerSummary {
  let paidRevenue = 0;
  let unpaidDue = 0;
  let refundedAmount = 0;
  let totalDiscountsSaved = 0;
  let paidCount = 0;
  let unpaidCount = 0;
  let refundedCount = 0;

  const channelMap = new Map<string, PaymentChannelSummary>();

  for (const b of bookings) {
    const amt = Number(b.totalAmount) || 0;
    const disc = Number(b.discountAmount) || 0;

    if (b.paymentStatus === 'paid') {
      paidRevenue += amt;
      paidCount += 1;
      totalDiscountsSaved += disc;
    } else if (b.paymentStatus === 'refunded') {
      refundedAmount += amt;
      refundedCount += 1;
    } else if (b.status !== 'cancelled') {
      unpaidDue += amt;
      unpaidCount += 1;
      totalDiscountsSaved += disc;
    }

    const brandKey = resolvePaymentBrandKey(b.paymentMethod);
    const channelLabel =
      brandKey === 'bkash'
        ? 'bKash'
        : brandKey === 'nagad'
          ? 'Nagad'
          : brandKey === 'emi'
            ? '0% EMI'
            : brandKey === 'npsb' || brandKey === 'netbanking' || brandKey === 'brac' || brandKey === 'ebl'
              ? 'Bank / NPSB'
              : brandKey === 'rocket' || brandKey === 'upay' || brandKey === 'tap'
                ? 'Other MFS'
                : 'Cards';

    const existing = channelMap.get(channelLabel) ?? {
      channel: channelLabel,
      brandKey: brandKey === 'other' ? 'card' : brandKey,
      count: 0,
      amount: 0,
    };
    existing.count += 1;
    if (b.paymentStatus === 'paid') {
      existing.amount = roundMoney(existing.amount + amt);
    }
    channelMap.set(channelLabel, existing);
  }

  const channelBreakdown = Array.from(channelMap.values()).sort((a, b) => b.amount - a.amount || b.count - a.count);

  return {
    totalTransactions: bookings.length,
    paidRevenue: roundMoney(paidRevenue),
    unpaidDue: roundMoney(unpaidDue),
    refundedAmount: roundMoney(refundedAmount),
    totalDiscountsSaved: roundMoney(totalDiscountsSaved),
    paidCount,
    unpaidCount,
    refundedCount,
    channelBreakdown,
  };
}



