import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Building2,
  Calendar as CalendarIcon,
  ChevronLeft,
  ChevronRight,
  MapPin,
  Plane,
  Search,
  Sparkles,
  X,
} from 'lucide-react';
import {
  ensureGlobalAirportsLoaded,
  findAirlineByCode,
  findAirportByCode,
  getGlobalAirportsCount,
  HOTEL_DESTINATIONS,
  IATA_AIRLINES,
  isGlobalAirportsDirectoryLoaded,
  searchHotelDestinations,
  searchIataAirlines,
  searchIataAirportsAndAirlines,
  subscribeGlobalAirports,
  type IataAirline,
  type IataAirportEntry,
} from '../lib/iataDirectory';
import { AirlineLogo, CountryFlag } from './AirlineLogo';
import { InlineSpinner } from './BrandEmblems';

// --- Shared Outside-Click Hook ---
function useClickOutside(ref: React.RefObject<HTMLElement | null>, active: boolean, onClose: () => void) {
  useEffect(() => {
    if (!active) return;
    const handlePointer = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) {
        onClose();
      }
    };
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    document.addEventListener('mousedown', handlePointer);
    document.addEventListener('keydown', handleKey);
    return () => {
      document.removeEventListener('mousedown', handlePointer);
      document.removeEventListener('keydown', handleKey);
    };
  }, [ref, active, onClose]);
}

// --- 1. Flight Airport + Airline Combobox ---

interface FlightLocationComboboxProps {
  value: string;
  onChange: (code: string, airport?: IataAirportEntry) => void;
  label?: string;
  placeholder?: string;
  excludeCode?: string;
  variant?: 'hero' | 'header' | 'compact';
  className?: string;
}

export function FlightLocationCombobox({
  value,
  onChange,
  label,
  placeholder = 'Airport, city, country or airline code...',
  excludeCode,
  variant = 'hero',
  className = '',
}: FlightLocationComboboxProps) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [airlineFilter, setAirlineFilter] = useState<string>('');
  const [airportsTotal, setAirportsTotal] = useState<number>(() => getGlobalAirportsCount());
  const [airportsLoading, setAirportsLoading] = useState<boolean>(() => !isGlobalAirportsDirectoryLoaded());
  const wrapperRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  useClickOutside(wrapperRef, open, () => setOpen(false));

  useEffect(() => {
    const unsub = subscribeGlobalAirports(() => {
      setAirportsTotal(getGlobalAirportsCount());
      setAirportsLoading(false);
    });
    if (!isGlobalAirportsDirectoryLoaded()) {
      void ensureGlobalAirportsLoaded().then((cnt) => {
        setAirportsTotal(cnt);
        setAirportsLoading(false);
      });
    }
    return unsub;
  }, []);

  useEffect(() => {
    if (open) {
      if (!isGlobalAirportsDirectoryLoaded()) {
        setAirportsLoading(true);
        void ensureGlobalAirportsLoaded().then((cnt) => {
          setAirportsTotal(cnt);
          setAirportsLoading(false);
        });
      }
      setTimeout(() => inputRef.current?.focus(), 20);
    } else {
      setQuery('');
      setAirlineFilter('');
    }
  }, [open]);

  const selectedAirport = useMemo(() => findAirportByCode(value), [value, airportsTotal]);

  const { matchedAirlines, airports } = useMemo(() => {
    const res = searchIataAirportsAndAirlines(query, 80);
    const filteredByExclude = res.airports.filter(
      (a) => !excludeCode || a.code.toUpperCase() !== excludeCode.toUpperCase(),
    );
    const finalAirports = airlineFilter
      ? filteredByExclude.filter((a) => a.airlines.includes(airlineFilter))
      : filteredByExclude;
    return {
      matchedAirlines: res.matchedAirlines,
      airports: finalAirports,
    };
  }, [query, excludeCode, airlineFilter, airportsTotal]);

  const isHeader = variant === 'header';
  const isCompact = variant === 'compact';

  return (
    <div ref={wrapperRef} className={`relative ${className}`}>
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        className={
          isHeader
            ? 'mti-search-box-header w-full rounded-xl bg-white/10 border border-white/20 px-3 py-2 text-left cursor-pointer'
            : isCompact
              ? 'mti-search-box w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-left cursor-pointer'
              : 'mti-search-box w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-left cursor-pointer'
        }
      >
        {label && (
          <span
            className={`block text-[10px] font-bold uppercase tracking-wide mb-0.5 ${
              isHeader ? 'text-blue-200' : 'text-slate-400'
            }`}
          >
            {label}
          </span>
        )}
        <div className="flex items-center justify-between gap-2 min-w-0">
          <div className="flex items-center gap-2 min-w-0">
            {selectedAirport && (
              <CountryFlag
                countryCode={selectedAirport.countryCode}
                countryName={selectedAirport.country}
                size="sm"
              />
            )}
            <div className="min-w-0">
              <div
                className={`text-sm font-extrabold truncate flex items-center gap-1.5 ${
                  isHeader ? 'text-white' : 'text-[#00026E]'
                }`}
              >
                <span className="truncate">{selectedAirport?.city || value || 'Select Airport'}</span>
                <span
                  className={`font-mono text-[11px] font-extrabold px-1.5 py-0.5 rounded shrink-0 ${
                    isHeader
                      ? 'bg-[#FCCD03] text-[#00026E]'
                      : 'bg-[#00026E]/8 text-[#00026E]'
                  }`}
                >
                  {value || 'IATA'}
                </span>
              </div>
              {!isCompact && (
                <p
                  className={`text-[11px] truncate mt-0.5 ${
                    isHeader ? 'text-blue-200/90' : 'text-slate-500'
                  }`}
                >
                  {selectedAirport
                    ? `${selectedAirport.code}, ${selectedAirport.name}`
                    : 'Choose IATA airport'}
                </p>
              )}
            </div>
          </div>
        </div>
      </button>

      {open && (
        <div className="mti-dropdown-enter absolute left-0 top-full mt-2 z-50 w-[min(94vw,430px)] rounded-2xl bg-white border border-slate-200 shadow-2xl overflow-hidden text-slate-900">
          {/* Search input header */}
          <div className="p-3 bg-slate-50 border-b border-slate-200">
            <div className="relative">
              <Search className="h-4 w-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                ref={inputRef}
                type="text"
                value={query}
                onChange={(e) => {
                  setQuery(e.target.value);
                  setAirlineFilter('');
                }}
                placeholder={placeholder}
                className="w-full rounded-xl border border-slate-200 bg-white pl-9 pr-8 py-2 text-xs font-semibold text-slate-800 placeholder:text-slate-400 focus:outline-none focus:border-[#00026E]"
              />
              {query && (
                <button
                  type="button"
                  onClick={() => {
                    setQuery('');
                    setAirlineFilter('');
                  }}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 cursor-pointer"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              )}
            </div>

            {/* Matched Airlines quick-filter chips */}
            {matchedAirlines.length > 0 && (
              <div className="mt-2 pt-2 border-t border-slate-200/80">
                <p className="text-[10px] font-bold uppercase tracking-wide text-slate-500 mb-1.5 flex items-center gap-1">
                  <Plane className="h-3 w-3 text-[#00026E]" /> IATA Airlines Found (click to filter airports)
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {matchedAirlines.slice(0, 6).map((al) => {
                    const isActive = airlineFilter === al.code;
                    return (
                      <button
                        key={`${al.code}-${al.icao}-${al.name}`}
                        type="button"
                        onClick={() => setAirlineFilter(isActive ? '' : al.code)}
                        className={`inline-flex items-center gap-1.5 rounded-lg border px-2 py-1 text-[11px] font-bold transition-all cursor-pointer ${
                          isActive
                            ? 'bg-[#00026E] text-white border-[#00026E]'
                            : 'bg-white text-slate-800 border-slate-200 hover:border-[#00026E]/60'
                        }`}
                      >
                        <AirlineLogo code={al.code} name={al.name} size="xs" />
                        <CountryFlag countryCode={al.countryCode} countryName={al.country} size="sm" />
                        <span>{al.name}</span>
                        <span className="font-mono text-[10px] opacity-75">({al.code})</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </div>

          {/* Scrollable Airport list */}
          <div className="max-h-72 overflow-y-auto divide-y divide-slate-100">
            {airports.length === 0 ? (
              <div className="p-6 text-center text-xs text-slate-500">
                No matching IATA airport or airline found for &ldquo;{query}&rdquo;.
              </div>
            ) : (
              airports.map((airport) => {
                const isSelected = airport.code.toUpperCase() === value.toUpperCase();
                return (
                  <button
                    key={airport.code}
                    type="button"
                    onClick={() => {
                      onChange(airport.code, airport);
                      setOpen(false);
                    }}
                    className={`w-full px-3.5 py-2.5 text-left flex items-start justify-between gap-3 transition-all cursor-pointer ${
                      isSelected ? 'bg-[#FCCD03]/18' : 'hover:bg-blue-50/50 hover:pl-4'
                    }`}
                  >
                    <div className="flex items-start gap-2.5 min-w-0">
                      <div className="mt-0.5">
                        <CountryFlag countryCode={airport.countryCode} countryName={airport.country} size="md" />
                      </div>
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span className="text-xs font-extrabold text-[#00026E]">{airport.city}</span>
                          <span className="text-[11px] font-semibold text-slate-500">· {airport.country}</span>
                        </div>
                        <p className="text-[11px] text-slate-600 truncate">{airport.name}</p>
                        {airport.airlines.length > 0 && (
                          <div className="mt-1 flex items-center gap-1 flex-wrap">
                            {airport.airlines.slice(0, 5).map((ac) => (
                              <AirlineLogo key={ac} code={ac} size="xs" />
                            ))}
                            {airport.airlines.length > 5 && (
                              <span className="text-[10px] font-bold text-slate-400 ml-0.5">
                                +{airport.airlines.length - 5} carriers
                              </span>
                            )}
                          </div>
                        )}
                      </div>
                    </div>
                    <span
                      className={`font-mono text-xs font-extrabold px-2 py-1 rounded-lg shrink-0 ${
                        isSelected
                          ? 'bg-[#00026E] text-[#FCCD03]'
                          : 'bg-slate-100 text-[#00026E]'
                      }`}
                    >
                      {airport.code}
                    </span>
                  </button>
                );
              })
            )}
          </div>
          <div className="px-3.5 py-2 bg-slate-50 border-t border-slate-200 flex items-center justify-between text-[10px] font-semibold text-slate-500">
            <span>
              {airportsTotal.toLocaleString()} Global IATA Airports · {IATA_AIRLINES.length} Airlines
            </span>
            {airportsLoading && (
              <span className="inline-flex items-center gap-1 text-[#00026E]">
                <InlineSpinner size="xs" tone="navy" /> Indexing global codes...
              </span>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

// --- 2. Hotel Destination Combobox ---

interface HotelDestinationComboboxProps {
  value: string;
  onChange: (city: string) => void;
  label?: string;
  placeholder?: string;
  variant?: 'hero' | 'header';
  className?: string;
}

export function HotelDestinationCombobox({
  value,
  onChange,
  label,
  placeholder = 'City, country, resort district or airport code...',
  variant = 'hero',
  className = '',
}: HotelDestinationComboboxProps) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const wrapperRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  useClickOutside(wrapperRef, open, () => setOpen(false));

  useEffect(() => {
    if (open) {
      setTimeout(() => inputRef.current?.focus(), 20);
    } else {
      setQuery('');
    }
  }, [open]);

  const currentMatch = useMemo(() => {
    const q = (value || '').trim().toLowerCase();
    return HOTEL_DESTINATIONS.find((d) => d.city.toLowerCase() === q);
  }, [value]);

  const results = useMemo(() => searchHotelDestinations(query, 45), [query]);
  const isHeader = variant === 'header';

  return (
    <div ref={wrapperRef} className={`relative ${className}`}>
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        className={
          isHeader
            ? 'mti-search-box-header w-full rounded-xl bg-white/10 border border-white/20 px-3 py-2 text-left cursor-pointer'
            : 'mti-search-box w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-left cursor-pointer'
        }
      >
        {label && (
          <span
            className={`block text-[10px] font-bold uppercase tracking-wide mb-0.5 ${
              isHeader ? 'text-blue-200' : 'text-slate-400'
            }`}
          >
            {label}
          </span>
        )}
        <div className="flex items-center gap-2 min-w-0">
          {currentMatch ? (
            <CountryFlag countryCode={currentMatch.countryCode} countryName={currentMatch.country} size="sm" />
          ) : (
            <MapPin className={`h-4 w-4 shrink-0 ${isHeader ? 'text-[#FCCD03]' : 'text-[#00026E]'}`} />
          )}
          <div className="min-w-0 flex-1">
            <div className={`text-sm font-extrabold truncate flex items-center gap-1.5 ${isHeader ? 'text-white' : 'text-[#00026E]'}`}>
              <span className="truncate">{value || 'Select Destination'}</span>
              {currentMatch?.airportCode && (
                <span
                  className={`font-mono text-[10px] font-bold px-1.5 py-0.5 rounded shrink-0 ${
                    isHeader ? 'bg-[#FCCD03] text-[#00026E]' : 'bg-slate-100 text-slate-600'
                  }`}
                >
                  {currentMatch.airportCode}
                </span>
              )}
            </div>
            <p className={`text-[11px] truncate mt-0.5 ${isHeader ? 'text-blue-200/90' : 'text-slate-500'}`}>
              {currentMatch
                ? `${currentMatch.country} · ${currentMatch.popularAreas.split(',').slice(0, 2).join(', ')}`
                : 'Global hotels & beachfront resorts'}
            </p>
          </div>
        </div>
      </button>

      {open && (
        <div className="mti-dropdown-enter absolute left-0 top-full mt-2 z-50 w-[min(94vw,410px)] rounded-2xl bg-white border border-slate-200 shadow-2xl overflow-hidden text-slate-900">
          <div className="p-3 bg-slate-50 border-b border-slate-200">
            <div className="relative">
              <Search className="h-4 w-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                ref={inputRef}
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder={placeholder}
                className="w-full rounded-xl border border-slate-200 bg-white pl-9 pr-8 py-2 text-xs font-semibold text-slate-800 placeholder:text-slate-400 focus:outline-none focus:border-[#00026E]"
              />
              {query && (
                <button
                  type="button"
                  onClick={() => setQuery('')}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 cursor-pointer"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              )}
            </div>
          </div>

          <div className="max-h-72 overflow-y-auto divide-y divide-slate-100">
            {query.trim().length >= 2 &&
              !results.some((r) => r.city.toLowerCase() === query.trim().toLowerCase()) && (
                <button
                  type="button"
                  onClick={() => {
                    onChange(query.trim());
                    setOpen(false);
                  }}
                  className="w-full px-3.5 py-2.5 text-left flex items-center justify-between gap-2 bg-blue-50/60 hover:bg-blue-50 cursor-pointer"
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <Building2 className="h-4 w-4 text-[#00026E] shrink-0" />
                    <span className="text-xs font-bold text-[#00026E] truncate">
                      Search hotels in &ldquo;{query.trim()}&rdquo;
                    </span>
                  </div>
                  <span className="text-[10px] font-bold text-blue-700 shrink-0">Custom City</span>
                </button>
              )}
            {results.map((dest) => {
              const isSelected = dest.city.toLowerCase() === (value || '').trim().toLowerCase();
              return (
                <button
                  key={`${dest.city}-${dest.countryCode}`}
                  type="button"
                  onClick={() => {
                    onChange(dest.city);
                    setOpen(false);
                  }}
                  className={`w-full px-3.5 py-2.5 text-left flex items-start justify-between gap-3 transition-all cursor-pointer ${
                    isSelected ? 'bg-[#FCCD03]/18' : 'hover:bg-blue-50/50 hover:pl-4'
                  }`}
                >
                  <div className="flex items-start gap-2.5 min-w-0">
                    <div className="mt-0.5">
                      <CountryFlag countryCode={dest.countryCode} countryName={dest.country} size="md" />
                    </div>
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span className="text-xs font-extrabold text-[#00026E]">{dest.city}</span>
                        <span className="text-[11px] font-semibold text-slate-500">· {dest.country}</span>
                      </div>
                      <p className="text-[11px] text-slate-500 truncate">{dest.popularAreas}</p>
                    </div>
                  </div>
                  <span
                    className={`font-mono text-[11px] font-extrabold px-2 py-0.5 rounded-md shrink-0 ${
                      isSelected ? 'bg-[#00026E] text-[#FCCD03]' : 'bg-slate-100 text-slate-700'
                    }`}
                  >
                    {dest.airportCode}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}

// --- 3. Admin IATA Airline Combobox ---

interface AirlineComboboxProps {
  airlineCode: string;
  airlineName: string;
  onSelect: (airline: IataAirline) => void;
  className?: string;
}

export function AirlineCombobox({
  airlineCode,
  airlineName,
  onSelect,
  className = '',
}: AirlineComboboxProps) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const wrapperRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  useClickOutside(wrapperRef, open, () => setOpen(false));

  useEffect(() => {
    if (open) setTimeout(() => inputRef.current?.focus(), 20);
    else setQuery('');
  }, [open]);

  const current = useMemo(() => findAirlineByCode(airlineCode), [airlineCode]);
  const results = useMemo(() => searchIataAirlines(query, 80), [query]);

  return (
    <div ref={wrapperRef} className={`relative ${className}`}>
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        className="mti-search-box w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-left flex items-center justify-between gap-2 cursor-pointer"
      >
        <div className="flex items-center gap-2.5 min-w-0">
          <AirlineLogo code={airlineCode || 'BG'} name={airlineName} size="sm" />
          <div className="min-w-0">
            <div className="text-xs font-extrabold text-[#00026E] truncate flex items-center gap-1.5">
              <span className="truncate">{airlineName || current?.name || 'Select IATA Airline'}</span>
              {airlineCode && (
                <span className="font-mono text-[10px] font-extrabold bg-slate-100 text-[#00026E] px-1.5 py-0.5 rounded">
                  {airlineCode}
                </span>
              )}
            </div>
            <p className="text-[10px] text-slate-500 truncate">
              {current ? `${current.country} · ICAO ${current.icao}` : `${IATA_AIRLINES.length} global IATA airlines`}
            </p>
          </div>
        </div>
        <span className="text-[10px] font-bold text-blue-700 shrink-0">Change</span>
      </button>

      {open && (
        <div className="mti-dropdown-enter absolute left-0 top-full mt-1.5 z-50 w-[min(92vw,390px)] rounded-2xl bg-white border border-slate-200 shadow-2xl overflow-hidden text-slate-900">
          <div className="p-2.5 bg-slate-50 border-b border-slate-200">
            <div className="relative">
              <Search className="h-3.5 w-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                ref={inputRef}
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search IATA airline code (EK, BG), name or country..."
                className="w-full rounded-lg border border-slate-200 bg-white pl-8 pr-7 py-1.5 text-xs font-semibold text-slate-800 focus:outline-none focus:border-[#00026E]"
              />
              {query && (
                <button
                  type="button"
                  onClick={() => setQuery('')}
                  className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 cursor-pointer"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              )}
            </div>
          </div>
          <div className="max-h-64 overflow-y-auto divide-y divide-slate-100">
            {results.map((al) => {
              const selected = al.code === airlineCode.toUpperCase();
              return (
                <button
                  key={`${al.code}-${al.icao}-${al.name}`}
                  type="button"
                  onClick={() => {
                    onSelect(al);
                    setOpen(false);
                  }}
                  className={`w-full px-3 py-2 text-left flex items-center justify-between gap-2.5 cursor-pointer ${
                    selected ? 'bg-[#FCCD03]/20' : 'hover:bg-slate-50'
                  }`}
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <AirlineLogo code={al.code} name={al.name} size="sm" />
                    <div className="min-w-0">
                      <p className="text-xs font-extrabold text-[#00026E] truncate">{al.name}</p>
                      <p className="text-[10px] text-slate-500 flex items-center gap-1.5 truncate">
                        <CountryFlag countryCode={al.countryCode} countryName={al.country} size="sm" />
                        <span>{al.country}</span>
                        <span>· ICAO {al.icao}{al.prefix3 ? ` · #${al.prefix3}` : ''}</span>
                      </p>
                    </div>
                  </div>
                  <span
                    className={`font-mono text-xs font-extrabold px-2 py-0.5 rounded-md shrink-0 ${
                      selected ? 'bg-[#00026E] text-[#FCCD03]' : 'bg-slate-100 text-[#00026E]'
                    }`}
                  >
                    {al.code}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}

// --- 4. Custom Interactive Calendar Date Picker ---

function toIsoDate(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function parseIsoLocal(iso: string): Date {
  if (!iso || !/^\d{4}-\d{2}-\d{2}$/.test(iso)) return new Date();
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(y, m - 1, d);
}

function addDaysIso(iso: string, days: number): string {
  const dt = parseIsoLocal(iso);
  dt.setDate(dt.getDate() + days);
  return toIsoDate(dt);
}

function formatPrettyDate(iso: string): { main: string; weekday: string } {
  if (!iso || !/^\d{4}-\d{2}-\d{2}$/.test(iso)) {
    return { main: 'Select Date', weekday: 'Flexible' };
  }
  const dt = parseIsoLocal(iso);
  const main = dt.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: '2-digit' });
  const weekday = dt.toLocaleDateString('en-US', { weekday: 'long' });
  return { main, weekday };
}

function computeNightCount(startIso: string, endIso: string): number {
  if (!startIso || !endIso) return 0;
  const diff = parseIsoLocal(endIso).getTime() - parseIsoLocal(startIso).getTime();
  return Math.max(0, Math.round(diff / (1000 * 60 * 60 * 24)));
}

const WEEKDAYS = ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'];

interface TravelDatePickerProps {
  mode: 'single' | 'range';
  startDate: string;
  endDate?: string;
  onChangeSingle?: (date: string) => void;
  onChangeRange?: (start: string, end: string) => void;
  startLabel?: string;
  endLabel?: string;
  variant?: 'hero' | 'header';
  minDate?: string;
  align?: 'left' | 'right';
  className?: string;
}

export function TravelDatePicker({
  mode,
  startDate,
  endDate = '',
  onChangeSingle,
  onChangeRange,
  startLabel = mode === 'range' ? 'Check-In' : 'Journey Date',
  endLabel = 'Check-Out',
  variant = 'hero',
  minDate,
  align = 'left',
  className = '',
}: TravelDatePickerProps) {
  const todayIso = useMemo(() => toIsoDate(new Date()), []);
  const effectiveMin = minDate || todayIso;

  const [open, setOpen] = useState(false);
  const [selectingStep, setSelectingStep] = useState<'start' | 'end'>('start');
  const [hoverIso, setHoverIso] = useState<string>('');
  const [viewMonth, setViewMonth] = useState<Date>(() => {
    const base = parseIsoLocal(startDate || todayIso);
    return new Date(base.getFullYear(), base.getMonth(), 1);
  });

  const wrapperRef = useRef<HTMLDivElement>(null);
  useClickOutside(wrapperRef, open, () => setOpen(false));

  const openPicker = (step: 'start' | 'end' = 'start') => {
    const base = parseIsoLocal((step === 'end' && endDate ? endDate : startDate) || todayIso);
    setViewMonth(new Date(base.getFullYear(), base.getMonth(), 1));
    setSelectingStep(step);
    setOpen(true);
  };

  const handleDayClick = (iso: string) => {
    if (iso < effectiveMin) return;

    if (mode === 'single') {
      onChangeSingle?.(iso);
      setOpen(false);
      return;
    }

    if (selectingStep === 'start') {
      const nextEnd = endDate && endDate > iso ? endDate : addDaysIso(iso, 2);
      onChangeRange?.(iso, nextEnd);
      setSelectingStep('end');
    } else {
      if (iso <= startDate) {
        const nextEnd = addDaysIso(iso, 2);
        onChangeRange?.(iso, nextEnd);
        setSelectingStep('end');
      } else {
        onChangeRange?.(startDate, iso);
        setOpen(false);
      }
    }
  };

  const monthCells = useMemo(() => {
    const year = viewMonth.getFullYear();
    const month = viewMonth.getMonth();
    const firstDow = new Date(year, month, 1).getDay();
    const daysInMonth = new Date(year, month + 1, 0).getDate();
    const cells: Array<{ iso: string; day: number } | null> = [];
    for (let i = 0; i < firstDow; i++) cells.push(null);
    for (let d = 1; d <= daysInMonth; d++) {
      cells.push({ iso: toIsoDate(new Date(year, month, d)), day: d });
    }
    return cells;
  }, [viewMonth]);

  const startFormatted = formatPrettyDate(startDate);
  const endFormatted = formatPrettyDate(endDate);
  const nights = mode === 'range' ? computeNightCount(startDate, endDate) : 0;
  const isHeader = variant === 'header';

  const previewEnd =
    mode === 'range' && selectingStep === 'end' && hoverIso && hoverIso > startDate ? hoverIso : endDate;

  return (
    <div ref={wrapperRef} className={`relative ${className}`}>
      {mode === 'single' ? (
        <button
          type="button"
          onClick={() => (open ? setOpen(false) : openPicker('start'))}
          className={
            isHeader
              ? 'mti-search-box-header w-full rounded-xl bg-white/10 border border-white/20 px-3 py-2 text-left cursor-pointer'
              : 'mti-search-box w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-left cursor-pointer'
          }
        >
          <span
            className={`block text-[10px] font-bold uppercase tracking-wide mb-0.5 flex items-center gap-1 ${
              isHeader ? 'text-blue-200' : 'text-slate-400'
            }`}
          >
            <CalendarIcon className="h-3 w-3" /> {startLabel}
          </span>
          <div className={`text-sm font-extrabold tabular-nums truncate ${isHeader ? 'text-white' : 'text-[#00026E]'}`}>
            {startFormatted.main}
          </div>
          <p className={`text-[11px] truncate mt-0.5 ${isHeader ? 'text-blue-200/90' : 'text-slate-500'}`}>
            {startFormatted.weekday}
          </p>
        </button>
      ) : (
        <div
          className={
            isHeader
              ? 'mti-search-box-header grid grid-cols-2 rounded-xl bg-white/10 border border-white/20 overflow-hidden'
              : 'mti-search-box grid grid-cols-2 rounded-xl border border-slate-200 bg-white overflow-hidden'
          }
        >
          <button
            type="button"
            onClick={() => openPicker('start')}
            className={`px-3 py-2 text-left transition-colors cursor-pointer border-r ${
              isHeader ? 'border-white/20 hover:bg-white/10' : 'border-slate-200 hover:bg-slate-50'
            } ${open && selectingStep === 'start' ? (isHeader ? 'bg-white/15' : 'bg-[#FCCD03]/15') : ''}`}
          >
            <span
              className={`block text-[10px] font-bold uppercase tracking-wide mb-0.5 flex items-center gap-1 ${
                isHeader ? 'text-blue-200' : 'text-slate-400'
              }`}
            >
              <CalendarIcon className="h-3 w-3" /> {startLabel}
            </span>
            <div className={`text-sm font-extrabold tabular-nums truncate ${isHeader ? 'text-white' : 'text-[#00026E]'}`}>
              {startFormatted.main}
            </div>
            <p className={`text-[11px] truncate mt-0.5 ${isHeader ? 'text-blue-200/90' : 'text-slate-500'}`}>
              {startFormatted.weekday}
            </p>
          </button>

          <button
            type="button"
            onClick={() => openPicker('end')}
            className={`px-3 py-2 text-left transition-colors cursor-pointer ${
              isHeader ? 'hover:bg-white/10' : 'hover:bg-slate-50'
            } ${open && selectingStep === 'end' ? (isHeader ? 'bg-white/15' : 'bg-[#FCCD03]/15') : ''}`}
          >
            <span
              className={`flex items-center justify-between text-[10px] font-bold uppercase tracking-wide mb-0.5 ${
                isHeader ? 'text-blue-200' : 'text-slate-400'
              }`}
            >
              <span>{endLabel}</span>
              {nights > 0 && (
                <span className="rounded bg-[#FCCD03] px-1.5 py-0.5 text-[9px] font-extrabold text-[#00026E]">
                  {nights}N
                </span>
              )}
            </span>
            <div className={`text-sm font-extrabold tabular-nums truncate ${isHeader ? 'text-white' : 'text-[#00026E]'}`}>
              {endFormatted.main}
            </div>
            <p className={`text-[11px] truncate mt-0.5 ${isHeader ? 'text-blue-200/90' : 'text-slate-500'}`}>
              {endFormatted.weekday}
            </p>
          </button>
        </div>
      )}

      {open && (
        <div
          className={`mti-dropdown-enter absolute ${align === 'right' ? 'right-0' : 'left-0'} top-full mt-2 z-50 w-[min(94vw,336px)] rounded-2xl bg-white border border-slate-200 shadow-2xl overflow-hidden text-slate-900`}
        >
          {/* Calendar Header */}
          <div className="bg-[#00026E] text-white px-4 py-3 flex items-center justify-between">
            <div>
              <p className="text-[10px] font-bold uppercase tracking-wider text-[#FCCD03] flex items-center gap-1">
                <Sparkles className="h-3 w-3" />
                {mode === 'range'
                  ? selectingStep === 'start'
                    ? `Select ${startLabel}`
                    : `Select ${endLabel}`
                  : `Select ${startLabel}`}
              </p>
              <p className="text-sm font-extrabold mt-0.5">
                {viewMonth.toLocaleDateString('en-US', { month: 'long', year: 'numeric' })}
              </p>
            </div>
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() =>
                  setViewMonth(new Date(viewMonth.getFullYear(), viewMonth.getMonth() - 1, 1))
                }
                className="h-7 w-7 rounded-lg bg-white/10 hover:bg-white/20 flex items-center justify-center cursor-pointer"
                aria-label="Previous Month"
              >
                <ChevronLeft className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={() =>
                  setViewMonth(new Date(viewMonth.getFullYear(), viewMonth.getMonth() + 1, 1))
                }
                className="h-7 w-7 rounded-lg bg-white/10 hover:bg-white/20 flex items-center justify-center cursor-pointer"
                aria-label="Next Month"
              >
                <ChevronRight className="h-4 w-4" />
              </button>
            </div>
          </div>

          {/* Quick presets */}
          <div className="px-3 py-2 bg-slate-50 border-b border-slate-200 flex items-center gap-1.5 flex-wrap">
            {mode === 'single' ? (
              [
                { label: 'Tomorrow', offset: 1 },
                { label: 'In 3 Days', offset: 3 },
                { label: 'Next Week', offset: 7 },
                { label: 'In 14 Days', offset: 14 },
              ].map((preset) => {
                const target = addDaysIso(todayIso, preset.offset);
                return (
                  <button
                    key={preset.label}
                    type="button"
                    onClick={() => {
                      onChangeSingle?.(target);
                      setOpen(false);
                    }}
                    className={`rounded-lg px-2 py-1 text-[10px] font-bold border transition-colors cursor-pointer ${
                      startDate === target
                        ? 'bg-[#00026E] text-white border-[#00026E]'
                        : 'bg-white text-slate-700 border-slate-200 hover:border-[#00026E]'
                    }`}
                  >
                    {preset.label}
                  </button>
                );
              })
            ) : (
              [
                { label: '2 Nights', nightsCount: 2 },
                { label: '3 Nights', nightsCount: 3 },
                { label: '5 Nights', nightsCount: 5 },
                { label: '7 Nights', nightsCount: 7 },
              ].map((preset) => (
                <button
                  key={preset.label}
                  type="button"
                  onClick={() => {
                    const base = startDate && startDate >= effectiveMin ? startDate : addDaysIso(todayIso, 2);
                    onChangeRange?.(base, addDaysIso(base, preset.nightsCount));
                    setOpen(false);
                  }}
                  className={`rounded-lg px-2 py-1 text-[10px] font-bold border transition-colors cursor-pointer ${
                    nights === preset.nightsCount
                      ? 'bg-[#00026E] text-white border-[#00026E]'
                      : 'bg-white text-slate-700 border-slate-200 hover:border-[#00026E]'
                  }`}
                >
                  {preset.label}
                </button>
              ))
            )}
          </div>

          {/* Calendar Grid */}
          <div className="p-3">
            <div className="grid grid-cols-7 gap-1 mb-1.5">
              {WEEKDAYS.map((w) => (
                <div key={w} className="text-center text-[10px] font-extrabold uppercase text-slate-400 py-1">
                  {w}
                </div>
              ))}
            </div>

            <div className="grid grid-cols-7 gap-1">
              {monthCells.map((cell, idx) => {
                if (!cell) return <div key={`empty-${idx}`} className="h-9" />;
                const disabled = cell.iso < effectiveMin;
                const isStart = cell.iso === startDate;
                const isEnd = mode === 'range' && cell.iso === previewEnd;
                const inRange =
                  mode === 'range' &&
                  Boolean(startDate && previewEnd) &&
                  cell.iso > startDate &&
                  cell.iso < previewEnd;
                const isToday = cell.iso === todayIso;

                return (
                  <button
                    key={cell.iso}
                    type="button"
                    disabled={disabled}
                    onMouseEnter={() => {
                      if (mode === 'range' && selectingStep === 'end') setHoverIso(cell.iso);
                    }}
                    onMouseLeave={() => setHoverIso('')}
                    onClick={() => handleDayClick(cell.iso)}
                    className={`h-9 rounded-lg text-xs font-bold tabular-nums transition-all flex items-center justify-center relative ${
                      disabled
                        ? 'text-slate-300 cursor-not-allowed'
                        : isStart || isEnd
                          ? 'bg-[#00026E] text-[#FCCD03] font-extrabold shadow-sm cursor-pointer ring-2 ring-[#FCCD03]'
                          : inRange
                            ? 'bg-blue-50 text-[#00026E] cursor-pointer hover:bg-blue-100'
                            : 'text-slate-700 hover:bg-slate-100 cursor-pointer'
                    }`}
                  >
                    {cell.day}
                    {isToday && !isStart && !isEnd && (
                      <span className="absolute bottom-1 h-1 w-1 rounded-full bg-[#FCCD03]" />
                    )}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Footer summary */}
          <div className="px-3.5 py-2.5 bg-slate-50 border-t border-slate-200 flex items-center justify-between text-[11px]">
            <span className="font-semibold text-slate-600 tabular-nums">
              {mode === 'range'
                ? `${startFormatted.main} → ${endFormatted.main} (${nights} nights)`
                : `${startFormatted.main} · ${startFormatted.weekday}`}
            </span>
            <button
              type="button"
              onClick={() => setOpen(false)}
              className="rounded-lg bg-[#FCCD03] px-2.5 py-1 text-[11px] font-extrabold text-[#00026E] cursor-pointer"
            >
              Done
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
