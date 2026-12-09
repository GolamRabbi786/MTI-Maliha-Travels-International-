export type UserRole = 'customer' | 'staff' | 'manager' | 'admin';
export type AccountStatus = 'active' | 'suspended';
export type LoyaltyTier = 'Bronze' | 'Silver' | 'Gold' | 'Platinum';
export type BookingType = 'flight' | 'hotel' | 'package' | 'tour' | 'giftcard';
export type BookingStatus = 'pending' | 'confirmed' | 'checked_in' | 'completed' | 'cancelled';
export type PaymentStatus = 'unpaid' | 'paid' | 'refunded';
export type PackageCategory =
  | 'flight_bundle'
  | 'hotel_stay'
  | 'corporate_retreat'
  | 'visa_concierge'
  | 'tour_attraction'
  | 'tour_adventure'
  | 'tour_dayout'
  | 'honeymoon';

export interface UserProfile {
  uid: string;
  email: string;
  displayName: string;
  phone?: string;
  company?: string;
  role: UserRole;
  accountStatus: AccountStatus;
  avatarUrl?: string;
  firstName?: string;
  lastName?: string;
  dob?: string;
  nid?: string;
  gender?: string;
  maritalStatus?: string;
  presentAddress?: string;
  permanentAddress?: string;
  passportNumber?: string;
  passportExpiry?: string;
  passportCountry?: string;
  emergencyContact?: string;
  nationality?: string;
  religion?: string;
  preferredLanguage?: string;
  loyaltyPoints?: number;
  loyaltyTier?: LoyaltyTier;
  createdAt: string | number;
  updatedAt: string | number;
}

export interface SavedTraveler {
  id: string;
  userId: string;
  title: 'MR.' | 'MS.' | 'MRS.';
  firstName: string;
  lastName: string;
  dob?: string;
  nationality: string;
  passportNumber?: string;
  passportExpiry?: string;
  frequentFlyer?: string;
  createdAt: string | number;
  updatedAt: string | number;
}

export interface SavedItem {
  id: string;
  userId: string;
  itemType: 'flight' | 'hotel' | 'tour';
  title: string;
  subtitle?: string;
  price: number;
  currency: string;
  imageUrl?: string;
  createdAt: string | number;
}

export interface BookingPassenger {
  title: 'MR.' | 'MS.' | 'MRS.' | 'MSTR.' | 'MISS';
  paxType: 'ADULT' | 'CHILD' | 'INFANT';
  firstName: string;
  lastName: string;
  dob?: string;
  gender?: string;
  nationality?: string;
  passportNumber?: string;
  passportExpiry?: string;
  passportCountry?: string;
  frequentFlyer?: string;
  mealPreference?: string;
  seatPreference?: string;
}

export interface Booking {
  id: string;
  bookingRef: string;
  userId: string;
  customerName: string;
  customerEmail: string;
  customerPhone?: string;
  bookingType: BookingType;
  title: string;
  subtitle?: string;
  origin?: string;
  destination: string;
  checkInDate: string;
  checkOutDate?: string;
  travelersCount: number;
  passengers?: BookingPassenger[];
  baseAmount: number;
  markupAmount: number;
  taxAmount: number;
  discountAmount?: number;
  totalAmount: number;
  currency: string;
  provider: string;
  externalRef?: string;
  reservationPnr?: string;
  airlinePnr?: string;
  ticketNumber?: string;
  airlineManageUrl?: string;
  airlineTicketUrl?: string;
  ticketDeliveryStatus?: 'pending' | 'issued' | 'delivered';
  ticketDeliveredAt?: string;
  promoCode?: string;
  paymentMethod?: string;
  addonsSummary?: string;
  status: BookingStatus;
  paymentStatus: PaymentStatus;
  notes?: string;
  itineraryMeta?: string;
  createdAt: string | number;
  updatedAt: string | number;
}

export interface StaffInvite {
  id: string;
  email: string;
  displayName: string;
  role: 'staff' | 'manager';
  department?: string;
  active: boolean;
  createdBy: string;
  createdAt: string | number;
  updatedAt: string | number;
}

export interface TravelPackage {
  id: string;
  code: string;
  title: string;
  category: PackageCategory;
  origin?: string;
  destination: string;
  durationDays: number;
  basePrice: number;
  currency: string;
  availableSlots: number;
  featured: boolean;
  active: boolean;
  imageUrl?: string;
  description?: string;
  inclusions?: string;
  exclusions?: string;
  timingInfo?: string;
  createdBy: string;
  createdAt: string | number;
  updatedAt: string | number;
}

export interface Promotion {
  id: string;
  code: string;
  title: string;
  subtitle?: string;
  badgeText?: string;
  imageUrl?: string;
  category: 'flight' | 'hotel' | 'tour' | 'visa' | 'other';
  section: 'hot_deal' | 'special_offer';
  discountType: 'percent' | 'flat';
  discountValue: number;
  minSpend?: number;
  maxDiscount?: number;
  validUntil?: string;
  terms?: string;
  secret?: boolean;
  active: boolean;
  createdBy: string;
  createdAt: string | number;
  updatedAt: string | number;
}

export interface VisaCountry {
  id: string;
  countryCode: string;
  countryName: string;
  visaType: string;
  processingTime: string;
  processingFee: number;
  currency: string;
  requirementsSummary?: string;
  importantNotes?: string;
  active: boolean;
  updatedBy: string;
  createdAt: string | number;
  updatedAt: string | number;
}

export interface Inquiry {
  id: string;
  userId: string;
  inquiryType: 'visa_assistance' | 'tour_consultation' | 'custom_tour' | 'support_chat';
  name: string;
  email: string;
  phone?: string;
  countryOrDestination?: string;
  preferredDate?: string;
  message?: string;
  status: 'new' | 'contacted' | 'in_progress' | 'resolved';
  adminNotes?: string;
  createdAt: string | number;
  updatedAt: string | number;
}

export interface Review {
  id: string;
  userId: string;
  authorName: string;
  targetType: 'hotel' | 'tour' | 'flight';
  targetTitle: string;
  rating: number;
  comment: string;
  status: 'published' | 'hidden';
  createdAt: string | number;
  updatedAt: string | number;
}

export interface BusinessSettings {
  id: string;
  companyName: string;
  brandShortName?: string;
  supportEmail: string;
  supportPhone?: string;
  whatsappNumber?: string;
  bankAccountInfo?: string;
  officeAddress1?: string;
  officeAddress2?: string;
  officeAddress3?: string;
  heroHeadline?: string;
  heroSubtitle?: string;
  storyTag?: string;
  storyTitle?: string;
  storySubtitle?: string;
  enableFlights?: boolean;
  enableMultiCityFlights?: boolean;
  multiCityMaxLegs?: number;
  enableGdsClassMatrix?: boolean;
  gdsDefaultSortOrder?: 'lowest_first' | 'cabin_order';
  enableHotels?: boolean;
  enableTours?: boolean;
  enableVisa?: boolean;
  enableGiftCards?: boolean;
  enabledPaymentMethods?: string[];
  enabledCardNetworks?: string[];
  paymentGatewayNote?: string;
  defaultCurrency: string;
  exchangeRateBdt?: number;
  flightMarkupPercent: number;
  hotelMarkupPercent: number;
  serviceFeeFlat: number;
  taxPercent: number;
  announcementBanner?: string;
  maintenanceMode: boolean;
  allowNewRegistrations: boolean;
  updatedBy: string;
  updatedAt: string | number;
}

export interface AuditLog {
  id: string;
  actorUid: string;
  actorEmail: string;
  action: string;
  targetType: string;
  targetId: string;
  summary: string;
  createdAt: string | number;
}

export interface AirportLocation {
  code: string;
  name: string;
  city: string;
  country: string;
  countryCode?: string;
}

export interface FlightFareOption {
  id: string;
  tierName: string;
  rbd?: string;
  cabinCode?: 'ECO' | 'PEC' | 'BUS' | 'FST';
  fareBasis?: string;
  seatsAvailable?: number;
  baseFare: number;
  taxFare: number;
  totalPrice: number;
  carryOn: string;
  checkedBaggage: string;
  refundable: boolean;
  changeable: boolean;
  refundPolicyNote: string;
}

export interface MultiCityLegInput {
  origin: string;
  destination: string;
  departureDate: string;
}

export interface GdsLegClassDetail {
  legIndex: number;
  legLabel: string;
  route: string;
  flightNumber: string;
  airline: string;
  airlineCode: string;
  rbd: string;
  cabinCode: 'ECO' | 'PEC' | 'BUS' | 'FST';
  cabinName: string;
  fareBasis: string;
  seatsAvailable: number;
  checkedBaggage: string;
  carryOn: string;
  legTotalPrice: number;
}

export interface GdsBookingClassAvailability {
  rbd: string;
  cabinCode: 'ECO' | 'PEC' | 'BUS' | 'FST';
  cabinName: string;
  fareBasis: string;
  seatsAvailable: number;
  seatStatusText: string;
  baseFare: number;
  taxFare: number;
  totalPrice: number;
  checkedBaggage: string;
  carryOn: string;
  refundable: boolean;
  changeable: boolean;
  refundPolicyNote: string;
  isSearchedCabin?: boolean;
  source?: string;
  legBreakdown?: GdsLegClassDetail[];
}

export type FlightScope = 'domestic' | 'international';

export interface ManualFlight {
  id: string;
  flightScope: FlightScope;
  airline: string;
  airlineCode: string;
  flightNumber: string;
  aircraft?: string;
  origin: string;
  originCity?: string;
  originAirport?: string;
  destination: string;
  destinationCity?: string;
  destinationAirport?: string;
  departureTime: string;
  arrivalTime: string;
  durationMinutes: number;
  stops: number;
  cabinClass: string;
  basePrice: number;
  taxAmount?: number;
  currency: string;
  refundable: boolean;
  baggageAllowance?: string;
  availableSeats: number;
  active: boolean;
  createdBy: string;
  createdAt: string | number;
  updatedAt: string | number;
}

export interface FlightSegment {
  flightNumber: string;
  airline: string;
  airlineCode: string;
  aircraft?: string;
  cabinClass?: string;
  bookingCode?: string;
  origin: string;
  originCity?: string;
  originAirport?: string;
  originTerminal?: string;
  originTerminalRoad?: string;
  destination: string;
  destinationCity?: string;
  destinationAirport?: string;
  destinationTerminal?: string;
  destinationTerminalRoad?: string;
  departureTime: string;
  arrivalTime: string;
  durationMinutes: number;
  distanceKm?: number;
  distanceMiles?: number;
  layoverMinutesAfter?: number;
  layoverAirportCode?: string;
  layoverAirportName?: string;
  layoverCity?: string;
  nextFlightNumber?: string;
  nextDepartureTime?: string;
  baggageCarryOn?: string;
  baggageChecked?: string;
  seatsLeft?: number;
}

export interface CabinClassSeatInfo {
  cabinCode: 'ECO' | 'PEC' | 'BUS' | 'FST';
  cabinName: string;
  bookingClass: string;
  availableSeats: number;
  pricePerAdult: number;
  checkedBaggage: string;
  carryOn: string;
}

export interface FlightBaggageSummary {
  carryOn: string;
  checked: string;
  checkedPieces?: number;
  checkedWeightKg?: number;
  sourceLabel?: string;
}

export interface FlightLeg {
  legIndex?: number;
  legLabel?: string;
  airline: string;
  airlineCode: string;
  flightNumber: string;
  aircraft?: string;
  origin: string;
  originCity?: string;
  originAirport?: string;
  originTerminal?: string;
  originTerminalRoad?: string;
  destination: string;
  destinationCity?: string;
  destinationAirport?: string;
  destinationTerminal?: string;
  destinationTerminalRoad?: string;
  routeCorridor?: string;
  departureTime: string;
  arrivalTime: string;
  durationMinutes: number;
  distanceKm?: number;
  distanceMiles?: number;
  stops: number;
  bookingCode?: string;
  cabinName?: string;
  fareBasis?: string;
  availableSeats?: number;
  checkedBaggage?: string;
  carryOn?: string;
  legFare?: number;
  transitSummary?: string;
  segments?: FlightSegment[];
  gdsClasses?: GdsBookingClassAvailability[];
}

export interface FlightResult {
  id: string;
  flightScope?: FlightScope;
  tripType?: 'oneway' | 'roundway' | 'multicity';
  returnDate?: string;
  airline: string;
  airlineCode: string;
  flightNumber: string;
  aircraft?: string;
  origin: string;
  originCity?: string;
  originAirport?: string;
  originTerminal?: string;
  originTerminalRoad?: string;
  destination: string;
  destinationCity?: string;
  destinationAirport?: string;
  destinationTerminal?: string;
  destinationTerminalRoad?: string;
  routeCorridor?: string;
  departureTime: string;
  arrivalTime: string;
  durationMinutes: number;
  distanceKm?: number;
  distanceMiles?: number;
  stops: number;
  transitSummary?: string;
  segments?: FlightSegment[];
  returnLeg?: FlightLeg;
  multiLegs?: FlightLeg[];
  cabinClass: string;
  cabinName?: string;
  bookingCode?: string;
  availableSeats?: number;
  seatBreakdown?: CabinClassSeatInfo[];
  gdsClasses?: GdsBookingClassAvailability[];
  baggageSummary?: FlightBaggageSummary;
  basePrice: number;
  taxAmount?: number;
  currency: string;
  provider: string;
  refundable: boolean;
  loyaltyPoints?: number;
  fareOptions?: FlightFareOption[];
}

export interface HotelRoomOption {
  id: string;
  name: string;
  bedConfig: string;
  maxGuests: number;
  roomsLeft: number;
  rackRate: number;
  discountedRate: number;
  taxesAndFees: number;
  discountPercent: number;
  refundable: boolean;
  breakfastIncluded: boolean;
  freeCancellationUntil?: string;
  amenities: string[];
  imageUrl?: string;
}

export interface HotelResult {
  id: string;
  name: string;
  city: string;
  address: string;
  starRating: number;
  reviewScore: number;
  reviewCount: number;
  reviewLabel?: string;
  pricePerNight: number;
  rackRatePerNight?: number;
  discountPercent?: number;
  totalBasePrice: number;
  nights: number;
  currency: string;
  freeCancellation: boolean;
  breakfastIncluded: boolean;
  coupleFriendly?: boolean;
  badgeTag?: string;
  roomsRemaining?: number;
  roomType: string;
  amenities: string[];
  nearbyLandmarks?: string[];
  imageUrl?: string;
  provider: string;
  rooms?: HotelRoomOption[];
}

export interface ApiHealthStatus {
  ok: boolean;
  pricelineConfigured: boolean;
  bookingConfigured: boolean;
}
