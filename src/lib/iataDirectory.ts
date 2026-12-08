import type { AirportLocation } from './types.ts';

export interface IataAirline {
  code: string;
  icao: string;
  name: string;
  country: string;
  countryCode: string;
  alliance?: 'Star Alliance' | 'oneworld' | 'SkyTeam' | 'Independent';
}

export interface IataAirportEntry extends AirportLocation {
  countryCode: string;
  airlines: string[];
  region: 'Bangladesh' | 'Middle East' | 'South Asia' | 'Asia Pacific' | 'Europe' | 'Americas' | 'Africa';
}

export interface HotelDestinationEntry {
  city: string;
  country: string;
  countryCode: string;
  airportCode: string;
  popularAreas: string;
  region: 'Bangladesh' | 'Middle East' | 'South Asia' | 'Asia Pacific' | 'Europe' | 'Americas' | 'Africa';
}

export function countryCodeToFlag(countryCode: string): string {
  const code = (countryCode || '').trim().toUpperCase();
  if (!/^[A-Z]{2}$/.test(code)) return '🌐';
  return String.fromCodePoint(...[...code].map((c) => 127397 + c.charCodeAt(0)));
}

export function getFlagImageUrl(countryCode: string): string {
  const code = (countryCode || '').trim().toLowerCase();
  if (!/^[a-z]{2}$/.test(code)) return '';
  return `https://flagcdn.com/w40/${code}.png`;
}

const LOCAL_SVG_AIRLINE_CODES = new Set(['2A']);

export function getAirlineLogoPaths(code: string): { local: string; cdnPrimary: string; cdnSecondary: string } {
  const clean = (code || '').trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
  const ext = LOCAL_SVG_AIRLINE_CODES.has(clean) ? 'svg' : 'png';
  return {
    local: `/assets/airlines/${clean}.${ext}`,
    cdnPrimary: `https://pics.avs.io/240/240/${clean}.png`,
    cdnSecondary: `https://images.kiwi.com/airlines/64x64/${clean}.png`,
  };
}

export const IATA_AIRLINES: IataAirline[] = [
  // Bangladesh
  { code: 'BG', icao: 'BBC', name: 'Biman Bangladesh Airlines', country: 'Bangladesh', countryCode: 'BD', alliance: 'Independent' },
  { code: 'BS', icao: 'UBG', name: 'US-Bangla Airlines', country: 'Bangladesh', countryCode: 'BD', alliance: 'Independent' },
  { code: 'VQ', icao: 'NVQ', name: 'NOVOAIR', country: 'Bangladesh', countryCode: 'BD', alliance: 'Independent' },
  { code: '2A', icao: 'AST', name: 'Air Astra', country: 'Bangladesh', countryCode: 'BD', alliance: 'Independent' },

  // Middle East
  { code: 'EK', icao: 'UAE', name: 'Emirates', country: 'United Arab Emirates', countryCode: 'AE', alliance: 'Independent' },
  { code: 'QR', icao: 'QTR', name: 'Qatar Airways', country: 'Qatar', countryCode: 'QA', alliance: 'oneworld' },
  { code: 'EY', icao: 'ETD', name: 'Etihad Airways', country: 'United Arab Emirates', countryCode: 'AE', alliance: 'Independent' },
  { code: 'SV', icao: 'SVA', name: 'Saudia (Saudi Arabian Airlines)', country: 'Saudi Arabia', countryCode: 'SA', alliance: 'SkyTeam' },
  { code: 'XY', icao: 'KNE', name: 'flynas', country: 'Saudi Arabia', countryCode: 'SA', alliance: 'Independent' },
  { code: 'FZ', icao: 'FDB', name: 'flydubai', country: 'United Arab Emirates', countryCode: 'AE', alliance: 'Independent' },
  { code: 'G9', icao: 'ABY', name: 'Air Arabia', country: 'United Arab Emirates', countryCode: 'AE', alliance: 'Independent' },
  { code: '3L', icao: 'ADY', name: 'Air Arabia Abu Dhabi', country: 'United Arab Emirates', countryCode: 'AE', alliance: 'Independent' },
  { code: 'WY', icao: 'OMA', name: 'Oman Air', country: 'Oman', countryCode: 'OM', alliance: 'oneworld' },
  { code: 'OV', icao: 'OMS', name: 'SalamAir', country: 'Oman', countryCode: 'OM', alliance: 'Independent' },
  { code: 'GF', icao: 'GFA', name: 'Gulf Air', country: 'Bahrain', countryCode: 'BH', alliance: 'Independent' },
  { code: 'KU', icao: 'KAC', name: 'Kuwait Airways', country: 'Kuwait', countryCode: 'KW', alliance: 'Independent' },
  { code: 'J9', icao: 'JZR', name: 'Jazeera Airways', country: 'Kuwait', countryCode: 'KW', alliance: 'Independent' },
  { code: 'RJ', icao: 'RJA', name: 'Royal Jordanian', country: 'Jordan', countryCode: 'JO', alliance: 'oneworld' },
  { code: 'ME', icao: 'MEA', name: 'Middle East Airlines', country: 'Lebanon', countryCode: 'LB', alliance: 'SkyTeam' },

  // South Asia
  { code: 'AI', icao: 'AIC', name: 'Air India', country: 'India', countryCode: 'IN', alliance: 'Star Alliance' },
  { code: '6E', icao: 'IGO', name: 'IndiGo', country: 'India', countryCode: 'IN', alliance: 'Independent' },
  { code: 'UK', icao: 'VTI', name: 'Vistara / Air India Group', country: 'India', countryCode: 'IN', alliance: 'Star Alliance' },
  { code: 'SG', icao: 'SEJ', name: 'SpiceJet', country: 'India', countryCode: 'IN', alliance: 'Independent' },
  { code: 'IX', icao: 'AXB', name: 'Air India Express', country: 'India', countryCode: 'IN', alliance: 'Independent' },
  { code: 'UL', icao: 'ALK', name: 'SriLankan Airlines', country: 'Sri Lanka', countryCode: 'LK', alliance: 'oneworld' },
  { code: 'PK', icao: 'PIA', name: 'Pakistan International Airlines', country: 'Pakistan', countryCode: 'PK', alliance: 'Independent' },
  { code: 'PA', icao: 'ABQ', name: 'airblue', country: 'Pakistan', countryCode: 'PK', alliance: 'Independent' },

  // Southeast & East Asia
  { code: 'SQ', icao: 'SIA', name: 'Singapore Airlines', country: 'Singapore', countryCode: 'SG', alliance: 'Star Alliance' },
  { code: 'TR', icao: 'TGW', name: 'Scoot', country: 'Singapore', countryCode: 'SG', alliance: 'Independent' },
  { code: 'MH', icao: 'MAS', name: 'Malaysia Airlines', country: 'Malaysia', countryCode: 'MY', alliance: 'oneworld' },
  { code: 'OD', icao: 'MXD', name: 'Batik Air Malaysia', country: 'Malaysia', countryCode: 'MY', alliance: 'Independent' },
  { code: 'AK', icao: 'AXM', name: 'AirAsia', country: 'Malaysia', countryCode: 'MY', alliance: 'Independent' },
  { code: 'TG', icao: 'THA', name: 'Thai Airways International', country: 'Thailand', countryCode: 'TH', alliance: 'Star Alliance' },
  { code: 'FD', icao: 'AIQ', name: 'Thai AirAsia', country: 'Thailand', countryCode: 'TH', alliance: 'Independent' },
  { code: 'PG', icao: 'BKP', name: 'Bangkok Airways', country: 'Thailand', countryCode: 'TH', alliance: 'Independent' },
  { code: 'SL', icao: 'TLM', name: 'Thai Lion Air', country: 'Thailand', countryCode: 'TH', alliance: 'Independent' },
  { code: 'CZ', icao: 'CSN', name: 'China Southern Airlines', country: 'China', countryCode: 'CN', alliance: 'Independent' },
  { code: 'MU', icao: 'CES', name: 'China Eastern Airlines', country: 'China', countryCode: 'CN', alliance: 'SkyTeam' },
  { code: 'CA', icao: 'CCA', name: 'Air China', country: 'China', countryCode: 'CN', alliance: 'Star Alliance' },
  { code: 'HU', icao: 'CHH', name: 'Hainan Airlines', country: 'China', countryCode: 'CN', alliance: 'Independent' },
  { code: 'CX', icao: 'CPA', name: 'Cathay Pacific', country: 'Hong Kong', countryCode: 'HK', alliance: 'oneworld' },
  { code: 'HX', icao: 'CRK', name: 'Hong Kong Airlines', country: 'Hong Kong', countryCode: 'HK', alliance: 'Independent' },
  { code: 'JL', icao: 'JAL', name: 'Japan Airlines', country: 'Japan', countryCode: 'JP', alliance: 'oneworld' },
  { code: 'NH', icao: 'ANA', name: 'All Nippon Airways (ANA)', country: 'Japan', countryCode: 'JP', alliance: 'Star Alliance' },
  { code: 'KE', icao: 'KAL', name: 'Korean Air', country: 'South Korea', countryCode: 'KR', alliance: 'SkyTeam' },
  { code: 'OZ', icao: 'AAR', name: 'Asiana Airlines', country: 'South Korea', countryCode: 'KR', alliance: 'Star Alliance' },
  { code: 'BR', icao: 'EVA', name: 'EVA Air', country: 'Taiwan', countryCode: 'TW', alliance: 'Star Alliance' },
  { code: 'CI', icao: 'CAL', name: 'China Airlines', country: 'Taiwan', countryCode: 'TW', alliance: 'SkyTeam' },
  { code: 'VN', icao: 'HVN', name: 'Vietnam Airlines', country: 'Vietnam', countryCode: 'VN', alliance: 'SkyTeam' },
  { code: 'VJ', icao: 'VJC', name: 'VietJet Air', country: 'Vietnam', countryCode: 'VN', alliance: 'Independent' },
  { code: 'PR', icao: 'PAL', name: 'Philippine Airlines', country: 'Philippines', countryCode: 'PH', alliance: 'Independent' },
  { code: 'GA', icao: 'GIA', name: 'Garuda Indonesia', country: 'Indonesia', countryCode: 'ID', alliance: 'SkyTeam' },
  { code: 'ID', icao: 'BTK', name: 'Batik Air', country: 'Indonesia', countryCode: 'ID', alliance: 'Independent' },
  { code: 'BI', icao: 'RBA', name: 'Royal Brunei Airlines', country: 'Brunei', countryCode: 'BN', alliance: 'Independent' },
  { code: 'KC', icao: 'KZR', name: 'Air Astana', country: 'Kazakhstan', countryCode: 'KZ', alliance: 'Independent' },
  { code: 'HY', icao: 'UZB', name: 'Uzbekistan Airways', country: 'Uzbekistan', countryCode: 'UZ', alliance: 'Independent' },

  // Europe
  { code: 'TK', icao: 'THY', name: 'Turkish Airlines', country: 'Turkey', countryCode: 'TR', alliance: 'Star Alliance' },
  { code: 'PC', icao: 'PGT', name: 'Pegasus Airlines', country: 'Turkey', countryCode: 'TR', alliance: 'Independent' },
  { code: 'BA', icao: 'BAW', name: 'British Airways', country: 'United Kingdom', countryCode: 'GB', alliance: 'oneworld' },
  { code: 'VS', icao: 'VIR', name: 'Virgin Atlantic', country: 'United Kingdom', countryCode: 'GB', alliance: 'SkyTeam' },
  { code: 'LH', icao: 'DLH', name: 'Lufthansa', country: 'Germany', countryCode: 'DE', alliance: 'Star Alliance' },
  { code: 'LX', icao: 'SWR', name: 'SWISS International Air Lines', country: 'Switzerland', countryCode: 'CH', alliance: 'Star Alliance' },
  { code: 'OS', icao: 'AUA', name: 'Austrian Airlines', country: 'Austria', countryCode: 'AT', alliance: 'Star Alliance' },
  { code: 'AF', icao: 'AFR', name: 'Air France', country: 'France', countryCode: 'FR', alliance: 'SkyTeam' },
  { code: 'KL', icao: 'KLM', name: 'KLM Royal Dutch Airlines', country: 'Netherlands', countryCode: 'NL', alliance: 'SkyTeam' },
  { code: 'AZ', icao: 'ITY', name: 'ITA Airways', country: 'Italy', countryCode: 'IT', alliance: 'SkyTeam' },
  { code: 'IB', icao: 'IBE', name: 'Iberia', country: 'Spain', countryCode: 'ES', alliance: 'oneworld' },
  { code: 'AY', icao: 'FIN', name: 'Finnair', country: 'Finland', countryCode: 'FI', alliance: 'oneworld' },
  { code: 'SK', icao: 'SAS', name: 'Scandinavian Airlines (SAS)', country: 'Sweden', countryCode: 'SE', alliance: 'SkyTeam' },
  { code: 'TP', icao: 'TAP', name: 'TAP Air Portugal', country: 'Portugal', countryCode: 'PT', alliance: 'Star Alliance' },
  { code: 'LO', icao: 'LOT', name: 'LOT Polish Airlines', country: 'Poland', countryCode: 'PL', alliance: 'Star Alliance' },
  { code: 'SN', icao: 'BEL', name: 'Brussels Airlines', country: 'Belgium', countryCode: 'BE', alliance: 'Star Alliance' },
  { code: 'EI', icao: 'EIN', name: 'Aer Lingus', country: 'Ireland', countryCode: 'IE', alliance: 'Independent' },
  { code: 'FI', icao: 'ICE', name: 'Icelandair', country: 'Iceland', countryCode: 'IS', alliance: 'Independent' },
  { code: 'FR', icao: 'RYR', name: 'Ryanair', country: 'Ireland', countryCode: 'IE', alliance: 'Independent' },
  { code: 'U2', icao: 'EZY', name: 'easyJet', country: 'United Kingdom', countryCode: 'GB', alliance: 'Independent' },
  { code: 'W6', icao: 'WZZ', name: 'Wizz Air', country: 'Hungary', countryCode: 'HU', alliance: 'Independent' },
  { code: 'SU', icao: 'AFL', name: 'Aeroflot', country: 'Russia', countryCode: 'RU', alliance: 'Independent' },
  { code: 'B2', icao: 'BRU', name: 'Belavia', country: 'Belarus', countryCode: 'BY', alliance: 'Independent' },

  // Americas
  { code: 'AA', icao: 'AAL', name: 'American Airlines', country: 'United States', countryCode: 'US', alliance: 'oneworld' },
  { code: 'DL', icao: 'DAL', name: 'Delta Air Lines', country: 'United States', countryCode: 'US', alliance: 'SkyTeam' },
  { code: 'UA', icao: 'UAL', name: 'United Airlines', country: 'United States', countryCode: 'US', alliance: 'Star Alliance' },
  { code: 'AC', icao: 'ACA', name: 'Air Canada', country: 'Canada', countryCode: 'CA', alliance: 'Star Alliance' },
  { code: 'WS', icao: 'WJA', name: 'WestJet', country: 'Canada', countryCode: 'CA', alliance: 'Independent' },
  { code: 'AM', icao: 'AMX', name: 'Aeromexico', country: 'Mexico', countryCode: 'MX', alliance: 'SkyTeam' },
  { code: 'LA', icao: 'LAN', name: 'LATAM Airlines', country: 'Chile', countryCode: 'CL', alliance: 'Independent' },
  { code: 'AV', icao: 'AVA', name: 'Avianca', country: 'Colombia', countryCode: 'CO', alliance: 'Star Alliance' },
  { code: 'CM', icao: 'CMP', name: 'Copa Airlines', country: 'Panama', countryCode: 'PA', alliance: 'Star Alliance' },

  // Africa & Oceania
  { code: 'ET', icao: 'ETH', name: 'Ethiopian Airlines', country: 'Ethiopia', countryCode: 'ET', alliance: 'Star Alliance' },
  { code: 'MS', icao: 'MSR', name: 'EgyptAir', country: 'Egypt', countryCode: 'EG', alliance: 'Star Alliance' },
  { code: 'KQ', icao: 'KQA', name: 'Kenya Airways', country: 'Kenya', countryCode: 'KE', alliance: 'SkyTeam' },
  { code: 'SA', icao: 'SAA', name: 'South African Airways', country: 'South Africa', countryCode: 'ZA', alliance: 'Star Alliance' },
  { code: 'AT', icao: 'RAM', name: 'Royal Air Maroc', country: 'Morocco', countryCode: 'MA', alliance: 'oneworld' },
  { code: 'QF', icao: 'QFA', name: 'Qantas', country: 'Australia', countryCode: 'AU', alliance: 'oneworld' },
  { code: 'VA', icao: 'VOZ', name: 'Virgin Australia', country: 'Australia', countryCode: 'AU', alliance: 'Independent' },
  { code: 'NZ', icao: 'ANZ', name: 'Air New Zealand', country: 'New Zealand', countryCode: 'NZ', alliance: 'Star Alliance' },
  { code: 'FJ', icao: 'FJI', name: 'Fiji Airways', country: 'Fiji', countryCode: 'FJ', alliance: 'oneworld' },
];

export const IATA_AIRPORTS: IataAirportEntry[] = [
  // Bangladesh (All Domestic & International Hubs)
  { code: 'DAC', name: 'Hazrat Shahjalal International Airport', city: 'Dhaka', country: 'Bangladesh', countryCode: 'BD', region: 'Bangladesh', airlines: ['BG', 'BS', 'VQ', '2A', 'EK', 'QR', 'SQ', 'TK', 'EY', 'SV', 'GF', 'KU', 'J9', 'WY', 'OV', 'FZ', 'G9', 'MH', 'OD', 'AK', 'TG', 'UL', 'AI', '6E', 'CZ', 'MU', 'ET', 'MS'] },
  { code: 'CGP', name: 'Shah Amanat International Airport', city: 'Chattogram', country: 'Bangladesh', countryCode: 'BD', region: 'Bangladesh', airlines: ['BG', 'BS', 'VQ', '2A', 'FZ', 'G9', 'WY', 'OV', 'J9'] },
  { code: 'CXB', name: "Cox's Bazar Airport", city: "Cox's Bazar", country: 'Bangladesh', countryCode: 'BD', region: 'Bangladesh', airlines: ['BG', 'BS', 'VQ', '2A'] },
  { code: 'ZYL', name: 'Osmani International Airport', city: 'Sylhet', country: 'Bangladesh', countryCode: 'BD', region: 'Bangladesh', airlines: ['BG', 'BS', 'VQ', '2A', 'FZ'] },
  { code: 'JSR', name: 'Jashore Airport', city: 'Jashore', country: 'Bangladesh', countryCode: 'BD', region: 'Bangladesh', airlines: ['BG', 'BS', 'VQ', '2A'] },
  { code: 'RJH', name: 'Shah Makhdum Airport', city: 'Rajshahi', country: 'Bangladesh', countryCode: 'BD', region: 'Bangladesh', airlines: ['BG', 'BS', 'VQ'] },
  { code: 'SPD', name: 'Saidpur Airport', city: 'Saidpur', country: 'Bangladesh', countryCode: 'BD', region: 'Bangladesh', airlines: ['BG', 'BS', 'VQ', '2A'] },
  { code: 'BZL', name: 'Barishal Airport', city: 'Barishal', country: 'Bangladesh', countryCode: 'BD', region: 'Bangladesh', airlines: ['BG', 'BS'] },

  // Middle East
  { code: 'DXB', name: 'Dubai International Airport', city: 'Dubai', country: 'United Arab Emirates', countryCode: 'AE', region: 'Middle East', airlines: ['EK', 'FZ', 'BG', 'BS', 'BA', 'LH', 'SQ', 'QR', 'SV', 'AI', '6E', 'TK', 'AF', 'KL', 'QF'] },
  { code: 'AUH', name: 'Zayed International Airport', city: 'Abu Dhabi', country: 'United Arab Emirates', countryCode: 'AE', region: 'Middle East', airlines: ['EY', '3L', 'BG', 'BS', 'W6', 'AI', '6E', 'BA', 'LH'] },
  { code: 'SHJ', name: 'Sharjah International Airport', city: 'Sharjah', country: 'United Arab Emirates', countryCode: 'AE', region: 'Middle East', airlines: ['G9', 'BG', 'BS', '6E', 'IX', 'PK'] },
  { code: 'DOH', name: 'Hamad International Airport', city: 'Doha', country: 'Qatar', countryCode: 'QA', region: 'Middle East', airlines: ['QR', 'BG', 'BS', 'BA', 'AA', 'IB', 'AY', 'MH', 'UL', 'JL', 'AI'] },
  { code: 'JED', name: 'King Abdulaziz International Airport', city: 'Jeddah', country: 'Saudi Arabia', countryCode: 'SA', region: 'Middle East', airlines: ['SV', 'XY', 'BG', 'BS', 'EK', 'QR', 'TK', 'MS', 'PK', 'AI', 'MH', 'GA'] },
  { code: 'RUH', name: 'King Khalid International Airport', city: 'Riyadh', country: 'Saudi Arabia', countryCode: 'SA', region: 'Middle East', airlines: ['SV', 'XY', 'BG', 'BS', 'EK', 'QR', 'EY', 'TK', 'BA', 'LH', 'AF', 'MS'] },
  { code: 'DMM', name: 'King Fahd International Airport', city: 'Dammam', country: 'Saudi Arabia', countryCode: 'SA', region: 'Middle East', airlines: ['SV', 'XY', 'BG', 'EK', 'QR', 'GF', 'AI', '6E', 'TK'] },
  { code: 'MED', name: 'Prince Mohammad Bin Abdulaziz Airport', city: 'Madinah', country: 'Saudi Arabia', countryCode: 'SA', region: 'Middle East', airlines: ['SV', 'XY', 'BG', 'EK', 'QR', 'TK', 'MS', 'PK'] },
  { code: 'MCT', name: 'Muscat International Airport', city: 'Muscat', country: 'Oman', countryCode: 'OM', region: 'Middle East', airlines: ['WY', 'OV', 'BG', 'BS', 'EK', 'QR', 'EY', 'AI', 'IX', 'TK'] },
  { code: 'KWI', name: 'Kuwait International Airport', city: 'Kuwait City', country: 'Kuwait', countryCode: 'KW', region: 'Middle East', airlines: ['KU', 'J9', 'BG', 'BS', 'EK', 'QR', 'EY', 'TK', 'BA', 'LH'] },
  { code: 'BAH', name: 'Bahrain International Airport', city: 'Manama', country: 'Bahrain', countryCode: 'BH', region: 'Middle East', airlines: ['GF', 'EK', 'QR', 'EY', 'SV', 'BA', 'TK', 'AI'] },
  { code: 'AMM', name: 'Queen Alia International Airport', city: 'Amman', country: 'Jordan', countryCode: 'JO', region: 'Middle East', airlines: ['RJ', 'EK', 'QR', 'EY', 'TK', 'LH', 'BA', 'AF'] },
  { code: 'BEY', name: 'Rafic Hariri International Airport', city: 'Beirut', country: 'Lebanon', countryCode: 'LB', region: 'Middle East', airlines: ['ME', 'EK', 'QR', 'EY', 'TK', 'AF', 'LH'] },
  { code: 'SLL', name: 'Salalah Airport', city: 'Salalah', country: 'Oman', countryCode: 'OM', region: 'Middle East', airlines: ['WY', 'OV', 'QR', 'FZ', 'G9'] },

  // South Asia
  { code: 'CCU', name: 'Netaji Subhas Chandra Bose International Airport', city: 'Kolkata', country: 'India', countryCode: 'IN', region: 'South Asia', airlines: ['AI', '6E', 'UK', 'SG', 'IX', 'BG', 'BS', 'VQ', 'EK', 'QR', 'SQ', 'TG', 'UL'] },
  { code: 'DEL', name: 'Indira Gandhi International Airport', city: 'New Delhi', country: 'India', countryCode: 'IN', region: 'South Asia', airlines: ['AI', '6E', 'UK', 'SG', 'BG', 'EK', 'QR', 'EY', 'SQ', 'TG', 'BA', 'VS', 'LH', 'AF', 'KL', 'UA', 'AC', 'NH', 'JL'] },
  { code: 'BOM', name: 'Chhatrapati Shivaji Maharaj International Airport', city: 'Mumbai', country: 'India', countryCode: 'IN', region: 'South Asia', airlines: ['AI', '6E', 'UK', 'SG', 'EK', 'QR', 'EY', 'SQ', 'BA', 'VS', 'LH', 'AF', 'KL', 'DL', 'CX'] },
  { code: 'MAA', name: 'Chennai International Airport', city: 'Chennai', country: 'India', countryCode: 'IN', region: 'South Asia', airlines: ['AI', '6E', 'BS', 'EK', 'QR', 'SQ', 'MH', 'AK', 'UL', 'BA', 'LH'] },
  { code: 'BLR', name: 'Kempegowda International Airport', city: 'Bengaluru', country: 'India', countryCode: 'IN', region: 'South Asia', airlines: ['AI', '6E', 'EK', 'QR', 'EY', 'SQ', 'MH', 'BA', 'LH', 'AF', 'KL', 'JL', 'CX'] },
  { code: 'HYD', name: 'Rajiv Gandhi International Airport', city: 'Hyderabad', country: 'India', countryCode: 'IN', region: 'South Asia', airlines: ['AI', '6E', 'EK', 'QR', 'EY', 'SQ', 'MH', 'BA', 'LH'] },
  { code: 'CMB', name: 'Bandaranaike International Airport', city: 'Colombo', country: 'Sri Lanka', countryCode: 'LK', region: 'South Asia', airlines: ['UL', 'SQ', 'MH', 'AK', 'EK', 'QR', 'EY', 'TK', 'AI', '6E'] },
  { code: 'MLE', name: 'Velana International Airport', city: 'Male', country: 'Maldives', countryCode: 'MV', region: 'South Asia', airlines: ['BS', 'UL', 'SQ', 'EK', 'QR', 'EY', 'TK', 'BA', 'LH', 'AI', '6E'] },
  { code: 'KTM', name: 'Tribhuvan International Airport', city: 'Kathmandu', country: 'Nepal', countryCode: 'NP', region: 'South Asia', airlines: ['BG', 'AI', '6E', 'QR', 'FZ', 'G9', 'TK', 'TG', 'SQ', 'MH', 'CZ', 'CA'] },
  { code: 'KHI', name: 'Jinnah International Airport', city: 'Karachi', country: 'Pakistan', countryCode: 'PK', region: 'South Asia', airlines: ['PK', 'PA', 'EK', 'QR', 'EY', 'SV', 'TK', 'FZ', 'G9'] },
  { code: 'LHE', name: 'Allama Iqbal International Airport', city: 'Lahore', country: 'Pakistan', countryCode: 'PK', region: 'South Asia', airlines: ['PK', 'PA', 'EK', 'QR', 'EY', 'SV', 'TK', 'BA', 'VS'] },
  { code: 'ISB', name: 'Islamabad International Airport', city: 'Islamabad', country: 'Pakistan', countryCode: 'PK', region: 'South Asia', airlines: ['PK', 'PA', 'EK', 'QR', 'EY', 'SV', 'TK', 'BA', 'VS'] },
  { code: 'PBH', name: 'Paro International Airport', city: 'Paro', country: 'Bhutan', countryCode: 'BT', region: 'South Asia', airlines: ['BG', 'AI'] },

  // Asia Pacific
  { code: 'SIN', name: 'Singapore Changi Airport', city: 'Singapore', country: 'Singapore', countryCode: 'SG', region: 'Asia Pacific', airlines: ['SQ', 'TR', 'BG', 'BS', 'MH', 'AK', 'TG', 'CX', 'JL', 'NH', 'BA', 'QF', 'LH', 'AF', 'KL', 'UA', 'EK', 'QR'] },
  { code: 'KUL', name: 'Kuala Lumpur International Airport', city: 'Kuala Lumpur', country: 'Malaysia', countryCode: 'MY', region: 'Asia Pacific', airlines: ['MH', 'OD', 'AK', 'BG', 'BS', 'SQ', 'TG', 'EK', 'QR', 'EY', 'TK', 'BA', 'KL', 'CX', 'JL'] },
  { code: 'PEN', name: 'Penang International Airport', city: 'Penang', country: 'Malaysia', countryCode: 'MY', region: 'Asia Pacific', airlines: ['MH', 'AK', 'OD', 'SQ', 'TR', 'TG', 'CX'] },
  { code: 'BKK', name: 'Suvarnabhumi Airport', city: 'Bangkok', country: 'Thailand', countryCode: 'TH', region: 'Asia Pacific', airlines: ['TG', 'PG', 'BG', 'BS', 'SQ', 'MH', 'EK', 'QR', 'EY', 'TK', 'LH', 'LX', 'OS', 'AF', 'KL', 'CX', 'JL', 'NH', 'KE'] },
  { code: 'DMK', name: 'Don Mueang International Airport', city: 'Bangkok', country: 'Thailand', countryCode: 'TH', region: 'Asia Pacific', airlines: ['FD', 'SL', 'AK', 'OD', 'TR', 'VJ'] },
  { code: 'HKT', name: 'Phuket International Airport', city: 'Phuket', country: 'Thailand', countryCode: 'TH', region: 'Asia Pacific', airlines: ['TG', 'PG', 'FD', 'SQ', 'MH', 'AK', 'EK', 'QR', 'EY'] },
  { code: 'CAN', name: 'Guangzhou Baiyun International Airport', city: 'Guangzhou', country: 'China', countryCode: 'CN', region: 'Asia Pacific', airlines: ['CZ', 'BG', 'BS', 'MU', 'CA', 'SQ', 'TG', 'EK', 'QR', 'TK', 'AF', 'ET'] },
  { code: 'PEK', name: 'Beijing Capital International Airport', city: 'Beijing', country: 'China', countryCode: 'CN', region: 'Asia Pacific', airlines: ['CA', 'HU', 'MU', 'CZ', 'SQ', 'EK', 'QR', 'LH', 'AF', 'KL', 'JL', 'NH', 'KE', 'UA', 'AC'] },
  { code: 'PKX', name: 'Beijing Daxing International Airport', city: 'Beijing', country: 'China', countryCode: 'CN', region: 'Asia Pacific', airlines: ['CZ', 'MU', 'CA', 'BA', 'QR', 'EY', 'MH'] },
  { code: 'PVG', name: 'Shanghai Pudong International Airport', city: 'Shanghai', country: 'China', countryCode: 'CN', region: 'Asia Pacific', airlines: ['MU', 'CA', 'CZ', 'SQ', 'CX', 'JL', 'NH', 'KE', 'EK', 'QR', 'BA', 'VS', 'LH', 'AF', 'KL', 'AA', 'DL', 'UA'] },
  { code: 'KMG', name: 'Kunming Changshui International Airport', city: 'Kunming', country: 'China', countryCode: 'CN', region: 'Asia Pacific', airlines: ['MU', 'CZ', 'CA', 'TG', 'SQ'] },
  { code: 'HKG', name: 'Hong Kong International Airport', city: 'Hong Kong', country: 'Hong Kong', countryCode: 'HK', region: 'Asia Pacific', airlines: ['CX', 'HX', 'SQ', 'TG', 'MH', 'JL', 'NH', 'KE', 'EK', 'QR', 'BA', 'LH', 'LX', 'AF', 'KL', 'UA', 'AC', 'QF'] },
  { code: 'NRT', name: 'Narita International Airport', city: 'Tokyo', country: 'Japan', countryCode: 'JP', region: 'Asia Pacific', airlines: ['JL', 'NH', 'BG', 'SQ', 'TG', 'MH', 'CX', 'KE', 'OZ', 'EK', 'QR', 'ET', 'AA', 'DL', 'UA', 'AC', 'QF'] },
  { code: 'HND', name: 'Tokyo Haneda Airport', city: 'Tokyo', country: 'Japan', countryCode: 'JP', region: 'Asia Pacific', airlines: ['JL', 'NH', 'SQ', 'TG', 'CX', 'KE', 'OZ', 'EK', 'QR', 'BA', 'LH', 'AF', 'AY', 'AA', 'DL', 'UA', 'AC', 'QF'] },
  { code: 'KIX', name: 'Kansai International Airport', city: 'Osaka', country: 'Japan', countryCode: 'JP', region: 'Asia Pacific', airlines: ['JL', 'NH', 'SQ', 'TG', 'MH', 'CX', 'KE', 'OZ', 'EK', 'QR', 'AF', 'KL'] },
  { code: 'ICN', name: 'Incheon International Airport', city: 'Seoul', country: 'South Korea', countryCode: 'KR', region: 'Asia Pacific', airlines: ['KE', 'OZ', 'SQ', 'TG', 'MH', 'CX', 'JL', 'NH', 'EK', 'QR', 'EY', 'TK', 'LH', 'AF', 'KL', 'AA', 'DL', 'UA', 'AC', 'QF'] },
  { code: 'TPE', name: 'Taiwan Taoyuan International Airport', city: 'Taipei', country: 'Taiwan', countryCode: 'TW', region: 'Asia Pacific', airlines: ['BR', 'CI', 'CX', 'SQ', 'TG', 'MH', 'JL', 'NH', 'KE', 'EK', 'TK', 'KL', 'UA', 'AC'] },
  { code: 'SGN', name: 'Tan Son Nhat International Airport', city: 'Ho Chi Minh City', country: 'Vietnam', countryCode: 'VN', region: 'Asia Pacific', airlines: ['VN', 'VJ', 'SQ', 'TG', 'MH', 'AK', 'CX', 'JL', 'NH', 'KE', 'EK', 'QR', 'TK', 'AF'] },
  { code: 'HAN', name: 'Noi Bai International Airport', city: 'Hanoi', country: 'Vietnam', countryCode: 'VN', region: 'Asia Pacific', airlines: ['VN', 'VJ', 'SQ', 'TG', 'MH', 'AK', 'CX', 'JL', 'NH', 'KE', 'QR', 'TK'] },
  { code: 'MNL', name: 'Ninoy Aquino International Airport', city: 'Manila', country: 'Philippines', countryCode: 'PH', region: 'Asia Pacific', airlines: ['PR', 'SQ', 'MH', 'TG', 'CX', 'JL', 'NH', 'KE', 'EK', 'QR', 'EY', 'SV', 'TK', 'KL', 'UA', 'QF'] },
  { code: 'CGK', name: 'Soekarno-Hatta International Airport', city: 'Jakarta', country: 'Indonesia', countryCode: 'ID', region: 'Asia Pacific', airlines: ['GA', 'ID', 'SQ', 'MH', 'AK', 'TG', 'CX', 'JL', 'NH', 'KE', 'EK', 'QR', 'EY', 'SV', 'TK', 'KL', 'QF'] },
  { code: 'DPS', name: 'Ngurah Rai International Airport', city: 'Bali (Denpasar)', country: 'Indonesia', countryCode: 'ID', region: 'Asia Pacific', airlines: ['GA', 'ID', 'SQ', 'MH', 'AK', 'TG', 'CX', 'KE', 'EK', 'QR', 'TK', 'KL', 'QF', 'VA'] },
  { code: 'BWN', name: 'Brunei International Airport', city: 'Bandar Seri Begawan', country: 'Brunei', countryCode: 'BN', region: 'Asia Pacific', airlines: ['BI', 'SQ', 'MH', 'AK'] },
  { code: 'SYD', name: 'Sydney Kingsford Smith Airport', city: 'Sydney', country: 'Australia', countryCode: 'AU', region: 'Asia Pacific', airlines: ['QF', 'VA', 'SQ', 'MH', 'TG', 'CX', 'JL', 'NH', 'KE', 'EK', 'QR', 'EY', 'BA', 'UA', 'AC', 'AA', 'DL', 'NZ'] },
  { code: 'MEL', name: 'Melbourne Airport', city: 'Melbourne', country: 'Australia', countryCode: 'AU', region: 'Asia Pacific', airlines: ['QF', 'VA', 'SQ', 'MH', 'TG', 'CX', 'JL', 'EK', 'QR', 'EY', 'TK', 'UA', 'NZ'] },
  { code: 'AKL', name: 'Auckland Airport', city: 'Auckland', country: 'New Zealand', countryCode: 'NZ', region: 'Asia Pacific', airlines: ['NZ', 'QF', 'SQ', 'MH', 'CX', 'EK', 'QR', 'AA', 'DL', 'UA', 'AC', 'FJ'] },

  // Europe
  { code: 'LHR', name: 'London Heathrow Airport', city: 'London', country: 'United Kingdom', countryCode: 'GB', region: 'Europe', airlines: ['BA', 'VS', 'BG', 'EK', 'QR', 'EY', 'SV', 'SQ', 'TG', 'MH', 'TK', 'LH', 'LX', 'OS', 'AF', 'KL', 'IB', 'AY', 'SK', 'TP', 'EI', 'AA', 'DL', 'UA', 'AC', 'QF', 'CX', 'JL', 'NH', 'AI'] },
  { code: 'LGW', name: 'London Gatwick Airport', city: 'London', country: 'United Kingdom', countryCode: 'GB', region: 'Europe', airlines: ['BA', 'EK', 'QR', 'TK', 'U2', 'W6', 'TP', 'CA', 'MU', 'WS'] },
  { code: 'MAN', name: 'Manchester Airport', city: 'Manchester', country: 'United Kingdom', countryCode: 'GB', region: 'Europe', airlines: ['BA', 'VS', 'BG', 'EK', 'QR', 'EY', 'SV', 'SQ', 'TK', 'LH', 'AF', 'KL', 'FR', 'U2'] },
  { code: 'IST', name: 'Istanbul Airport', city: 'Istanbul', country: 'Turkey', countryCode: 'TR', region: 'Europe', airlines: ['TK', 'EK', 'QR', 'SV', 'SQ', 'MH', 'BA', 'LH', 'AF', 'KL', 'AZ', 'LO', 'KE'] },
  { code: 'SAW', name: 'Sabiha Gokcen International Airport', city: 'Istanbul', country: 'Turkey', countryCode: 'TR', region: 'Europe', airlines: ['PC', 'TK', 'FZ', 'G9', 'J9', 'XY', 'QR', 'EK'] },
  { code: 'CDG', name: 'Paris Charles de Gaulle Airport', city: 'Paris', country: 'France', countryCode: 'FR', region: 'Europe', airlines: ['AF', 'EK', 'QR', 'EY', 'SV', 'SQ', 'TG', 'CX', 'JL', 'NH', 'KE', 'TK', 'LH', 'BA', 'KL', 'AA', 'DL', 'UA', 'AC', 'AI'] },
  { code: 'FRA', name: 'Frankfurt Airport', city: 'Frankfurt', country: 'Germany', countryCode: 'DE', region: 'Europe', airlines: ['LH', 'SQ', 'TG', 'CX', 'JL', 'NH', 'KE', 'OZ', 'EK', 'QR', 'EY', 'SV', 'TK', 'BA', 'AF', 'KL', 'UA', 'AC', 'AA', 'DL', 'AI'] },
  { code: 'MUC', name: 'Munich Airport', city: 'Munich', country: 'Germany', countryCode: 'DE', region: 'Europe', airlines: ['LH', 'SQ', 'TG', 'NH', 'EK', 'QR', 'EY', 'TK', 'BA', 'AF', 'KL', 'UA', 'AC', 'DL'] },
  { code: 'AMS', name: 'Amsterdam Airport Schiphol', city: 'Amsterdam', country: 'Netherlands', countryCode: 'NL', region: 'Europe', airlines: ['KL', 'EK', 'QR', 'EY', 'SQ', 'CX', 'KE', 'TK', 'BA', 'LH', 'AF', 'DL', 'UA', 'AC', 'AI'] },
  { code: 'FCO', name: 'Leonardo da Vinci–Fiumicino Airport', city: 'Rome', country: 'Italy', countryCode: 'IT', region: 'Europe', airlines: ['AZ', 'BG', 'EK', 'QR', 'EY', 'SV', 'SQ', 'TG', 'TK', 'BA', 'LH', 'AF', 'KL', 'IB', 'AA', 'DL', 'UA', 'AC'] },
  { code: 'MXP', name: 'Milan Malpensa Airport', city: 'Milan', country: 'Italy', countryCode: 'IT', region: 'Europe', airlines: ['AZ', 'EK', 'QR', 'EY', 'SV', 'SQ', 'TK', 'BA', 'LH', 'AF', 'KL', 'AA', 'DL', 'UA'] },
  { code: 'MAD', name: 'Adolfo Suarez Madrid–Barajas Airport', city: 'Madrid', country: 'Spain', countryCode: 'ES', region: 'Europe', airlines: ['IB', 'EK', 'QR', 'EY', 'TK', 'BA', 'LH', 'AF', 'KL', 'AA', 'DL', 'UA', 'AM', 'LA', 'AV'] },
  { code: 'BCN', name: 'Josep Tarradellas Barcelona–El Prat Airport', city: 'Barcelona', country: 'Spain', countryCode: 'ES', region: 'Europe', airlines: ['IB', 'EK', 'QR', 'SQ', 'TK', 'BA', 'LH', 'AF', 'KL', 'AA', 'DL', 'UA', 'AC'] },
  { code: 'ZRH', name: 'Zurich Airport', city: 'Zurich', country: 'Switzerland', countryCode: 'CH', region: 'Europe', airlines: ['LX', 'LH', 'OS', 'EK', 'QR', 'EY', 'SQ', 'TG', 'CX', 'TK', 'BA', 'AF', 'KL', 'AA', 'DL', 'UA', 'AC'] },
  { code: 'GVA', name: 'Geneva Airport', city: 'Geneva', country: 'Switzerland', countryCode: 'CH', region: 'Europe', airlines: ['LX', 'BA', 'AF', 'KL', 'LH', 'EK', 'QR', 'EY', 'SV', 'TK', 'UA', 'AC'] },
  { code: 'VIE', name: 'Vienna International Airport', city: 'Vienna', country: 'Austria', countryCode: 'AT', region: 'Europe', airlines: ['OS', 'LH', 'LX', 'EK', 'QR', 'EY', 'BR', 'CA', 'NH', 'KE', 'TK', 'BA', 'AF', 'KL', 'AC'] },
  { code: 'BRU', name: 'Brussels Airport', city: 'Brussels', country: 'Belgium', countryCode: 'BE', region: 'Europe', airlines: ['SN', 'LH', 'EK', 'QR', 'EY', 'NH', 'TG', 'TK', 'BA', 'AF', 'KL', 'UA', 'AC', 'DL'] },
  { code: 'LIS', name: 'Humberto Delgado Airport', city: 'Lisbon', country: 'Portugal', countryCode: 'PT', region: 'Europe', airlines: ['TP', 'IB', 'EK', 'QR', 'TK', 'BA', 'LH', 'AF', 'KL', 'AA', 'DL', 'UA', 'AC', 'LA'] },
  { code: 'DUB', name: 'Dublin Airport', city: 'Dublin', country: 'Ireland', countryCode: 'IE', region: 'Europe', airlines: ['EI', 'FR', 'BA', 'LH', 'AF', 'KL', 'EK', 'QR', 'EY', 'TK', 'AA', 'DL', 'UA', 'AC'] },
  { code: 'HEL', name: 'Helsinki-Vantaa Airport', city: 'Helsinki', country: 'Finland', countryCode: 'FI', region: 'Europe', airlines: ['AY', 'SK', 'LH', 'BA', 'AF', 'KL', 'QR', 'TK', 'JL'] },
  { code: 'ARN', name: 'Stockholm Arlanda Airport', city: 'Stockholm', country: 'Sweden', countryCode: 'SE', region: 'Europe', airlines: ['SK', 'AY', 'LH', 'BA', 'AF', 'KL', 'EK', 'QR', 'TK', 'TG', 'UA', 'DL'] },
  { code: 'CPH', name: 'Copenhagen Airport', city: 'Copenhagen', country: 'Denmark', countryCode: 'DK', region: 'Europe', airlines: ['SK', 'LH', 'BA', 'AF', 'KL', 'EK', 'QR', 'SQ', 'TG', 'TK', 'AA', 'DL', 'AC'] },
  { code: 'OSL', name: 'Oslo Airport', city: 'Oslo', country: 'Norway', countryCode: 'NO', region: 'Europe', airlines: ['SK', 'LH', 'BA', 'AF', 'KL', 'EK', 'QR', 'TK', 'TG'] },
  { code: 'WAW', name: 'Warsaw Chopin Airport', city: 'Warsaw', country: 'Poland', countryCode: 'PL', region: 'Europe', airlines: ['LO', 'LH', 'BA', 'AF', 'KL', 'EK', 'QR', 'TK'] },
  { code: 'ATH', name: 'Athens International Airport', city: 'Athens', country: 'Greece', countryCode: 'GR', region: 'Europe', airlines: ['EK', 'QR', 'EY', 'SV', 'SQ', 'TK', 'BA', 'LH', 'AF', 'KL', 'AA', 'DL', 'UA', 'AC'] },
  { code: 'PRG', name: 'Vaclav Havel Airport Prague', city: 'Prague', country: 'Czech Republic', countryCode: 'CZ', region: 'Europe', airlines: ['LH', 'BA', 'AF', 'KL', 'EK', 'QR', 'TK', 'KE', 'BR'] },

  // Americas
  { code: 'JFK', name: 'John F. Kennedy International Airport', city: 'New York', country: 'United States', countryCode: 'US', region: 'Americas', airlines: ['AA', 'DL', 'UA', 'EK', 'QR', 'EY', 'SV', 'SQ', 'TK', 'BA', 'VS', 'LH', 'LX', 'AF', 'KL', 'CX', 'JL', 'NH', 'KE', 'OZ', 'AI'] },
  { code: 'EWR', name: 'Newark Liberty International Airport', city: 'Newark / New York', country: 'United States', countryCode: 'US', region: 'Americas', airlines: ['UA', 'AC', 'BA', 'VS', 'LH', 'LX', 'OS', 'AF', 'EK', 'SQ', 'TK', 'AI', 'TP'] },
  { code: 'IAD', name: 'Washington Dulles International Airport', city: 'Washington, D.C.', country: 'United States', countryCode: 'US', region: 'Americas', airlines: ['UA', 'AA', 'DL', 'EK', 'QR', 'EY', 'SV', 'TK', 'BA', 'VS', 'LH', 'AF', 'KL', 'NH', 'KE', 'ET', 'AI'] },
  { code: 'ORD', name: "O'Hare International Airport", city: 'Chicago', country: 'United States', countryCode: 'US', region: 'Americas', airlines: ['AA', 'UA', 'DL', 'AC', 'EK', 'QR', 'EY', 'TK', 'BA', 'LH', 'AF', 'KL', 'JL', 'NH', 'KE', 'AI'] },
  { code: 'LAX', name: 'Los Angeles International Airport', city: 'Los Angeles', country: 'United States', countryCode: 'US', region: 'Americas', airlines: ['AA', 'DL', 'UA', 'AC', 'EK', 'QR', 'SQ', 'CX', 'JL', 'NH', 'KE', 'OZ', 'BR', 'CI', 'QF', 'NZ', 'BA', 'VS', 'LH', 'AF', 'KL', 'TK'] },
  { code: 'SFO', name: 'San Francisco International Airport', city: 'San Francisco', country: 'United States', countryCode: 'US', region: 'Americas', airlines: ['UA', 'AA', 'DL', 'AC', 'EK', 'QR', 'SQ', 'CX', 'JL', 'NH', 'KE', 'BR', 'CI', 'QF', 'NZ', 'BA', 'VS', 'LH', 'AF', 'KL', 'TK', 'AI'] },
  { code: 'MIA', name: 'Miami International Airport', city: 'Miami', country: 'United States', countryCode: 'US', region: 'Americas', airlines: ['AA', 'DL', 'UA', 'EK', 'QR', 'TK', 'BA', 'VS', 'LH', 'AF', 'IB', 'LA', 'AV', 'CM'] },
  { code: 'DFW', name: 'Dallas/Fort Worth International Airport', city: 'Dallas', country: 'United States', countryCode: 'US', region: 'Americas', airlines: ['AA', 'DL', 'UA', 'EK', 'QR', 'TK', 'BA', 'LH', 'AF', 'JL', 'KE', 'QF'] },
  { code: 'ATL', name: 'Hartsfield–Jackson Atlanta International Airport', city: 'Atlanta', country: 'United States', countryCode: 'US', region: 'Americas', airlines: ['DL', 'AA', 'UA', 'QR', 'TK', 'BA', 'VS', 'LH', 'AF', 'KL', 'KE'] },
  { code: 'BOS', name: 'Boston Logan International Airport', city: 'Boston', country: 'United States', countryCode: 'US', region: 'Americas', airlines: ['DL', 'AA', 'UA', 'AC', 'EK', 'QR', 'EY', 'TK', 'BA', 'VS', 'LH', 'AF', 'KL', 'JL', 'KE', 'CX'] },
  { code: 'YYZ', name: 'Toronto Pearson International Airport', city: 'Toronto', country: 'Canada', countryCode: 'CA', region: 'Americas', airlines: ['AC', 'WS', 'BG', 'EK', 'QR', 'EY', 'SV', 'TK', 'BA', 'VS', 'LH', 'AF', 'KL', 'CX', 'JL', 'KE', 'BR', 'AI', 'PK'] },
  { code: 'YVR', name: 'Vancouver International Airport', city: 'Vancouver', country: 'Canada', countryCode: 'CA', region: 'Americas', airlines: ['AC', 'WS', 'SQ', 'CX', 'JL', 'NH', 'KE', 'BR', 'CI', 'BA', 'LH', 'AF', 'KL', 'QF', 'NZ', 'AI'] },
  { code: 'YUL', name: 'Montréal–Trudeau International Airport', city: 'Montreal', country: 'Canada', countryCode: 'CA', region: 'Americas', airlines: ['AC', 'WS', 'EK', 'QR', 'TK', 'BA', 'LH', 'AF', 'KL', 'LX', 'AT'] },
  { code: 'MEX', name: 'Mexico City International Airport', city: 'Mexico City', country: 'Mexico', countryCode: 'MX', region: 'Americas', airlines: ['AM', 'AA', 'DL', 'UA', 'AC', 'BA', 'LH', 'AF', 'KL', 'IB', 'LA', 'AV', 'EK', 'NH'] },
  { code: 'GRU', name: 'São Paulo/Guarulhos International Airport', city: 'São Paulo', country: 'Brazil', countryCode: 'BR', region: 'Americas', airlines: ['LA', 'AV', 'CM', 'AA', 'DL', 'UA', 'AC', 'EK', 'QR', 'TK', 'BA', 'LH', 'AF', 'KL', 'IB', 'TP', 'ET'] },

  // Africa
  { code: 'CAI', name: 'Cairo International Airport', city: 'Cairo', country: 'Egypt', countryCode: 'EG', region: 'Africa', airlines: ['MS', 'EK', 'QR', 'EY', 'SV', 'G9', 'KU', 'RJ', 'TK', 'BA', 'LH', 'AF', 'KL', 'ET'] },
  { code: 'ADD', name: 'Addis Ababa Bole International Airport', city: 'Addis Ababa', country: 'Ethiopia', countryCode: 'ET', region: 'Africa', airlines: ['ET', 'EK', 'QR', 'SV', 'TK', 'KQ'] },
  { code: 'NBO', name: 'Jomo Kenyatta International Airport', city: 'Nairobi', country: 'Kenya', countryCode: 'KE', region: 'Africa', airlines: ['KQ', 'ET', 'EK', 'QR', 'TK', 'BA', 'LH', 'KL'] },
  { code: 'JNB', name: 'O.R. Tambo International Airport', city: 'Johannesburg', country: 'South Africa', countryCode: 'ZA', region: 'Africa', airlines: ['SA', 'ET', 'KQ', 'EK', 'QR', 'SV', 'SQ', 'CX', 'TK', 'BA', 'VS', 'LH', 'AF', 'KL', 'QF', 'UA', 'DL'] },
  { code: 'CMN', name: 'Mohammed V International Airport', city: 'Casablanca', country: 'Morocco', countryCode: 'MA', region: 'Africa', airlines: ['AT', 'EK', 'QR', 'SV', 'TK', 'AF', 'IB', 'LH', 'AC'] },
];

export const HOTEL_DESTINATIONS: HotelDestinationEntry[] = [
  // Bangladesh
  { city: "Cox's Bazar", country: 'Bangladesh', countryCode: 'BD', airportCode: 'CXB', popularAreas: 'Marine Drive, Kolatoli Beach, Inani, Himchhari', region: 'Bangladesh' },
  { city: 'Dhaka', country: 'Bangladesh', countryCode: 'BD', airportCode: 'DAC', popularAreas: 'Gulshan, Banani, Baridhara, Uttara, Dhanmondi', region: 'Bangladesh' },
  { city: 'Sylhet', country: 'Bangladesh', countryCode: 'BD', airportCode: 'ZYL', popularAreas: 'Sreemangal, Jaflong, Shahjalal Upashahar', region: 'Bangladesh' },
  { city: 'Chattogram', country: 'Bangladesh', countryCode: 'BD', airportCode: 'CGP', popularAreas: 'Agrabad, Patenga, Nasirabad, GEC Circle', region: 'Bangladesh' },
  { city: 'Bandarban', country: 'Bangladesh', countryCode: 'BD', airportCode: 'CGP', popularAreas: 'Nilgiri, Chimbuk, Nilachal, Boga Lake', region: 'Bangladesh' },
  { city: 'Rangamati', country: 'Bangladesh', countryCode: 'BD', airportCode: 'CGP', popularAreas: 'Kaptai Lake, Sajek Valley, Hanging Bridge', region: 'Bangladesh' },
  { city: 'Kuakata', country: 'Bangladesh', countryCode: 'BD', airportCode: 'BZL', popularAreas: 'Kuakata Sea Beach, Lebur Char', region: 'Bangladesh' },
  { city: 'Khulna', country: 'Bangladesh', countryCode: 'BD', airportCode: 'JSR', popularAreas: 'Sundarbans Gateway, Shib Bari, Mongla', region: 'Bangladesh' },
  { city: 'Rajshahi', country: 'Bangladesh', countryCode: 'BD', airportCode: 'RJH', popularAreas: 'Padma Garden, Shaheb Bazar', region: 'Bangladesh' },

  // Middle East
  { city: 'Dubai', country: 'United Arab Emirates', countryCode: 'AE', airportCode: 'DXB', popularAreas: 'Downtown Dubai, Palm Jumeirah, Dubai Marina, Deira', region: 'Middle East' },
  { city: 'Abu Dhabi', country: 'United Arab Emirates', countryCode: 'AE', airportCode: 'AUH', popularAreas: 'Yas Island, Corniche, Saadiyat Island', region: 'Middle East' },
  { city: 'Doha', country: 'Qatar', countryCode: 'QA', airportCode: 'DOH', popularAreas: 'West Bay, The Pearl-Qatar, Souq Waqif, Lusail', region: 'Middle East' },
  { city: 'Makkah', country: 'Saudi Arabia', countryCode: 'SA', airportCode: 'JED', popularAreas: 'Al Haram Clock Tower, Ajyad, Ibrahim Al Khalil', region: 'Middle East' },
  { city: 'Madinah', country: 'Saudi Arabia', countryCode: 'SA', airportCode: 'MED', popularAreas: 'Al-Masjid an-Nabawi, Central Area, Quba', region: 'Middle East' },
  { city: 'Jeddah', country: 'Saudi Arabia', countryCode: 'SA', airportCode: 'JED', popularAreas: 'Al Corniche, Al Balad, Red Sea Mall', region: 'Middle East' },
  { city: 'Riyadh', country: 'Saudi Arabia', countryCode: 'SA', airportCode: 'RUH', popularAreas: 'Olaya District, Diplomatic Quarter, Boulevard World', region: 'Middle East' },
  { city: 'Muscat', country: 'Oman', countryCode: 'OM', airportCode: 'MCT', popularAreas: 'Al Qurum, Mutrah Corniche, Al Mouj', region: 'Middle East' },

  // South Asia
  { city: 'Kolkata', country: 'India', countryCode: 'IN', airportCode: 'CCU', popularAreas: 'Park Street, New Town, Salt Lake, Esplanade', region: 'South Asia' },
  { city: 'New Delhi', country: 'India', countryCode: 'IN', airportCode: 'DEL', popularAreas: 'Connaught Place, Aerocity, Chanakyapuri', region: 'South Asia' },
  { city: 'Mumbai', country: 'India', countryCode: 'IN', airportCode: 'BOM', popularAreas: 'Colaba, Bandra, Juhu Beach, BKC', region: 'South Asia' },
  { city: 'Goa', country: 'India', countryCode: 'IN', airportCode: 'GOI', popularAreas: 'Calangute, Baga Beach, Candolim, Panaji', region: 'South Asia' },
  { city: 'Kathmandu', country: 'Nepal', countryCode: 'NP', airportCode: 'KTM', popularAreas: 'Thamel, Durbar Marg, Boudhanath, Pokhara', region: 'South Asia' },
  { city: 'Colombo', country: 'Sri Lanka', countryCode: 'LK', airportCode: 'CMB', popularAreas: 'Galle Face, Cinnamon Gardens, Mount Lavinia', region: 'South Asia' },
  { city: 'Male', country: 'Maldives', countryCode: 'MV', airportCode: 'MLE', popularAreas: 'North Male Atoll, Maafushi, Hulhumale', region: 'South Asia' },

  // Asia Pacific
  { city: 'Bangkok', country: 'Thailand', countryCode: 'TH', airportCode: 'BKK', popularAreas: 'Sukhumvit, Siam, Silom, Riverside, Pratunam', region: 'Asia Pacific' },
  { city: 'Phuket', country: 'Thailand', countryCode: 'TH', airportCode: 'HKT', popularAreas: 'Patong Beach, Kata, Karon, Kamala', region: 'Asia Pacific' },
  { city: 'Kuala Lumpur', country: 'Malaysia', countryCode: 'MY', airportCode: 'KUL', popularAreas: 'KLCC Petronas, Bukit Bintang, KL Sentral', region: 'Asia Pacific' },
  { city: 'Langkawi', country: 'Malaysia', countryCode: 'MY', airportCode: 'LGK', popularAreas: 'Pantai Cenang, Kuah, Tanjung Rhu', region: 'Asia Pacific' },
  { city: 'Singapore', country: 'Singapore', countryCode: 'SG', airportCode: 'SIN', popularAreas: 'Marina Bay, Orchard Road, Sentosa, Bugis', region: 'Asia Pacific' },
  { city: 'Bali (Denpasar)', country: 'Indonesia', countryCode: 'ID', airportCode: 'DPS', popularAreas: 'Seminyak, Ubud, Nusa Dua, Kuta, Canggu', region: 'Asia Pacific' },
  { city: 'Jakarta', country: 'Indonesia', countryCode: 'ID', airportCode: 'CGK', popularAreas: 'SCBD, Menteng, Thamrin, Kemang', region: 'Asia Pacific' },
  { city: 'Tokyo', country: 'Japan', countryCode: 'JP', airportCode: 'HND', popularAreas: 'Shinjuku, Ginza, Shibuya, Asakusa, Tokyo Station', region: 'Asia Pacific' },
  { city: 'Kyoto', country: 'Japan', countryCode: 'JP', airportCode: 'KIX', popularAreas: 'Gion, Arashiyama, Kyoto Station', region: 'Asia Pacific' },
  { city: 'Seoul', country: 'South Korea', countryCode: 'KR', airportCode: 'ICN', popularAreas: 'Myeongdong, Gangnam, Hongdae, Insadong', region: 'Asia Pacific' },
  { city: 'Hong Kong', country: 'Hong Kong', countryCode: 'HK', airportCode: 'HKG', popularAreas: 'Tsim Sha Tsui, Central, Causeway Bay', region: 'Asia Pacific' },
  { city: 'Guangzhou', country: 'China', countryCode: 'CN', airportCode: 'CAN', popularAreas: 'Tianhe CBD, Yuexiu, Pazhou Canton Fair', region: 'Asia Pacific' },
  { city: 'Shanghai', country: 'China', countryCode: 'CN', airportCode: 'PVG', popularAreas: 'The Bund, Lujiazui, French Concession', region: 'Asia Pacific' },
  { city: 'Beijing', country: 'China', countryCode: 'CN', airportCode: 'PEK', popularAreas: 'Wangfujing, Chaoyang CBD, Sanlitun', region: 'Asia Pacific' },
  { city: 'Hanoi', country: 'Vietnam', countryCode: 'VN', airportCode: 'HAN', popularAreas: 'Old Quarter, Hoan Kiem Lake, West Lake', region: 'Asia Pacific' },
  { city: 'Ho Chi Minh City', country: 'Vietnam', countryCode: 'VN', airportCode: 'SGN', popularAreas: 'District 1, Ben Thanh, Nguyen Hue', region: 'Asia Pacific' },
  { city: 'Sydney', country: 'Australia', countryCode: 'AU', airportCode: 'SYD', popularAreas: 'Circular Quay, Darling Harbour, Bondi Beach', region: 'Asia Pacific' },
  { city: 'Melbourne', country: 'Australia', countryCode: 'AU', airportCode: 'MEL', popularAreas: 'CBD Southbank, Docklands, St Kilda', region: 'Asia Pacific' },

  // Europe
  { city: 'Istanbul', country: 'Turkey', countryCode: 'TR', airportCode: 'IST', popularAreas: 'Taksim, Sultanahmet, Bosphorus, Besiktas', region: 'Europe' },
  { city: 'London', country: 'United Kingdom', countryCode: 'GB', airportCode: 'LHR', popularAreas: 'Mayfair, Westminster, Kensington, Canary Wharf', region: 'Europe' },
  { city: 'Manchester', country: 'United Kingdom', countryCode: 'GB', airportCode: 'MAN', popularAreas: 'Spinningfields, Northern Quarter, Piccadilly', region: 'Europe' },
  { city: 'Paris', country: 'France', countryCode: 'FR', airportCode: 'CDG', popularAreas: 'Champs-Elysees, Le Marais, Louvre, Eiffel Tower', region: 'Europe' },
  { city: 'Rome', country: 'Italy', countryCode: 'IT', airportCode: 'FCO', popularAreas: 'Centro Storico, Piazza Navona, Termini', region: 'Europe' },
  { city: 'Milan', country: 'Italy', countryCode: 'IT', airportCode: 'MXP', popularAreas: 'Duomo, Brera, Porta Nuova', region: 'Europe' },
  { city: 'Zurich', country: 'Switzerland', countryCode: 'CH', airportCode: 'ZRH', popularAreas: 'Bahnhofstrasse, Lake Zurich, Old Town', region: 'Europe' },
  { city: 'Amsterdam', country: 'Netherlands', countryCode: 'NL', airportCode: 'AMS', popularAreas: 'Canal Ring, Museumplein, Dam Square', region: 'Europe' },
  { city: 'Frankfurt', country: 'Germany', countryCode: 'DE', airportCode: 'FRA', popularAreas: 'Innenstadt, Messe, Sachsenhausen', region: 'Europe' },
  { city: 'Barcelona', country: 'Spain', countryCode: 'ES', airportCode: 'BCN', popularAreas: 'Eixample, Gothic Quarter, Barceloneta', region: 'Europe' },
  { city: 'Madrid', country: 'Spain', countryCode: 'ES', airportCode: 'MAD', popularAreas: 'Salamanca, Sol, Gran Via', region: 'Europe' },
  { city: 'Vienna', country: 'Austria', countryCode: 'AT', airportCode: 'VIE', popularAreas: 'Innere Stadt, Ringstrasse, Belvedere', region: 'Europe' },
  { city: 'Athens', country: 'Greece', countryCode: 'GR', airportCode: 'ATH', popularAreas: 'Plaka, Syntagma, Acropolis', region: 'Europe' },

  // Americas & Africa
  { city: 'New York', country: 'United States', countryCode: 'US', airportCode: 'JFK', popularAreas: 'Midtown Manhattan, Times Square, SoHo, Financial District', region: 'Americas' },
  { city: 'Los Angeles', country: 'United States', countryCode: 'US', airportCode: 'LAX', popularAreas: 'Beverly Hills, Santa Monica, Downtown LA', region: 'Americas' },
  { city: 'Toronto', country: 'Canada', countryCode: 'CA', airportCode: 'YYZ', popularAreas: 'Downtown Toronto, Yorkville, Harbourfront', region: 'Americas' },
  { city: 'Vancouver', country: 'Canada', countryCode: 'CA', airportCode: 'YVR', popularAreas: 'Coal Harbour, Gastown, Yaletown', region: 'Americas' },
  { city: 'Cairo', country: 'Egypt', countryCode: 'EG', airportCode: 'CAI', popularAreas: 'Zamalek, Nile Corniche, Giza Pyramids', region: 'Africa' },
];

export function findAirlineByCode(code: string): IataAirline | undefined {
  const target = (code || '').trim().toUpperCase();
  return IATA_AIRLINES.find((a) => a.code === target || a.icao === target);
}

export function findAirportByCode(code: string): IataAirportEntry | undefined {
  const target = (code || '').trim().toUpperCase();
  return IATA_AIRPORTS.find((a) => a.code === target);
}

export function searchIataAirlines(query: string, limit = 40): IataAirline[] {
  const q = (query || '').trim().toLowerCase();
  if (!q) return IATA_AIRLINES.slice(0, limit);
  const scored = IATA_AIRLINES.map((airline) => {
    const code = airline.code.toLowerCase();
    const icao = airline.icao.toLowerCase();
    const name = airline.name.toLowerCase();
    const country = airline.country.toLowerCase();
    let score = 0;
    if (code === q || icao === q) score = 100;
    else if (code.startsWith(q)) score = 90;
    else if (name.startsWith(q)) score = 80;
    else if (country.startsWith(q)) score = 70;
    else if (name.includes(q) || country.includes(q) || icao.includes(q)) score = 50;
    return { airline, score };
  })
    .filter((entry) => entry.score > 0)
    .sort((a, b) => b.score - a.score || a.airline.name.localeCompare(b.airline.name));
  return scored.slice(0, limit).map((e) => e.airline);
}

export interface AirportAndAirlineSearchResult {
  matchedAirlines: IataAirline[];
  airports: IataAirportEntry[];
}

export function searchIataAirportsAndAirlines(query: string, limit = 40): AirportAndAirlineSearchResult {
  const q = (query || '').trim().toLowerCase();
  if (!q) {
    return {
      matchedAirlines: [],
      airports: IATA_AIRPORTS.slice(0, limit),
    };
  }

  const matchedAirlines = searchIataAirlines(q, 10);
  const matchedAirlineCodes = new Set(matchedAirlines.map((a) => a.code));

  const scoredAirports = IATA_AIRPORTS.map((airport) => {
    const code = airport.code.toLowerCase();
    const city = airport.city.toLowerCase();
    const country = airport.country.toLowerCase();
    const name = airport.name.toLowerCase();
    let score = 0;

    if (code === q) score = 120;
    else if (code.startsWith(q)) score = 100;
    else if (city.startsWith(q)) score = 90;
    else if (country.startsWith(q)) score = 80;
    else if (city.includes(q) || name.includes(q) || country.includes(q)) score = 65;

    // Also include airports served by any matched airline (e.g., typing "EK" or "Emirates" shows EK hubs & destinations!)
    const servesMatchedAirline = airport.airlines.some((ac) => matchedAirlineCodes.has(ac));
    if (servesMatchedAirline) {
      score = Math.max(score, 55);
      // Boost primary country hub of matched airline
      if (matchedAirlines.some((ma) => ma.countryCode === airport.countryCode)) {
        score += 20;
      }
    }

    return { airport, score };
  })
    .filter((entry) => entry.score > 0)
    .sort((a, b) => b.score - a.score || a.airport.city.localeCompare(b.airport.city));

  return {
    matchedAirlines,
    airports: scoredAirports.slice(0, limit).map((e) => e.airport),
  };
}

export function searchHotelDestinations(query: string, limit = 40): HotelDestinationEntry[] {
  const q = (query || '').trim().toLowerCase();
  if (!q) return HOTEL_DESTINATIONS.slice(0, limit);
  const scored = HOTEL_DESTINATIONS.map((dest) => {
    const city = dest.city.toLowerCase();
    const country = dest.country.toLowerCase();
    const airportCode = dest.airportCode.toLowerCase();
    const areas = dest.popularAreas.toLowerCase();
    let score = 0;
    if (city === q || airportCode === q) score = 100;
    else if (city.startsWith(q)) score = 90;
    else if (country.startsWith(q)) score = 80;
    else if (airportCode.startsWith(q)) score = 75;
    else if (city.includes(q) || country.includes(q) || areas.includes(q)) score = 55;
    return { dest, score };
  })
    .filter((entry) => entry.score > 0)
    .sort((a, b) => b.score - a.score || a.dest.city.localeCompare(b.dest.city));
  return scored.slice(0, limit).map((e) => e.dest);
}
