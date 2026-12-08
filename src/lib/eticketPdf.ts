import type { Booking, BusinessSettings, FlightFareOption, FlightResult } from './types.ts';
import {
  formatMoneyDisplay,
  getCustomerTicketDisplay,
  isCustomerTicketReady,
} from './businessLogic.ts';

export interface ItineraryLegMeta {
  airline: string;
  airlineCode: string;
  flightNumber: string;
  aircraft?: string;
  origin: string;
  originName?: string;
  destination: string;
  destinationName?: string;
  departureTime: string;
  arrivalTime: string;
  durationMinutes: number;
  stops: number;
  cabin?: string;
  rbd?: string;
  baggage?: string;
  layoverNote?: string;
}

export interface BookingItineraryMeta {
  v: 1;
  tripType: 'oneway' | 'roundway' | 'multicity';
  cabinLabel: string;
  rbd?: string;
  fareBasis?: string;
  carryOn: string;
  checkedBaggage: string;
  refundable: boolean;
  legs: ItineraryLegMeta[];
}

export interface ETicketFareRow {
  label: string;
  amountText: string;
  highlight?: boolean;
}

export interface ETicketViewModel {
  fileName: string;
  withPrice: boolean;
  isReleased: boolean;
  agencyName: string;
  agencyTagline: string;
  agencyAddress: string;
  agencyContact: string;
  routeHeadline: string;
  journeyDateText: string;
  bookingDateText: string;
  statusBadge: string;
  metadataCells: Array<{ label: string; value: string }>;
  passengers: Array<{
    name: string;
    type: string;
    ticketNumber: string;
    checkedBaggage: string;
    cabinBaggage: string;
  }>;
  legs: ItineraryLegMeta[];
  fareSummary: {
    rows: ETicketFareRow[];
    grandTotalText: string;
  } | null;
  reminders: string[];
  importantInfo: string[];
  notesText: string;
}

export function buildFlightItineraryMeta(flight: FlightResult, fare: FlightFareOption): string {
  const legs: ItineraryLegMeta[] = [];

  if (flight.multiLegs && flight.multiLegs.length > 0) {
    for (const lg of flight.multiLegs) {
      legs.push({
        airline: lg.airline,
        airlineCode: lg.airlineCode,
        flightNumber: lg.flightNumber,
        aircraft: lg.aircraft,
        origin: lg.origin,
        originName: lg.originAirport || lg.originCity,
        destination: lg.destination,
        destinationName: lg.destinationAirport || lg.destinationCity,
        departureTime: lg.departureTime,
        arrivalTime: lg.arrivalTime,
        durationMinutes: lg.durationMinutes,
        stops: lg.stops,
        cabin: lg.cabinName || fare.tierName,
        rbd: lg.bookingCode || fare.rbd,
        baggage: lg.checkedBaggage || fare.checkedBaggage,
        layoverNote: lg.transitSummary,
      });
    }
  } else {
    legs.push({
      airline: flight.airline,
      airlineCode: flight.airlineCode,
      flightNumber: flight.flightNumber,
      aircraft: flight.aircraft,
      origin: flight.origin,
      originName: flight.originAirport || flight.originCity,
      destination: flight.destination,
      destinationName: flight.destinationAirport || flight.destinationCity,
      departureTime: flight.departureTime,
      arrivalTime: flight.arrivalTime,
      durationMinutes: flight.durationMinutes,
      stops: flight.stops,
      cabin: flight.cabinName || fare.tierName,
      rbd: fare.rbd || flight.bookingCode,
      baggage: fare.checkedBaggage,
      layoverNote: flight.transitSummary,
    });
    if (flight.returnLeg) {
      const rl = flight.returnLeg;
      legs.push({
        airline: rl.airline,
        airlineCode: rl.airlineCode,
        flightNumber: rl.flightNumber,
        aircraft: rl.aircraft,
        origin: rl.origin,
        originName: rl.originAirport || rl.originCity,
        destination: rl.destination,
        destinationName: rl.destinationAirport || rl.destinationCity,
        departureTime: rl.departureTime,
        arrivalTime: rl.arrivalTime,
        durationMinutes: rl.durationMinutes,
        stops: rl.stops,
        cabin: rl.cabinName || fare.tierName,
        rbd: rl.bookingCode || fare.rbd,
        baggage: rl.checkedBaggage || fare.checkedBaggage,
        layoverNote: rl.transitSummary,
      });
    }
  }

  const meta: BookingItineraryMeta = {
    v: 1,
    tripType: flight.tripType ?? (flight.multiLegs?.length ? 'multicity' : flight.returnLeg ? 'roundway' : 'oneway'),
    cabinLabel: fare.tierName,
    rbd: fare.rbd,
    fareBasis: fare.fareBasis,
    carryOn: fare.carryOn || '7 kg Cabin',
    checkedBaggage: fare.checkedBaggage || '20 kg Checked',
    refundable: fare.refundable,
    legs: legs.slice(0, 6),
  };

  let encoded = JSON.stringify(meta);
  if (encoded.length > 2250) {
    // Strip optional long names cleanly if a 4-leg multi-city trip exceeds limit
    meta.legs = meta.legs.map((lg) => ({
      ...lg,
      originName: lg.originName?.slice(0, 32),
      destinationName: lg.destinationName?.slice(0, 32),
      layoverNote: lg.layoverNote?.slice(0, 60),
    }));
    encoded = JSON.stringify(meta);
  }
  return encoded.slice(0, 2350);
}

export function parseItineraryMeta(raw?: string): BookingItineraryMeta | null {
  if (!raw || typeof raw !== 'string') return null;
  try {
    const parsed = JSON.parse(raw) as BookingItineraryMeta;
    if (parsed && parsed.v === 1 && Array.isArray(parsed.legs) && parsed.legs.length > 0) {
      return parsed;
    }
  } catch {
    // fallback cleanly
  }
  return null;
}

function formatDuration(mins: number): string {
  const m = Math.max(0, Math.round(mins || 0));
  const h = Math.floor(m / 60);
  const rem = m % 60;
  return h > 0 ? `${h}h ${rem}m` : `${rem}m`;
}

function formatShortDate(val: string | number | undefined): string {
  if (!val) return new Date().toISOString().slice(0, 10);
  const d = new Date(val);
  if (Number.isNaN(d.getTime())) return String(val).slice(0, 16);
  return d.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });
}

export function buildETicketViewModel(
  booking: Booking,
  settings: Pick<BusinessSettings, 'companyName' | 'brandShortName' | 'officeAddress1' | 'supportPhone' | 'supportEmail' | 'defaultCurrency' | 'exchangeRateBdt'>,
  options: {
    withPrice: boolean;
    forceShowUnmasked?: boolean;
    displayCurrency?: string;
    exchangeRateBdt?: number;
  },
): ETicketViewModel {
  const meta = parseItineraryMeta(booking.itineraryMeta);
  const ready = options.forceShowUnmasked ? true : isCustomerTicketReady(booking);
  const ticketDisplay = getCustomerTicketDisplay(booking);

  const resPnr = ready ? (booking.reservationPnr || booking.externalRef || 'Assigned') : 'Pending issuance';
  const airPnr = ready ? (booking.airlinePnr || 'Assigned') : 'Pending issuance';
  const tktNum = ready ? (booking.ticketNumber || ticketDisplay.ticketNumber) : 'Pending issuance';

  const cabinLabel =
    meta?.cabinLabel ||
    (booking.subtitle?.split('·')[1]?.trim() || 'Economy');
  const checkedBaggage = meta?.checkedBaggage || '20 kg Checked';
  const cabinBaggage = meta?.carryOn || '7 kg Cabin';

  const legs: ItineraryLegMeta[] =
    meta?.legs && meta.legs.length > 0
      ? meta.legs
      : [
          {
            airline: booking.title.split('(')[0]?.trim() || booking.provider || 'Operating Carrier',
            airlineCode: booking.subtitle?.slice(0, 2).toUpperCase() || 'MT',
            flightNumber: booking.subtitle?.split('·')[0]?.trim() || booking.bookingRef,
            origin: booking.origin || 'DAC',
            originName: booking.origin || 'Origin Airport',
            destination: booking.destination || 'Global',
            destinationName: booking.destination || 'Destination Airport',
            departureTime: `${booking.checkInDate || ''} Scheduled`,
            arrivalTime: booking.checkOutDate ? `${booking.checkOutDate} Scheduled` : 'See Carrier Schedule',
            durationMinutes: 120,
            stops: 0,
            cabin: cabinLabel,
            rbd: meta?.rbd,
            baggage: checkedBaggage,
          },
        ];

  const routeHeadline =
    booking.origin && booking.destination
      ? `${booking.origin} -> ${booking.destination}`
      : booking.title;

  const paxCount = Math.max(1, booking.travelersCount || 1);
  const ticketParts = tktNum.includes(',') ? tktNum.split(',').map((s) => s.trim()) : [tktNum];

  const passengers = Array.from({ length: paxCount }, (_, idx) => ({
    name: idx === 0 ? booking.customerName : `${booking.customerName} (Traveler ${idx + 1})`,
    type: idx === 0 ? 'Adult (Primary)' : 'Adult / Co-Traveler',
    ticketNumber: ticketParts[idx] || ticketParts[0] || 'Pending issuance',
    checkedBaggage,
    cabinBaggage,
  }));

  const dispCurr = options.displayCurrency || settings.defaultCurrency || booking.currency || 'BDT';
  const rate = options.exchangeRateBdt || settings.exchangeRateBdt || 120;
  const fmt = (amt: number) => formatMoneyDisplay(amt, dispCurr, rate, booking.currency || 'USD');

  const fareRows: ETicketFareRow[] = [];
  if (options.withPrice) {
    fareRows.push({ label: `Base Fare (${paxCount} Traveler${paxCount > 1 ? 's' : ''})`, amountText: fmt(booking.baseAmount) });
    fareRows.push({ label: 'Service Fee & Agency Handling', amountText: fmt(booking.markupAmount) });
    fareRows.push({ label: 'Airport & Government Taxes', amountText: fmt(booking.taxAmount) });
    if ((booking.discountAmount ?? 0) > 0) {
      fareRows.push({
        label: `Promotional Savings${booking.promoCode ? ` (${booking.promoCode})` : ''}`,
        amountText: `-${fmt(booking.discountAmount ?? 0)}`,
        highlight: true,
      });
    }
  }

  return {
    fileName: `E-Ticket-${booking.bookingRef}${options.withPrice ? '-with-price' : ''}.pdf`,
    withPrice: options.withPrice,
    isReleased: ready,
    agencyName: settings.companyName || 'Maliha Travels International (MTI)',
    agencyTagline: `${settings.brandShortName || 'MTI'} · IATA Accredited Travel Concierge`,
    agencyAddress: settings.officeAddress1 || 'Banani Experience Center, House 58, Road 6 & 11, Dhaka',
    agencyContact: `Hotline: ${settings.supportPhone || '+88 09678 332211'}  |  Email: ${settings.supportEmail || 'info@malihatravels.com'}`,
    routeHeadline,
    journeyDateText: formatShortDate(booking.checkInDate),
    bookingDateText: formatShortDate(booking.createdAt),
    statusBadge: `${booking.status.toUpperCase()} / ${ready ? (booking.ticketDeliveryStatus === 'delivered' ? 'E-TICKET DELIVERED' : 'PNR ISSUED') : 'AWAITING DESK ISSUANCE'}`,
    metadataCells: [
      { label: 'BOOKING REFERENCE', value: booking.bookingRef },
      { label: 'RESERVATION PNR', value: resPnr },
      { label: 'AIRLINE PNR', value: airPnr },
      { label: 'BOOKING DATE', value: formatShortDate(booking.createdAt) },
      { label: 'JOURNEY DATE', value: formatShortDate(booking.checkInDate) },
      { label: 'PASSENGERS', value: `${paxCount} Traveler(s)` },
      { label: 'CABIN CLASS', value: meta?.rbd ? `${cabinLabel} (${meta.rbd})` : cabinLabel },
      { label: 'PAYMENT STATUS', value: booking.paymentStatus.toUpperCase() },
      { label: 'REFUNDABLE', value: meta ? (meta.refundable ? 'Yes (As per Airline Policy)' : 'Restricted / Non-Refundable') : 'As per Carrier Fare Rule' },
    ],
    passengers,
    legs,
    fareSummary: options.withPrice
      ? {
          rows: fareRows,
          grandTotalText: fmt(booking.totalAmount),
        }
      : null,
    reminders: [
      '1. Please carry a valid passport (minimum 6 months validity), national ID, and required destination visas.',
      '2. International check-in counters open 3 hours before departure and close 60 minutes prior to takeoff.',
      '3. Domestic airport check-in closes 45 minutes prior to departure; arrive at least 90 minutes early.',
      '4. Baggage allowance shown is per passenger; excess weight is charged directly by the operating airline.',
      '5. Flight schedule, terminal, and gate numbers are subject to airline operational adjustments.',
    ],
    importantInfo: [
      'Date change, cancellation, and no-show penalties follow the issuing airline fare rules plus MTI service handling charges.',
      'Please verify passenger spelling against your passport before travel. Contact MTI Desk immediately for corrections.',
    ],
    notesText: booking.notes || '',
  };
}

export async function downloadETicketPdf(
  booking: Booking,
  settings: Pick<BusinessSettings, 'companyName' | 'brandShortName' | 'officeAddress1' | 'supportPhone' | 'supportEmail' | 'defaultCurrency' | 'exchangeRateBdt'>,
  options: {
    withPrice: boolean;
    forceShowUnmasked?: boolean;
    displayCurrency?: string;
    exchangeRateBdt?: number;
  },
): Promise<void> {
  const vm = buildETicketViewModel(booking, settings, options);
  const { jsPDF } = await import('jspdf');

  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const marginX = 14;
  const contentWidth = pageWidth - marginX * 2;
  let y = 14;

  const ensureSpace = (neededMm: number) => {
    if (y + neededMm > pageHeight - 16) {
      doc.addPage();
      y = 14;
    }
  };

  // --- 1. Top 3-Column Agency Header ---
  // Navy & Gold Crest box
  doc.setFillColor(0, 2, 110);
  doc.roundedRect(marginX, y, 22, 14, 2, 2, 'F');
  doc.setFillColor(252, 205, 3);
  doc.circle(marginX + 5.5, y + 7, 2.5, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.text((settings.brandShortName || 'MTI').slice(0, 4), marginX + 10.5, y + 8.5);

  doc.setTextColor(0, 2, 110);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(12);
  doc.text(vm.agencyName, marginX + 26, y + 4.5);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.setTextColor(71, 85, 105);
  doc.text(vm.agencyTagline, marginX + 26, y + 9);
  doc.text(vm.agencyAddress.slice(0, 82), marginX + 26, y + 13.2);

  doc.setFontSize(7.5);
  doc.setTextColor(71, 85, 105);
  doc.text(vm.agencyContact.slice(0, 92), pageWidth - marginX, y + 18, { align: 'right' });

  y += 22;

  // --- 2. Navy Electronic Ticket Banner ---
  doc.setFillColor(26, 30, 90);
  doc.roundedRect(marginX, y, contentWidth, 16, 2, 2, 'F');
  doc.setTextColor(252, 205, 3);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8);
  doc.text('ELECTRONIC TICKET / ITINERARY', marginX + 4, y + 5.5);

  doc.setTextColor(255, 255, 255);
  doc.setFontSize(12);
  doc.text(vm.routeHeadline.slice(0, 48), marginX + 4, y + 11.5);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.5);
  doc.setTextColor(252, 205, 3);
  doc.text(vm.statusBadge, pageWidth - marginX - 4, y + 6, { align: 'right' });
  doc.setFont('helvetica', 'normal');
  doc.setTextColor(226, 232, 240);
  doc.text(`Journey: ${vm.journeyDateText}`, pageWidth - marginX - 4, y + 11.5, { align: 'right' });

  y += 20;

  // --- 3. 3x3 Metadata Grid ---
  const cellW = contentWidth / 3;
  const cellH = 12;
  for (let row = 0; row < 3; row++) {
    for (let col = 0; col < 3; col++) {
      const idx = row * 3 + col;
      const cell = vm.metadataCells[idx];
      if (!cell) continue;
      const cx = marginX + col * cellW;
      const cy = y + row * cellH;
      doc.setFillColor(row % 2 === 0 ? 248 : 255, 250, 252);
      doc.setDrawColor(226, 232, 240);
      doc.rect(cx, cy, cellW, cellH, 'FD');

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(6.5);
      doc.setTextColor(100, 116, 139);
      doc.text(cell.label, cx + 2.5, cy + 4.2);

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(8.5);
      doc.setTextColor(15, 23, 42);
      doc.text(String(cell.value).slice(0, 28), cx + 2.5, cy + 9.4);
    }
  }
  y += cellH * 3 + 6;

  // --- 4. Passenger Information Table ---
  ensureSpace(24);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.setTextColor(26, 30, 90);
  doc.text('Passenger Information', marginX, y);
  y += 3;

  const pCols = [52, 28, 42, 32, 28];
  const pHeaders = ['Passenger Name', 'Type', 'E-Ticket Number', 'Check-in Bag', 'Cabin Bag'];
  doc.setFillColor(26, 30, 90);
  doc.rect(marginX, y, contentWidth, 7.5, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFontSize(7.5);
  let colX = marginX;
  pHeaders.forEach((h, i) => {
    doc.text(h, colX + 2, y + 5);
    colX += pCols[i];
  });
  y += 7.5;

  vm.passengers.forEach((p, rIdx) => {
    ensureSpace(9);
    doc.setFillColor(rIdx % 2 === 0 ? 255 : 248, 250, 252);
    doc.setDrawColor(226, 232, 240);
    doc.rect(marginX, y, contentWidth, 8, 'FD');
    doc.setTextColor(15, 23, 42);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.5);
    let x = marginX;
    const vals = [p.name, p.type, p.ticketNumber, p.checkedBaggage, p.cabinBaggage];
    vals.forEach((v, i) => {
      if (i === 0 || i === 2) doc.setFont('helvetica', 'bold');
      else doc.setFont('helvetica', 'normal');
      doc.text(String(v).slice(0, 28), x + 2, y + 5.2);
      x += pCols[i];
    });
    y += 8;
  });

  y += 6;

  // --- 5. Flight Itinerary Section ---
  ensureSpace(28);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.setTextColor(26, 30, 90);
  doc.text('Flight Itinerary', marginX, y);
  y += 3.5;

  for (const leg of vm.legs) {
    ensureSpace(28);
    doc.setFillColor(248, 250, 252);
    doc.setDrawColor(203, 213, 225);
    doc.roundedRect(marginX, y, contentWidth, 24, 1.5, 1.5, 'FD');

    // Top bar inside card
    doc.setFillColor(238, 242, 255);
    doc.rect(marginX, y, contentWidth, 7, 'F');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8);
    doc.setTextColor(26, 30, 90);
    doc.text(`${leg.airline}  (${leg.flightNumber})${leg.aircraft ? `  ·  ${leg.aircraft}` : ''}`, marginX + 3, y + 4.8);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.5);
    doc.text(`${leg.cabin || 'Economy'}${leg.rbd ? ` · Class ${leg.rbd}` : ''} · ${leg.baggage || ''}`, pageWidth - marginX - 3, y + 4.8, { align: 'right' });

    // Departure / Center / Arrival
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(10);
    doc.setTextColor(15, 23, 42);
    doc.text(`${leg.origin}  ${leg.departureTime.slice(0, 22)}`, marginX + 3, y + 13.5);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.5);
    doc.setTextColor(71, 85, 105);
    doc.text((leg.originName || '').slice(0, 34), marginX + 3, y + 18.5);

    // Center duration
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.5);
    doc.setTextColor(26, 30, 90);
    const stopTxt = leg.stops === 0 ? 'Non-Stop' : `${leg.stops} Stop(s)`;
    doc.text(`${formatDuration(leg.durationMinutes)} · ${stopTxt}`, marginX + contentWidth / 2, y + 13.5, { align: 'center' });
    if (leg.layoverNote) {
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(6.8);
      doc.setTextColor(180, 83, 9);
      doc.text(leg.layoverNote.slice(0, 44), marginX + contentWidth / 2, y + 18.5, { align: 'center' });
    }

    // Arrival right
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(10);
    doc.setTextColor(15, 23, 42);
    doc.text(`${leg.destination}  ${leg.arrivalTime.slice(0, 22)}`, pageWidth - marginX - 3, y + 13.5, { align: 'right' });

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.5);
    doc.setTextColor(71, 85, 105);
    doc.text((leg.destinationName || '').slice(0, 34), pageWidth - marginX - 3, y + 18.5, { align: 'right' });

    y += 27;
  }

  // --- 6. Conditional Fare Summary (ONLY when withPrice === true) ---
  if (vm.fareSummary) {
    ensureSpace(34);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(10);
    doc.setTextColor(26, 30, 90);
    doc.text('Fare Summary', marginX, y);
    y += 3.5;

    for (const row of vm.fareSummary.rows) {
      doc.setFillColor(248, 250, 252);
      doc.setDrawColor(226, 232, 240);
      doc.rect(marginX, y, contentWidth, 7, 'FD');
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8);
      doc.setTextColor(row.highlight ? 4 : 51, row.highlight ? 120 : 65, row.highlight ? 87 : 85);
      doc.text(row.label, marginX + 3, y + 4.8);
      doc.setFont('helvetica', 'bold');
      doc.text(row.amountText, pageWidth - marginX - 3, y + 4.8, { align: 'right' });
      y += 7;
    }

    doc.setFillColor(26, 30, 90);
    doc.rect(marginX, y, contentWidth, 9, 'F');
    doc.setTextColor(252, 205, 3);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9.5);
    doc.text('Grand Total', marginX + 3, y + 6);
    doc.setTextColor(255, 255, 255);
    doc.text(vm.fareSummary.grandTotalText, pageWidth - marginX - 3, y + 6, { align: 'right' });
    y += 14;
  }

  // --- 7. Reminders & Important Information ---
  ensureSpace(38);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.5);
  doc.setTextColor(26, 30, 90);
  doc.text('Reminders & Travel Guidelines', marginX, y);
  y += 4.5;

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.5);
  doc.setTextColor(71, 85, 105);
  for (const rem of vm.reminders) {
    ensureSpace(6);
    doc.text(rem, marginX, y);
    y += 4.5;
  }

  if (vm.notesText) {
    ensureSpace(10);
    y += 2;
    doc.setFont('helvetica', 'bold');
    doc.setTextColor(26, 30, 90);
    doc.text('Desk Remarks:', marginX, y);
    doc.setFont('helvetica', 'normal');
    doc.setTextColor(71, 85, 105);
    const wrappedNotes = doc.splitTextToSize(vm.notesText, contentWidth - 26);
    doc.text(wrappedNotes.slice(0, 3), marginX + 24, y);
    y += wrappedNotes.slice(0, 3).length * 4 + 2;
  }

  ensureSpace(14);
  y += 3;
  doc.setDrawColor(226, 232, 240);
  doc.line(marginX, y, pageWidth - marginX, y);
  y += 4;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.5);
  doc.setTextColor(26, 30, 90);
  doc.text('Important Information:', marginX, y);
  y += 4;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7);
  doc.setTextColor(100, 116, 139);
  for (const info of vm.importantInfo) {
    doc.text(info, marginX, y);
    y += 3.8;
  }

  doc.save(vm.fileName);
}
