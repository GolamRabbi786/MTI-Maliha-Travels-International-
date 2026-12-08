import 'dotenv/config';
import express, { type Request, type Response } from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  buildFallbackFlights,
  buildFallbackHotels,
  buildMultiCityFallbackFlights,
  combineMultiCityFlightLegs,
  computeNightsBetween,
  normalizeBookingHotels,
  normalizePricelineFlights,
} from './src/lib/travelNormalizers.ts';
import type { FlightResult, MultiCityLegInput } from './src/lib/types.ts';
import {
  resolveAirlineCodeForBooking,
  searchHotelDestinations,
  searchIataAirportsAndAirlines,
} from './src/lib/iataDirectory.ts';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PORT = Number(process.env.PORT || 3000);
const PRICELINE_HOST = 'priceline-com-provider.p.rapidapi.com';
const BOOKING_HOST = 'booking-com15.p.rapidapi.com';
const BOOKING_LEGACY_HOST = 'booking-com.p.rapidapi.com';

const IATA_REGEX = /^[A-Z]{3}$/;
const DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/;
const airlineLogoCache = new Map<string, { contentType: string; data: Buffer }>();

function cleanQueryText(input: unknown, maxLen = 80): string {
  if (typeof input !== 'string') return '';
  return input.trim().slice(0, maxLen).replace(/[<>{}]/g, '');
}

async function fetchWithTimeout(url: string, headers: Record<string, string>, timeoutMs = 7000) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, { method: 'GET', headers, signal: controller.signal });
    const text = await res.text();
    let json: unknown = null;
    try {
      json = JSON.parse(text);
    } catch {
      json = null;
    }
    return { ok: res.ok, status: res.status, json, rawText: text };
  } finally {
    clearTimeout(timer);
  }
}

async function createApp() {
  const app = express();
  app.disable('x-powered-by');
  app.use(express.json({ limit: '256kb' }));

  app.get('/api/health', (_req: Request, res: Response) => {
    res.json({
      ok: true,
      pricelineConfigured: Boolean(process.env.PRICELINE_RAPIDAPI_KEY?.trim()),
      bookingConfigured: Boolean(process.env.BOOKING_RAPIDAPI_KEY?.trim()),
    });
  });

  app.get('/api/airline-logo/:code', async (req: Request, res: Response) => {
    const raw = String(req.params.code || '').trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
    if (!/^[A-Z0-9]{2,3}$/.test(raw)) {
      return res.status(400).json({ error: 'Invalid airline code' });
    }
    const resolved = resolveAirlineCodeForBooking({ airlineCode: raw });
    const clean = resolved !== 'MT' ? resolved : raw.slice(0, 2);

    const cached = airlineLogoCache.get(clean);
    if (cached) {
      res.setHeader('Content-Type', cached.contentType);
      res.setHeader('Cache-Control', 'public, max-age=86400');
      return res.send(cached.data);
    }

    const airlinesDir = path.resolve(__dirname, 'public', 'assets', 'airlines');
    for (const ext of ['png', 'svg'] as const) {
      const localFile = path.join(airlinesDir, `${clean}.${ext}`);
      if (fs.existsSync(localFile)) {
        const buf = fs.readFileSync(localFile);
        const contentType = ext === 'svg' ? 'image/svg+xml' : 'image/png';
        airlineLogoCache.set(clean, { contentType, data: buf });
        res.setHeader('Content-Type', contentType);
        res.setHeader('Cache-Control', 'public, max-age=86400');
        return res.send(buf);
      }
    }

    const remoteUrls = [
      `https://pics.avs.io/240/240/${clean}.png`,
      `https://images.kiwi.com/airlines/64x64/${clean}.png`,
      `https://content.airhex.com/content/logos/airlines_${clean}_200_200_s.png`,
    ];

    for (const url of remoteUrls) {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 3500);
      try {
        const upstream = await fetch(url, { signal: controller.signal });
        if (upstream.ok) {
          const contentType = upstream.headers.get('content-type') || 'image/png';
          if (contentType.startsWith('image/')) {
            const arrBuf = await upstream.arrayBuffer();
            const buf = Buffer.from(arrBuf);
            if (buf.length > 220) {
              airlineLogoCache.set(clean, { contentType, data: buf });
              res.setHeader('Content-Type', contentType);
              res.setHeader('Cache-Control', 'public, max-age=86400');
              return res.send(buf);
            }
          }
        }
      } catch {
        // try next upstream logo CDN
      } finally {
        clearTimeout(timer);
      }
    }

    return res.status(404).json({ error: 'Logo not found' });
  });

  app.get('/api/flights/airports', async (req: Request, res: Response) => {
    const queryText = cleanQueryText(req.query.query, 40);
    const { airports: localMatches, matchedAirlines } = searchIataAirportsAndAirlines(queryText, 40);

    const apiKey = process.env.PRICELINE_RAPIDAPI_KEY?.trim();
    if (!apiKey || queryText.length < 2) {
      return res.json({
        source: apiKey ? 'local_cache' : 'catalog_fallback',
        locations: localMatches,
        airlines: matchedAirlines,
      });
    }

    try {
      const url = `https://${PRICELINE_HOST}/v1/flights/locations?name=${encodeURIComponent(queryText)}`;
      const upstream = await fetchWithTimeout(url, {
        'x-rapidapi-key': apiKey,
        'x-rapidapi-host': PRICELINE_HOST,
      });

      if (upstream.ok && Array.isArray(upstream.json)) {
        const mapped = (upstream.json as Record<string, unknown>[])
          .slice(0, 12)
          .map((item) => ({
            code: String(item.id ?? item.iata ?? '').slice(0, 4).toUpperCase(),
            name: String(item.itemName ?? item.name ?? 'International Airport'),
            city: String(item.cityName ?? item.city ?? ''),
            country: String(item.countryName ?? item.country ?? ''),
          }))
          .filter((a) => a.code.length >= 3);

        if (mapped.length > 0) {
          return res.json({ source: 'rapidapi', locations: mapped });
        }
      }
    } catch {
      // Fall through cleanly to curated airports
    }

    return res.json({ source: 'catalog_fallback', locations: localMatches });
  });

  app.get('/api/flights/search', async (req: Request, res: Response) => {
    const tripType = cleanQueryText(req.query.tripType || (req.query.returnDate ? 'roundway' : 'oneway'), 16).toLowerCase();
    const adults = Math.min(9, Math.max(1, Number(req.query.adults || 1) || 1));
    const cabinClassRaw = cleanQueryText(req.query.cabinClass || 'ECO', 6).toUpperCase();
    const cabinClass = ['ECO', 'PEC', 'BUS', 'FST'].includes(cabinClassRaw) ? cabinClassRaw : 'ECO';
    const apiKey = process.env.PRICELINE_RAPIDAPI_KEY?.trim();

    if (tripType === 'multicity') {
      let parsedLegs: MultiCityLegInput[] = [];
      const rawLegsParam = typeof req.query.legs === 'string' ? req.query.legs : '';
      if (rawLegsParam) {
        try {
          const rawJson = JSON.parse(rawLegsParam);
          if (Array.isArray(rawJson)) {
            parsedLegs = rawJson.slice(0, 4).map((l: Record<string, unknown>) => ({
              origin: cleanQueryText(l?.origin, 3).toUpperCase(),
              destination: cleanQueryText(l?.destination, 3).toUpperCase(),
              departureDate: cleanQueryText(l?.departureDate, 10),
            }));
          }
        } catch {
          return res.status(400).json({ error: 'Multi-city legs must be a valid JSON array.' });
        }
      } else {
        const o = cleanQueryText(req.query.origin, 3).toUpperCase();
        const d = cleanQueryText(req.query.destination, 3).toUpperCase();
        const dep = cleanQueryText(req.query.departureDate, 10);
        if (o && d && dep) {
          parsedLegs = [
            { origin: o, destination: d, departureDate: dep },
            {
              origin: d,
              destination: o,
              departureDate: new Date((Date.parse(dep) || Date.now()) + 4 * 86400000).toISOString().slice(0, 10),
            },
          ];
        }
      }

      if (parsedLegs.length < 2 || parsedLegs.length > 4) {
        return res.status(400).json({ error: 'Multi-city search requires between 2 and 4 flight legs.' });
      }

      for (let i = 0; i < parsedLegs.length; i++) {
        const leg = parsedLegs[i];
        if (!IATA_REGEX.test(leg.origin) || !IATA_REGEX.test(leg.destination)) {
          return res.status(400).json({ error: `Leg ${i + 1} origin and destination must be valid 3-letter IATA airport codes.` });
        }
        if (leg.origin === leg.destination) {
          return res.status(400).json({ error: `Leg ${i + 1} origin and destination airports cannot be the same.` });
        }
        if (!DATE_REGEX.test(leg.departureDate)) {
          return res.status(400).json({ error: `Leg ${i + 1} departure date must be in YYYY-MM-DD format.` });
        }
      }

      if (apiKey) {
        try {
          let anyLive = false;
          const legResultsMatrix: FlightResult[][] = await Promise.all(
            parsedLegs.map(async (leg) => {
              try {
                const qs = new URLSearchParams({
                  location_departure: leg.origin,
                  location_arrival: leg.destination,
                  date_departure: leg.departureDate,
                  sort_order: 'PRICE',
                  class_type: cabinClass,
                  number_of_passengers: String(adults),
                });
                const url = `https://${PRICELINE_HOST}/v1/flights/search-one-way?${qs.toString()}`;
                const upstream = await fetchWithTimeout(url, {
                  'x-rapidapi-key': apiKey,
                  'x-rapidapi-host': PRICELINE_HOST,
                });
                if (upstream.ok && upstream.json) {
                  const normalized = normalizePricelineFlights(upstream.json, {
                    origin: leg.origin,
                    destination: leg.destination,
                    departureDate: leg.departureDate,
                    tripType: 'oneway',
                    cabinClass,
                  });
                  if (normalized.length > 0) {
                    anyLive = true;
                    return normalized;
                  }
                }
              } catch {
                // Fall back per leg cleanly
              }
              return buildFallbackFlights({
                origin: leg.origin,
                destination: leg.destination,
                departureDate: leg.departureDate,
                tripType: 'oneway',
                cabinClass,
              });
            }),
          );

          if (anyLive && legResultsMatrix.every((arr) => arr.length > 0)) {
            const combined = combineMultiCityFlightLegs({
              legResultsMatrix,
              legs: parsedLegs,
              cabinClass,
              providerOverride: 'Priceline Live',
            });
            if (combined.length > 0) {
              return res.json({
                source: 'rapidapi',
                live: true,
                tripType: 'multicity',
                legsCount: parsedLegs.length,
                totalCount: combined.length,
                results: combined,
              });
            }
          }
        } catch {
          // Fall through cleanly to MTI Multi-City Fare Engine
        }
      }

      const fallbackMc = buildMultiCityFallbackFlights({
        legs: parsedLegs,
        cabinClass,
      });
      return res.json({
        source: 'catalog_fallback',
        live: false,
        tripType: 'multicity',
        legsCount: parsedLegs.length,
        totalCount: fallbackMc.length,
        results: fallbackMc,
      });
    }

    const origin = cleanQueryText(req.query.origin, 3).toUpperCase();
    const destination = cleanQueryText(req.query.destination, 3).toUpperCase();
    const departureDate = cleanQueryText(req.query.departureDate, 10);
    const returnDate = cleanQueryText(req.query.returnDate, 10);

    if (!IATA_REGEX.test(origin) || !IATA_REGEX.test(destination)) {
      return res.status(400).json({ error: 'Origin and destination must be valid 3-letter IATA airport codes.' });
    }
    if (origin === destination) {
      return res.status(400).json({ error: 'Origin and destination airports cannot be the same.' });
    }
    if (!DATE_REGEX.test(departureDate)) {
      return res.status(400).json({ error: 'Departure date must be in YYYY-MM-DD format.' });
    }
    if (returnDate && !DATE_REGEX.test(returnDate)) {
      return res.status(400).json({ error: 'Return date must be in YYYY-MM-DD format.' });
    }

    const isRoundWay = tripType === 'roundway' || Boolean(returnDate);
    const effectiveReturnDate = isRoundWay
      ? returnDate ||
        new Date((Date.parse(departureDate) || Date.now()) + 4 * 86400000).toISOString().slice(0, 10)
      : '';

    if (apiKey) {
      try {
        const endpoint = isRoundWay ? 'search-round-trip' : 'search-one-way';
        const qs = new URLSearchParams({
          location_departure: origin,
          location_arrival: destination,
          date_departure: departureDate,
          sort_order: 'PRICE',
          class_type: cabinClass,
          number_of_passengers: String(adults),
        });
        if (isRoundWay && effectiveReturnDate) {
          qs.set('date_departure_return', effectiveReturnDate);
        }

        const url = `https://${PRICELINE_HOST}/v1/flights/${endpoint}?${qs.toString()}`;
        const upstream = await fetchWithTimeout(url, {
          'x-rapidapi-key': apiKey,
          'x-rapidapi-host': PRICELINE_HOST,
        });

        if (upstream.ok && upstream.json) {
          const normalized = normalizePricelineFlights(upstream.json, {
            origin,
            destination,
            departureDate,
            returnDate: effectiveReturnDate,
            tripType: isRoundWay ? 'roundway' : 'oneway',
            cabinClass,
          });
          if (normalized.length > 0) {
            return res.json({
              source: 'rapidapi',
              live: true,
              tripType: isRoundWay ? 'roundway' : 'oneway',
              returnDate: effectiveReturnDate || undefined,
              totalCount: normalized.length,
              results: normalized,
            });
          }
        }
      } catch {
        // Fall through cleanly to MTI Fare Engine inventory
      }
    }

    const fallback = buildFallbackFlights({
      origin,
      destination,
      departureDate,
      returnDate: effectiveReturnDate,
      tripType: isRoundWay ? 'roundway' : 'oneway',
      cabinClass,
    });
    return res.json({
      source: 'catalog_fallback',
      live: false,
      tripType: isRoundWay ? 'roundway' : 'oneway',
      returnDate: effectiveReturnDate || undefined,
      totalCount: fallback.length,
      results: fallback,
    });
  });

  app.get('/api/hotels/destinations', async (req: Request, res: Response) => {
    const queryText = cleanQueryText(req.query.query, 60);
    if (queryText.length < 2) {
      return res.status(400).json({ error: 'Search query must be at least 2 characters.' });
    }

    const apiKey = process.env.BOOKING_RAPIDAPI_KEY?.trim();
    if (apiKey) {
      try {
        const url = `https://${BOOKING_HOST}/api/v1/hotels/searchDestination?query=${encodeURIComponent(queryText)}`;
        const upstream = await fetchWithTimeout(url, {
          'x-rapidapi-key': apiKey,
          'x-rapidapi-host': BOOKING_HOST,
        });
        if (upstream.ok && upstream.json && typeof upstream.json === 'object') {
          const dataArr = (upstream.json as Record<string, unknown>).data;
          if (Array.isArray(dataArr) && dataArr.length > 0) {
            const destinations = dataArr.slice(0, 8).map((d: Record<string, unknown>) => ({
              destId: String(d.dest_id ?? ''),
              destType: String(d.search_type ?? d.dest_type ?? 'city'),
              name: String(d.city_name ?? d.name ?? queryText),
              country: String(d.country ?? ''),
              hotelsCount: Number(d.hotels ?? 0),
            }));
            return res.json({ source: 'rapidapi', destinations });
          }
        }
      } catch {
        // Fallback below
      }
    }

    const curated = searchHotelDestinations(queryText, 25).map((d) => ({
      destId: d.airportCode,
      destType: 'city',
      name: d.city,
      country: d.country,
      countryCode: d.countryCode,
      popularAreas: d.popularAreas,
      hotelsCount: 48,
    }));

    return res.json({
      source: 'catalog_fallback',
      destinations:
        curated.length > 0
          ? curated
          : [{ destId: '-782831', destType: 'city', name: queryText, country: 'International', hotelsCount: 42 }],
    });
  });

  app.get('/api/hotels/search', async (req: Request, res: Response) => {
    const city = cleanQueryText(req.query.city, 60);
    const checkInDate = cleanQueryText(req.query.checkInDate, 10);
    const checkOutDate = cleanQueryText(req.query.checkOutDate, 10);
    const adults = Math.min(9, Math.max(1, Number(req.query.adults || 2) || 2));
    const rooms = Math.min(5, Math.max(1, Number(req.query.rooms || 1) || 1));

    if (!city || city.length < 2) {
      return res.status(400).json({ error: 'Destination city name is required.' });
    }
    if (!DATE_REGEX.test(checkInDate) || !DATE_REGEX.test(checkOutDate)) {
      return res.status(400).json({ error: 'Check-in and check-out dates must be in YYYY-MM-DD format.' });
    }
    if (Date.parse(checkOutDate) <= Date.parse(checkInDate)) {
      return res.status(400).json({ error: 'Check-out date must be after check-in date.' });
    }

    const nights = computeNightsBetween(checkInDate, checkOutDate);
    const apiKey = process.env.BOOKING_RAPIDAPI_KEY?.trim();
    let fallbackReason = apiKey ? '' : 'BOOKING_RAPIDAPI_KEY is not configured in server secrets.';

    if (apiKey) {
      try {
        // Step 1: resolve destination id on booking-com15
        const destUrl = `https://${BOOKING_HOST}/api/v1/hotels/searchDestination?query=${encodeURIComponent(city)}`;
        const destRes = await fetchWithTimeout(destUrl, {
          'x-rapidapi-key': apiKey,
          'x-rapidapi-host': BOOKING_HOST,
        });

        let destId = '';
        let destType = 'city';
        if (destRes.ok && destRes.json && typeof destRes.json === 'object') {
          const dataArr = (destRes.json as Record<string, unknown>).data;
          if (Array.isArray(dataArr) && dataArr.length > 0) {
            const first = dataArr[0] as Record<string, unknown>;
            destId = String(first.dest_id ?? '');
            destType = String(first.search_type ?? first.dest_type ?? 'city');
          }
        }

        if (destId) {
          const searchQs = new URLSearchParams({
            dest_id: destId,
            search_type: destType,
            arrival_date: checkInDate,
            departure_date: checkOutDate,
            adults: String(adults),
            room_qty: String(rooms),
            page_number: '1',
            units: 'metric',
            temperature_unit: 'c',
            languagecode: 'en-us',
            currency_code: 'USD',
          });
          const hotelsUrl = `https://${BOOKING_HOST}/api/v1/hotels/searchHotels?${searchQs.toString()}`;
          const hotelsRes = await fetchWithTimeout(hotelsUrl, {
            'x-rapidapi-key': apiKey,
            'x-rapidapi-host': BOOKING_HOST,
          });
          if (hotelsRes.ok && hotelsRes.json) {
            const normalized = normalizeBookingHotels(hotelsRes.json, { city, nights });
            if (normalized.length > 0) {
              return res.json({ source: 'rapidapi', live: true, results: normalized });
            }
          }
        }

        // Secondary attempt against booking-com legacy provider if subscribed on that host
        const legacyLocUrl = `https://${BOOKING_LEGACY_HOST}/v1/hotels/locations?name=${encodeURIComponent(city)}&locale=en-gb`;
        const legacyLocRes = await fetchWithTimeout(legacyLocUrl, {
          'x-rapidapi-key': apiKey,
          'x-rapidapi-host': BOOKING_LEGACY_HOST,
        });
        if (legacyLocRes.ok && Array.isArray(legacyLocRes.json) && legacyLocRes.json.length > 0) {
          const loc = legacyLocRes.json[0] as Record<string, unknown>;
          const lQs = new URLSearchParams({
            checkin_date: checkInDate,
            checkout_date: checkOutDate,
            units: 'metric',
            dest_id: String(loc.dest_id ?? ''),
            dest_type: String(loc.dest_type ?? 'city'),
            adults_number: String(adults),
            room_number: String(rooms),
            order_by: 'popularity',
            filter_by_currency: 'USD',
            locale: 'en-gb',
          });
          const legacyHotelsUrl = `https://${BOOKING_LEGACY_HOST}/v1/hotels/search?${lQs.toString()}`;
          const legacyHotelsRes = await fetchWithTimeout(legacyHotelsUrl, {
            'x-rapidapi-key': apiKey,
            'x-rapidapi-host': BOOKING_LEGACY_HOST,
          });
          if (legacyHotelsRes.ok && legacyHotelsRes.json) {
            const normalized = normalizeBookingHotels(legacyHotelsRes.json, { city, nights });
            if (normalized.length > 0) {
              return res.json({ source: 'rapidapi', live: true, results: normalized });
            }
          }
        }

        fallbackReason = 'Booking RapidAPI returned no active properties or subscription is inactive; showing reference inventory.';
      } catch (err) {
        fallbackReason =
          err instanceof Error && err.name === 'AbortError'
            ? 'Booking RapidAPI timed out; showing reference inventory.'
            : 'Booking RapidAPI connection failed; showing reference inventory.';
      }
    }

    const fallback = buildFallbackHotels({ city, checkInDate, checkOutDate });
    return res.json({
      source: 'catalog_fallback',
      live: false,
      note: fallbackReason,
      results: fallback,
    });
  });

  app.post('/api/admin/test-apis', async (_req: Request, res: Response) => {
    const pricelineKey = process.env.PRICELINE_RAPIDAPI_KEY?.trim();
    const bookingKey = process.env.BOOKING_RAPIDAPI_KEY?.trim();

    const report: {
      priceline: { configured: boolean; reachable: boolean; status: number | null; latencyMs: number | null };
      booking: { configured: boolean; reachable: boolean; status: number | null; latencyMs: number | null };
    } = {
      priceline: { configured: Boolean(pricelineKey), reachable: false, status: null, latencyMs: null },
      booking: { configured: Boolean(bookingKey), reachable: false, status: null, latencyMs: null },
    };

    if (pricelineKey) {
      const start = Date.now();
      try {
        const resp = await fetchWithTimeout(
          `https://${PRICELINE_HOST}/v1/flights/locations?name=Dubai`,
          { 'x-rapidapi-key': pricelineKey, 'x-rapidapi-host': PRICELINE_HOST },
          5000,
        );
        report.priceline.latencyMs = Date.now() - start;
        report.priceline.status = resp.status;
        report.priceline.reachable = resp.ok;
      } catch {
        report.priceline.latencyMs = Date.now() - start;
      }
    }

    if (bookingKey) {
      const start = Date.now();
      try {
        const resp = await fetchWithTimeout(
          `https://${BOOKING_HOST}/api/v1/hotels/searchDestination?query=Dubai`,
          { 'x-rapidapi-key': bookingKey, 'x-rapidapi-host': BOOKING_HOST },
          5000,
        );
        report.booking.latencyMs = Date.now() - start;
        report.booking.status = resp.status;
        report.booking.reachable = resp.ok;
      } catch {
        report.booking.latencyMs = Date.now() - start;
      }
    }

    return res.json(report);
  });

  // Vite dev middleware or production static serving
  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req: Request, res: Response) => {
      const indexFile = path.join(distPath, 'index.html');
      if (fs.existsSync(indexFile)) {
        res.sendFile(indexFile);
      } else {
        res.status(404).send('Build not found');
      }
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Meridian Ops server listening on http://0.0.0.0:${PORT}`);
  });
}

createApp().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
