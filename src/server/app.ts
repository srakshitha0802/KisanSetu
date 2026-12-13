import 'dotenv/config';
import express from 'express';
import { GoogleGenAI, Type } from '@google/genai';
import {
  AGRICULTURAL_MARKETS,
  COMMODITIES_CATALOG,
  fetchCommodityDirectory,
  generateWithModelFallback,
  getPriceTrends,
  queryMarketPrices,
  resolveLocationCoords,
} from './marketProviders.ts';
import { estimateRoadRoute } from './routeService.ts';
import {
  buildMarketComparisonRow,
  calculateSharedTransportSplit,
  calculateSmartProfit,
  matchCompatibleTrips,
  VEHICLE_SPECS,
} from '../utils/calculations.ts';
import type {
  CostSharingMethod,
  CropDiagnosisResult,
  CropDoctorMode,
  Language,
  MarketLocation,
  SmartProfitInputs,
  TransportTrip,
  VehicleType,
} from '../types/mandi.ts';

export const app = express();
app.set('trust proxy', 1);
// Allow up to 10 MB for camera / uploaded produce photos sent to Crop Doctor
app.use(express.json({ limit: '10mb' }));

function createAiClient(apiKey: string) {
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

function createTtsClient(apiKey: string) {
  return new GoogleGenAI({
    apiKey,
    apiVersion: 'v1beta',
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

function sanitizeString(value: unknown, maxLen = 120): string {
  if (typeof value !== 'string') return '';
  return value.trim().slice(0, maxLen);
}

function formatFriendlyAiError(
  err: unknown,
  service: 'crop_doctor' | 'assistant' | 'tts'
): { status: number; message: string } {
  const e = err as { message?: string; status?: number; statusCode?: number };
  const raw = e?.message || '';
  const statusFromText = raw.match(/"code"\s*:\s*(\d{3})/)?.[1];
  const code = e?.status || e?.statusCode || (statusFromText ? Number(statusFromText) : 500);

  if (code === 429 || /RESOURCE_EXHAUSTED|rate limit|quota/i.test(raw)) {
    return {
      status: 429,
      message:
        service === 'crop_doctor'
          ? 'Many farmers are scanning photos right now. Please wait a few seconds and tap Retry Scan.'
          : service === 'tts'
            ? 'Voice playback is briefly busy right now. Please try again in a moment.'
            : 'Our advisor is answering many farmers right now. Please wait a few seconds and ask again.',
    };
  }

  if (
    code === 503 ||
    code === 502 ||
    code === 504 ||
    /UNAVAILABLE|high demand|overloaded|temporarily unavailable/i.test(raw)
  ) {
    return {
      status: 503,
      message:
        service === 'crop_doctor'
          ? 'Crop Doctor is briefly busy due to high demand. Please tap Retry Scan in a few seconds.'
          : service === 'tts'
            ? 'Voice playback is briefly busy. Please tap Listen again in a moment.'
            : 'Our advisor is briefly busy due to high demand. Please try sending your question again in a few seconds.',
    };
  }

  // Never leak raw JSON error blobs to the user
  if (!raw || raw.trim().startsWith('{') || raw.length > 220) {
    return {
      status: code >= 400 && code < 600 ? code : 500,
      message:
        service === 'crop_doctor'
          ? 'Could not inspect this photo right now. Please make sure the crop is clearly lit and tap Retry Scan.'
          : service === 'tts'
            ? 'Could not play voice right now. Please try again.'
            : 'Could not reach the advisor right now. Please try again in a moment.',
    };
  }

  return {
    status: code >= 400 && code < 600 ? code : 500,
    message: raw,
  };
}

const rateBuckets = new Map<string, { count: number; resetAt: number }>();
function checkRateLimit(ip: string, limitPerMin = 40): boolean {
  const now = Date.now();
  if (rateBuckets.size > 500) {
    for (const [key, val] of rateBuckets.entries()) {
      if (val.resetAt <= now) rateBuckets.delete(key);
    }
  }
  const entry = rateBuckets.get(ip);
  if (!entry || entry.resetAt <= now) {
    rateBuckets.set(ip, { count: 1, resetAt: now + 60_000 });
    return true;
  }
  if (entry.count >= limitPerMin) return false;
  entry.count += 1;
  return true;
}

function isValidLatLng(lat: number, lng: number): boolean {
  return (
    Number.isFinite(lat) &&
    Number.isFinite(lng) &&
    lat >= -90 &&
    lat <= 90 &&
    lng >= -180 &&
    lng <= 180
  );
}

interface WeatherSnapshot {
  location: string;
  temperatureC: number;
  feelsLikeC: number;
  humidityPct: number;
  windKmh: number;
  precipitationProbPct: number;
  conditionLabel: string;
  conditionCode: number;
  farmingAdvice: string;
  daily: Array<{
    date: string;
    tempMaxC: number;
    tempMinC: number;
    rainProbPct: number;
    conditionCode: number;
  }>;
  source: string;
  fetchedAt: string;
}

const weatherCache = new Map<string, { data: WeatherSnapshot; expiresAt: number }>();

function describeWmoCode(code: number): string {
  if (code === 0) return 'Clear Sky';
  if (code === 1 || code === 2) return 'Partly Cloudy';
  if (code === 3) return 'Overcast';
  if (code === 45 || code === 48) return 'Morning Fog';
  if (code >= 51 && code <= 57) return 'Light Drizzle';
  if (code >= 61 && code <= 67) return 'Rain Showers';
  if (code >= 80 && code <= 82) return 'Heavy Showers';
  if (code >= 95) return 'Thunderstorm';
  return 'Fair Weather';
}

function buildFarmingWeatherAdvice(params: {
  tempC: number;
  rainProbPct: number;
  humidityPct: number;
  windKmh: number;
}): string {
  if (params.rainProbPct >= 60) {
    return 'High rain chance today — cover harvested grain/vegetables with tarpaulin and avoid open-bed highway transit.';
  }
  if (params.tempC >= 37) {
    return 'High afternoon heat — harvest leafy vegetables & tomatoes before 8 AM and dispatch mandis at night to prevent wilting.';
  }
  if (params.humidityPct >= 82) {
    return 'High humidity detected — use ventilated plastic crates instead of sealed gunny sacks to prevent fungal rot.';
  }
  if (params.windKmh >= 30) {
    return 'Strong winds expected — delay foliar spraying and secure stacked crates during transport.';
  }
  return 'Favourable weather for early-morning harvesting, open-air grading, and mandi dispatch.';
}

app.get('/api/health', (_req, res) => {
  const geminiKey = process.env.GEMINI_API_KEY?.trim();
  const hasGemini = Boolean(geminiKey && geminiKey !== 'MY_GEMINI_API_KEY');

  res.json({
    ok: true,
    brand: 'KisanSetu',
    hasLiveMarketApi: true,
    hasAiAssistant: hasGemini,
    hasCropDoctor: hasGemini,
    supportsWebSocket: process.env.VERCEL !== '1',
    timestamp: new Date().toISOString(),
  });
});

app.get('/api/weather', async (req, res) => {
  const lat = Number(req.query.lat);
  const lng = Number(req.query.lng);
  const location = sanitizeString(req.query.location, 80) || 'Selected Hub';

  if (!isValidLatLng(lat, lng)) {
    res.status(400).json({ error: 'Valid lat and lng coordinates are required.' });
    return;
  }

  const cacheKey = `${lat.toFixed(2)},${lng.toFixed(2)}`;
  const cached = weatherCache.get(cacheKey);
  if (cached && cached.expiresAt > Date.now()) {
    res.json({ ...cached.data, location });
    return;
  }

  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 6000);
    const url = `https://api.open-meteo.com/v1/forecast?latitude=${encodeURIComponent(
      lat.toFixed(4)
    )}&longitude=${encodeURIComponent(
      lng.toFixed(4)
    )}&current=temperature_2m,apparent_temperature,relative_humidity_2m,weather_code,wind_speed_10m&daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max&forecast_days=5&timezone=auto`;

    const response = await fetch(url, { signal: controller.signal });
    clearTimeout(timer);
    if (!response.ok) {
      res.status(502).json({ error: 'Open-Meteo weather feed temporarily unavailable.' });
      return;
    }

    const raw = (await response.json()) as {
      current?: {
        temperature_2m?: number;
        apparent_temperature?: number;
        relative_humidity_2m?: number;
        weather_code?: number;
        wind_speed_10m?: number;
      };
      daily?: {
        time?: string[];
        temperature_2m_max?: number[];
        temperature_2m_min?: number[];
        precipitation_probability_max?: number[];
        weather_code?: number[];
      };
    };

    const tempC = Math.round(Number(raw.current?.temperature_2m ?? 28));
    const feelsLikeC = Math.round(Number(raw.current?.apparent_temperature ?? tempC));
    const humidityPct = Math.round(Number(raw.current?.relative_humidity_2m ?? 55));
    const windKmh = Math.round(Number(raw.current?.wind_speed_10m ?? 10));
    const conditionCode = Number(raw.current?.weather_code ?? 0);
    const rainProbPct = Math.round(Number(raw.daily?.precipitation_probability_max?.[0] ?? 10));

    const dates = Array.isArray(raw.daily?.time) ? raw.daily.time : [];
    const daily = dates.slice(0, 5).map((date, idx) => ({
      date,
      tempMaxC: Math.round(Number(raw.daily?.temperature_2m_max?.[idx] ?? tempC)),
      tempMinC: Math.round(Number(raw.daily?.temperature_2m_min?.[idx] ?? tempC - 6)),
      rainProbPct: Math.round(Number(raw.daily?.precipitation_probability_max?.[idx] ?? 0)),
      conditionCode: Number(raw.daily?.weather_code?.[idx] ?? 0),
    }));

    const snapshot: WeatherSnapshot = {
      location,
      temperatureC: tempC,
      feelsLikeC,
      humidityPct,
      windKmh,
      precipitationProbPct: rainProbPct,
      conditionLabel: describeWmoCode(conditionCode),
      conditionCode,
      farmingAdvice: buildFarmingWeatherAdvice({ tempC, rainProbPct, humidityPct, windKmh }),
      daily,
      source: 'Open-Meteo Live Weather',
      fetchedAt: new Date().toISOString(),
    };

    if (weatherCache.size > 100) {
      const oldest = weatherCache.keys().next().value;
      if (oldest) weatherCache.delete(oldest);
    }
    weatherCache.set(cacheKey, { data: snapshot, expiresAt: Date.now() + 30 * 60 * 1000 });
    res.json(snapshot);
  } catch {
    res.status(502).json({ error: 'Unable to fetch local Open-Meteo weather forecast right now.' });
  }
});

app.get('/api/markets', (_req, res) => {
  res.json({
    markets: AGRICULTURAL_MARKETS,
    total: AGRICULTURAL_MARKETS.length,
  });
});

app.get('/api/commodities', async (_req, res) => {
  try {
    const directory = await fetchCommodityDirectory();
    res.json({
      commodities: COMMODITIES_CATALOG,
      liveCommodities: directory.summaries,
      providerStatus: directory.status,
      total: directory.summaries.length || COMMODITIES_CATALOG.length,
    });
  } catch {
    res.json({
      commodities: COMMODITIES_CATALOG,
      liveCommodities: [],
      total: COMMODITIES_CATALOG.length,
    });
  }
});

async function handleMarketPrices(req: express.Request, res: express.Response) {
  try {
    const limitRaw = Number(req.query.limit);
    const offsetRaw = Number(req.query.offset);
    const limit = Number.isFinite(limitRaw) ? Math.min(Math.max(Math.trunc(limitRaw), 1), 250) : 100;
    const offset = Number.isFinite(offsetRaw) ? Math.max(Math.trunc(offsetRaw), 0) : 0;

    const payload = await queryMarketPrices({
      state: sanitizeString(req.query.state, 80),
      district: sanitizeString(req.query.district, 80),
      market: sanitizeString(req.query.market, 100),
      commodity: sanitizeString(req.query.commodity, 100),
      category: sanitizeString(req.query.category, 60),
      variety: sanitizeString(req.query.variety, 80),
      grade: sanitizeString(req.query.grade, 40),
      date: sanitizeString(req.query.date, 40),
      search: sanitizeString(req.query.search, 100),
      limit,
      offset,
    });

    res.json(payload);
  } catch (err: unknown) {
    const e = err as Error & {
      statusCode?: number;
      code?: string;
    };
    res.status(e.statusCode || 502).json({
      error: e.message || 'Failed to retrieve live open-source market prices.',
      code: e.code || 'MARKET_API_ERROR',
    });
  }
}

app.get('/api/market-prices', handleMarketPrices);
app.get('/api/mandi-prices', handleMarketPrices);

app.get('/api/market-prices/compare', async (req, res) => {
  try {
    const commodity = sanitizeString(req.query.commodity, 80) || 'Tomato';
    const originId = sanitizeString(req.query.originId, 40) || 'kurnool';
    const quantityKg = Math.max(1, Math.min(100000, Number(req.query.quantityKg) || 1000));
    const commissionPct = Math.max(0, Math.min(20, Number(req.query.commissionPct) || 4));
    const spoilagePer100Km = Math.max(0, Math.min(15, Number(req.query.spoilagePer100Km) || 1.5));
    const baseRatePerKm = Math.max(1, Math.min(200, Number(req.query.baseRatePerKm) || 18));

    const priceRes = await queryMarketPrices({
      commodity,
      limit: 60,
      offset: 0,
    });

    const originLoc =
      AGRICULTURAL_MARKETS.find(
        (m) => m.id === originId || m.name.toLowerCase().includes(originId.toLowerCase())
      ) || AGRICULTURAL_MARKETS[0];

    const seenMarkets = new Set<string>();
    const rows = priceRes.records
      .map((rec) => {
        const key = `${rec.market.toLowerCase()}|${rec.state.toLowerCase()}`;
        if (seenMarkets.has(key)) return null;
        seenMarkets.add(key);

        const knownLoc = AGRICULTURAL_MARKETS.find(
          (m) =>
            m.name.toLowerCase() === rec.market.toLowerCase() ||
            m.district.toLowerCase() === rec.district.toLowerCase()
        );
        const coords = resolveLocationCoords(rec.market, rec.district, rec.state);
        if (!knownLoc && (typeof coords.lat !== 'number' || typeof coords.lng !== 'number')) {
          return null;
        }

        const destLoc: MarketLocation = knownLoc || {
          id: rec.id,
          name: rec.market,
          district: rec.district,
          state: rec.state,
          lat: coords.lat!,
          lng: coords.lng!,
        };

        return buildMarketComparisonRow({
          marketLocation: destLoc,
          originLocation: originLoc,
          sellingPricePerKg: rec.modalPricePerKg,
          quantityKg,
          spoilagePercentPer100Km: spoilagePer100Km,
          baseRatePerKm,
          loadingPerKg: 0.6,
          commissionPercent: commissionPct,
          packagingPerKg: 1.2,
          otherExpenses: 200,
          dataSource: rec.dataSource,
          lastUpdated: rec.arrivalDate || rec.lastUpdated,
        });
      })
      .filter((r): r is NonNullable<typeof r> => r !== null)
      .sort((a, b) => b.expectedNetProfit - a.expectedNetProfit);

    res.json({
      commodity,
      origin: originLoc,
      quantityKg,
      dataSource: priceRes.dataSource,
      sourceLabel: priceRes.sourceLabel,
      comparisons: rows,
    });
  } catch (err) {
    res.status(500).json({
      error: err instanceof Error ? err.message : 'Comparison error',
    });
  }
});

app.get('/api/market-prices/trends', async (req, res) => {
  try {
    const commodity = sanitizeString(req.query.commodity, 80) || 'Tomato';
    const market = sanitizeString(req.query.market, 80);
    const data = await getPriceTrends(commodity, market);
    res.json(data);
  } catch (err) {
    res.status(500).json({
      commodity: sanitizeString(req.query.commodity, 80) || 'Tomato',
      market: sanitizeString(req.query.market, 80) || 'All Mandis',
      dataSource: 'unavailable',
      note: err instanceof Error ? err.message : 'Failed to load historical trends.',
      points: [],
    });
  }
});

app.get('/api/routing/estimate', async (req, res) => {
  const originLat = Number(req.query.originLat);
  const originLng = Number(req.query.originLng);
  const destLat = Number(req.query.destLat);
  const destLng = Number(req.query.destLng);

  if (!isValidLatLng(originLat, originLng) || !isValidLatLng(destLat, destLng)) {
    res.status(400).json({ error: 'Valid originLat, originLng, destLat, and destLng are required.' });
    return;
  }

  // Optional intermediate waypoints formatted as "lat,lng;lat,lng"
  const rawWaypoints = sanitizeString(req.query.waypoints, 400);
  const waypoints: Array<{ lat: number; lng: number }> = [];
  if (rawWaypoints) {
    for (const pair of rawWaypoints.split(';').slice(0, 6)) {
      const [latStr, lngStr] = pair.split(',');
      const lat = Number(latStr);
      const lng = Number(lngStr);
      if (isValidLatLng(lat, lng)) {
        waypoints.push({ lat, lng });
      }
    }
  }

  const estimate = await estimateRoadRoute({
    originLat,
    originLng,
    destLat,
    destLng,
    waypoints,
  });
  res.json(estimate);
});

app.post('/api/profit/calculate', (req, res) => {
  const body = req.body as Partial<SmartProfitInputs>;
  if (!body || typeof body !== 'object' || !Number.isFinite(Number(body.quantityKg))) {
    res.status(400).json({ error: 'Valid profit calculation inputs are required.' });
    return;
  }

  const safeInputs: SmartProfitInputs = {
    commodity: sanitizeString(body.commodity, 80) || 'Tomato',
    quantityKg: Math.max(0, Number(body.quantityKg) || 0),
    startingLocation: sanitizeString(body.startingLocation, 80) || 'Kurnool',
    destinationMarket: sanitizeString(body.destinationMarket, 80) || 'Hyderabad',
    expectedSellingPricePerKg: Math.max(0, Number(body.expectedSellingPricePerKg) || 0),
    localMarketPricePerKg: Math.max(0, Number(body.localMarketPricePerKg) || 0),
    vehicleType: (body.vehicleType && body.vehicleType in VEHICLE_SPECS
      ? body.vehicleType
      : 'Tata Ace') as VehicleType,
    transportMode: body.transportMode === 'fuel_plus_hire' ? 'fuel_plus_hire' : 'all_inclusive',
    transportCost: Math.max(0, Number(body.transportCost) || 0),
    fuelCost: Math.max(0, Number(body.fuelCost) || 0),
    loadingAndUnloadingCharges: Math.max(0, Number(body.loadingAndUnloadingCharges) || 0),
    marketCommissionPercent: Math.max(0, Math.min(25, Number(body.marketCommissionPercent) || 0)),
    packagingCost: Math.max(0, Number(body.packagingCost) || 0),
    labourExpenses: Math.max(0, Number(body.labourExpenses) || 0),
    spoilagePercent: Math.max(0, Math.min(100, Number(body.spoilagePercent) || 0)),
    otherExpenses: Math.max(0, Number(body.otherExpenses) || 0),
    sharedTransportCostOverride:
      typeof body.sharedTransportCostOverride === 'number'
        ? Math.max(0, body.sharedTransportCostOverride)
        : null,
  };

  res.json({
    inputs: safeInputs,
    result: calculateSmartProfit(safeInputs),
  });
});

app.post('/api/transport/expenses/calculate', (req, res) => {
  const body = req.body as {
    totalVehicleCost?: number;
    method?: CostSharingMethod;
    participants?: Array<{ id: string; name: string; weightKg: number; customShare?: number }>;
  };

  if (!Array.isArray(body?.participants)) {
    res.status(400).json({ error: 'participants array is required.' });
    return;
  }

  const method: CostSharingMethod =
    body.method === 'equal' || body.method === 'custom' ? body.method : 'weight';

  const split = calculateSharedTransportSplit({
    totalVehicleCost: Math.max(0, Number(body.totalVehicleCost) || 0),
    method,
    participants: body.participants.slice(0, 20),
  });

  res.json({ method, split });
});

app.post('/api/transport/matches', (req, res) => {
  const body = req.body as {
    originName?: string;
    originLat?: number;
    originLng?: number;
    destinationName?: string;
    destinationLat?: number;
    destinationLng?: number;
    quantityKg?: number;
    travelDate?: string;
    trips?: TransportTrip[];
  };

  if (!Array.isArray(body?.trips)) {
    res.status(400).json({ error: 'trips array is required.' });
    return;
  }

  const matches = matchCompatibleTrips({
    originName: sanitizeString(body.originName, 80),
    originLat: Number(body.originLat) || 15.8281,
    originLng: Number(body.originLng) || 78.0373,
    destinationName: sanitizeString(body.destinationName, 80),
    destinationLat: Number(body.destinationLat) || 17.4697,
    destinationLng: Number(body.destinationLng) || 78.4879,
    quantityKg: Math.max(1, Number(body.quantityKg) || 500),
    travelDate: sanitizeString(body.travelDate, 10) || new Date().toISOString().slice(0, 10),
    trips: body.trips.slice(0, 100),
  });

  res.json({ matches });
});

const LANGUAGE_INSTRUCTIONS: Record<Language, string> = {
  en: 'Respond in clear, simple English suited for Indian farmers and agricultural traders.',
  hi: 'केवल सरल, स्पष्ट हिंदी (देवनागरी लिपि) में उत्तर दें जो भारतीय किसानों के लिए आसानी से समझ में आए।',
  te: 'భారతీయ రైతులకు సులభంగా అర్థమయ్యే సరళమైన, స్పష్టమైన తెలుగులో (తెలుగు లిపిలో) సమాధానం ఇవ్వండి. రైతు తెలుగు ఇంగ్లీష్ అక్షరాలలో (Tenglish) అడిగినా కూడా స్పష్టమైన తెలుగు మరియు అవసరమైన చోట సాధారణ మండి పదాలతో జవాబు ఇవ్వండి.',
};

// ---------------------------------------------------------------------------
// AI Crop Doctor & Post-Harvest Freshness / Shelf-Life Vision Analysis
// ---------------------------------------------------------------------------
app.post('/api/crop-doctor/analyze', async (req, res) => {
  const ip = req.ip || 'local';
  if (!checkRateLimit(ip, 20)) {
    res.status(429).json({ error: 'Too many scan requests. Please wait a minute and try again.' });
    return;
  }

  try {
    const geminiKey = process.env.GEMINI_API_KEY?.trim();
    if (!geminiKey || geminiKey === 'MY_GEMINI_API_KEY') {
      res.status(503).json({
        error: 'GEMINI_API_KEY is not configured on the server.',
        code: 'GEMINI_KEY_MISSING',
      });
      return;
    }

    const body = req.body as {
      imageBase64?: unknown;
      mimeType?: unknown;
      mode?: unknown;
      language?: unknown;
      cropHint?: unknown;
      ambientTempC?: unknown;
      plannedTransitHours?: unknown;
    };

    const rawBase64 = typeof body?.imageBase64 === 'string' ? body.imageBase64.trim() : '';
    const cleanedBase64 = rawBase64.replace(/^data:image\/[a-zA-Z+]+;base64,/, '');
    if (!cleanedBase64 || cleanedBase64.length < 100) {
      res.status(400).json({ error: 'Please capture or upload a clear crop or vegetable photo.' });
      return;
    }
    if (cleanedBase64.length > 8_500_000) {
      res.status(413).json({ error: 'Image is too large. Please upload a smaller image (under 6 MB).' });
      return;
    }

    const rawMime = sanitizeString(body?.mimeType, 40).toLowerCase();
    const mimeType =
      rawMime === 'image/png' || rawMime === 'image/webp' ? rawMime : 'image/jpeg';

    const mode: CropDoctorMode =
      body?.mode === 'health' || body?.mode === 'freshness' ? body.mode : 'both';

    const langRaw = typeof body?.language === 'string' ? body.language : 'en';
    const language: Language = langRaw === 'hi' || langRaw === 'te' ? langRaw : 'en';

    const cropHint = sanitizeString(body?.cropHint, 60);
    const ambientTempC = Number.isFinite(Number(body?.ambientTempC))
      ? Math.max(5, Math.min(50, Number(body?.ambientTempC)))
      : 32;
    const plannedTransitHours = Number.isFinite(Number(body?.plannedTransitHours))
      ? Math.max(1, Math.min(72, Number(body?.plannedTransitHours)))
      : 6;

    const modeGuidance =
      mode === 'health'
        ? 'Focus deeply on crop/plant health, leaf or fruit diseases, pests, nutrient deficiencies, soil/irrigation stress, and exactly what the farmer needs to change or treat.'
        : mode === 'freshness'
          ? 'Focus deeply on harvested produce selling readiness, mandi grading (Grade-A/B/C), bruising/over-ripeness, realistic shelf-life duration (ambient Indian temperature, ventilated transit, cold storage), and step-by-step preservation methods to keep the produce fresh until sold.'
          : 'Provide a complete inspection covering BOTH: (1) Crop/produce health, defects, diseases, quality grade, and what needs to be changed; AND (2) Selling freshness, realistic shelf-life duration under Indian conditions, and exact steps to keep the vegetables/crop fresh until sold.';

    const prompt = [
      'You are KisanSetu Crop Doctor, an expert Indian agronomist and post-harvest mandi quality grader.',
      LANGUAGE_INSTRUCTIONS[language],
      modeGuidance,
      `Farmer context: Optional crop hint = "${cropHint || 'Auto-detect from photo'}", Local ambient temperature = ~${ambientTempC}°C, Planned transit to mandi = ~${plannedTransitHours} hours.`,
      'Inspect the attached photo carefully and honestly:',
      '1. If the photo is NOT a crop, plant, vegetable, fruit, grain, spice, or agricultural produce, set `isCropImage: false` and explain gently in `verdictHeadline` and `healthSummary`.',
      '2. Detect the exact crop/vegetable name (keep standard English name or clear local name).',
      '3. Assess whether the crop/produce is healthy/good or has visible blemishes, fungal spots, pest marks, wilting, sunscald, bruising, over-ripeness, or uneven grading.',
      '4. Give a realistic `qualityScore` (0-100), `qualityGrade` (Grade-A / Grade-B / Grade-C / Reject), and `overallStatus` (excellent / good / caution / critical).',
      '5. In `whatToChange`, list 3 to 5 clear, practical actions the farmer should take right now (e.g., sort out bruised pieces before crating, adjust irrigation/fungicide, harvest slightly earlier at breaker stage, avoid midday picking).',
      '6. In `freshnessWindow`, provide realistic Indian shelf-life estimates (`ambientDays` at ~' + ambientTempC + '°C, `ventilatedTransitDays`, `coldStorageDays`, `maxRecommendedTravelHours`, `sellingUrgency`, and `ripenessStage`).',
      '7. In `howToKeepFresh`, give 4 to 6 actionable preservation steps tailored to Indian farmers until sold (shade pre-cooling, ventilated 20kg plastic crates instead of tightly packed gunny sacks, newspaper lining, separating ripe/damaged items to stop ethylene spread, night/early-morning transport, zero-energy cool chamber / wet gunny cover).',
      '8. Write all text fields in the requested language while keeping enum values exactly as required by the schema.',
    ].join('\n');

    const aiClient = createAiClient(geminiKey);
    const response = await generateWithModelFallback(
      aiClient,
      {
        contents: [
          {
            role: 'user',
            parts: [
              {
                inlineData: {
                  data: cleanedBase64,
                  mimeType,
                },
              },
              { text: prompt },
            ],
          },
        ],
        config: {
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              isCropImage: { type: Type.BOOLEAN },
              detectedCrop: { type: Type.STRING },
              cropCategory: { type: Type.STRING },
              overallStatus: {
                type: Type.STRING,
                enum: ['excellent', 'good', 'caution', 'critical'],
              },
              qualityGrade: {
                type: Type.STRING,
                enum: ['Grade-A', 'Grade-B', 'Grade-C', 'Reject'],
              },
              qualityScore: { type: Type.NUMBER },
              verdictHeadline: { type: Type.STRING },
              healthSummary: { type: Type.STRING },
              detectedIssues: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    name: { type: Type.STRING },
                    severity: {
                      type: Type.STRING,
                      enum: ['none', 'mild', 'moderate', 'severe'],
                    },
                    evidence: { type: Type.STRING },
                    impactOnPrice: { type: Type.STRING },
                  },
                  required: ['name', 'severity', 'evidence', 'impactOnPrice'],
                },
              },
              whatToChange: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
              },
              freshnessWindow: {
                type: Type.OBJECT,
                properties: {
                  ambientDays: { type: Type.STRING },
                  ventilatedTransitDays: { type: Type.STRING },
                  coldStorageDays: { type: Type.STRING },
                  maxRecommendedTravelHours: { type: Type.NUMBER },
                  sellingUrgency: {
                    type: Type.STRING,
                    enum: ['immediate', 'within_24h', 'within_3_days', 'storable'],
                  },
                  ripenessStage: { type: Type.STRING },
                },
                required: [
                  'ambientDays',
                  'ventilatedTransitDays',
                  'coldStorageDays',
                  'maxRecommendedTravelHours',
                  'sellingUrgency',
                  'ripenessStage',
                ],
              },
              howToKeepFresh: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
              },
              packagingAdvice: { type: Type.STRING },
              marketReadinessTip: { type: Type.STRING },
              disclaimer: { type: Type.STRING },
            },
            required: [
              'isCropImage',
              'detectedCrop',
              'cropCategory',
              'overallStatus',
              'qualityGrade',
              'qualityScore',
              'verdictHeadline',
              'healthSummary',
              'detectedIssues',
              'whatToChange',
              'freshnessWindow',
              'howToKeepFresh',
              'packagingAdvice',
              'marketReadinessTip',
              'disclaimer',
            ],
          },
        },
      },
      ['gemini-3.5-flash-lite', 'gemini-4-hydrogen', 'gemini-2.5-flash']
    );

    const rawText = response.text?.trim();
    if (!rawText) {
      res.status(502).json({ error: 'Crop Doctor could not read this photo clearly. Please try a clearer photo.' });
      return;
    }

    const diagnosis = JSON.parse(rawText) as CropDiagnosisResult;
    diagnosis.qualityScore = Math.max(0, Math.min(100, Math.round(Number(diagnosis.qualityScore) || 0)));

    res.json({
      diagnosis,
      mode,
      language,
      analyzedAt: new Date().toISOString(),
    });
  } catch (err: unknown) {
    const friendly = formatFriendlyAiError(err, 'crop_doctor');
    res.status(friendly.status).json({ error: friendly.message });
  }
});

function classifyFarmerQuery(text: string): string {
  const q = text.toLowerCase();
  if (/transport|truck|vehicle|tata ace|lorry|shared|route|pickup|corridor|వాహన|రవాణా|गाड़ी|वाहन/.test(q)) {
    return 'Shared Transport';
  }
  if (/buyer|wholesaler|supermarket|bulk|trader|export|purchase|order|కొనుగోలు|వ్యాపారి|खरीदार/.test(q)) {
    return 'Bulk Buyers';
  }
  if (/profit|loss|spoilage|breakeven|commission|margin|expense|calculate|లాభం|నష్టం|మునాఫా|मुनाफा|लाभ/.test(q)) {
    return 'Profit Analysis';
  }
  if (/disease|fresh|shelf|spoil|leaf|spot|doctor|grade|crate|storage|రోగం|ताज़ा|खराब/.test(q)) {
    return 'Crop Doctor & Freshness';
  }
  if (/tractor|cold storage|gunny|plough|harvester|service|rental/.test(q)) {
    return 'Goods & Farm Services';
  }
  if (/rice|dal|atta|flour|oil|sugar|jaggery|grocery|groceries|బియ్యం|పప్పు|నూనె|चावल|दाल|तेल/.test(q)) {
    return 'Groceries & Staples';
  }
  if (/price|mandi|rate|tomato|onion|potato|chilli|turmeric|paddy|market|ధర|మండి|भाव|मंडी/.test(q)) {
    return 'Market Prices';
  }
  return 'Advisory';
}

async function handleAssistantChat(req: express.Request, res: express.Response) {
  const ip = req.ip || 'local';
  if (!checkRateLimit(ip, 30)) {
    res.status(429).json({ error: 'Too many requests. Please wait a moment and try again.' });
    return;
  }

  try {
    const geminiKey = process.env.GEMINI_API_KEY?.trim();
    if (!geminiKey || geminiKey === 'MY_GEMINI_API_KEY') {
      res.status(503).json({
        error: 'GEMINI_API_KEY is not configured on the server.',
        code: 'GEMINI_KEY_MISSING',
      });
      return;
    }

    const body = req.body as {
      message?: unknown;
      language?: unknown;
      history?: unknown;
      context?: {
        activeDataSource?: string;
        visibleRecords?: Array<{
          market: string;
          state: string;
          commodity: string;
          modalPricePerKg: number;
          arrivalDate?: string;
          lastUpdated: string;
        }>;
        profitSummary?: Record<string, unknown>;
        sharedTripsSummary?: Array<Record<string, unknown>>;
        buyerRequirementsSummary?: Array<Record<string, unknown>>;
      };
    };

    const message = sanitizeString(body?.message, 2000);
    if (!message) {
      res.status(400).json({ error: 'Please enter a question.', code: 'EMPTY_MESSAGE' });
      return;
    }

    const langRaw = typeof body?.language === 'string' ? body.language : 'en';
    const language: Language = langRaw === 'hi' || langRaw === 'te' ? langRaw : 'en';

    const historyItems = Array.isArray(body?.history)
      ? body.history
          .slice(-8)
          .filter(
            (item): item is { role: 'user' | 'assistant'; text: string } =>
              Boolean(item) &&
              typeof item === 'object' &&
              (item.role === 'user' || item.role === 'assistant') &&
              typeof item.text === 'string' &&
              item.text.trim().length > 0
          )
      : [];

    const ctx = body?.context;
    const contextParts: string[] = [];

    if (ctx) {
      contextParts.push('Market Data Source: Indian APMC & Regional Market Boards');
      if (Array.isArray(ctx.visibleRecords) && ctx.visibleRecords.length > 0) {
        contextParts.push(
          `Visible Market Prices:\n${ctx.visibleRecords
            .slice(0, 10)
            .map(
              (r) =>
                `- ${sanitizeString(r.commodity, 40)} at ${sanitizeString(r.market, 50)} (${sanitizeString(r.state, 30)}): ₹${Number(r.modalPricePerKg) || 0}/kg (Date: ${sanitizeString(r.arrivalDate || r.lastUpdated, 40)})`
            )
            .join('\n')}`
        );
      }
      if (ctx.profitSummary) {
        contextParts.push(`Active Profit Calculation: ${JSON.stringify(ctx.profitSummary).slice(0, 700)}`);
      }
      if (Array.isArray(ctx.sharedTripsSummary) && ctx.sharedTripsSummary.length > 0) {
        contextParts.push(
          `Available Shared Transport Trips:\n${JSON.stringify(ctx.sharedTripsSummary.slice(0, 5)).slice(0, 900)}`
        );
      }
      if (Array.isArray(ctx.buyerRequirementsSummary) && ctx.buyerRequirementsSummary.length > 0) {
        contextParts.push(
          `Active Bulk Buyer Requirements:\n${JSON.stringify(ctx.buyerRequirementsSummary.slice(0, 6)).slice(0, 900)}`
        );
      }
    }

    const systemInstruction = [
      'You are KisanSetu Kisan Mitra, a warm, practical agricultural market, crop health, freshness, groceries, farm services, bulk buyer, and shared transport advisor for Indian farmers.',
      LANGUAGE_INSTRUCTIONS[language],
      'Helpful rules:',
      '1. Refer to the Workspace Context below for current mandi prices, vehicles, and buyer orders; use Google Search if the farmer asks about something outside the workspace.',
      '2. Always factor in transportation expenses, spoilage, and net profit—never recommend a mandi solely because its gross price is highest.',
      '3. Speak warmly, respectfully, and practically like a trusted village agri-advisor—clean spacing, short bullet points, ₹, kg, quintal (1 quintal = 100 kg).',
      '',
      '--- WORKSPACE CONTEXT ---',
      contextParts.join('\n\n') || 'No extra workspace context attached.',
    ].join('\n');

    const historyText = historyItems
      .map((h) => `${h.role === 'user' ? 'User' : 'KisanSetu'}: ${h.text.slice(0, 1000)}`)
      .join('\n');

    const prompt = historyText
      ? `Previous conversation:\n${historyText}\n\nUser question: ${message}`
      : message;

    const aiClient = createAiClient(geminiKey);
    const response = await generateWithModelFallback(
      aiClient,
      {
        contents: prompt,
        config: {
          systemInstruction,
          tools: [{ googleSearch: {} }],
        },
      },
      ['gemini-3.5-flash-lite', 'gemini-4-hydrogen', 'gemini-2.5-flash']
    );

    const reply = response.text?.trim();
    if (!reply) {
      res.status(502).json({ error: 'The advisor returned an empty reply. Please ask again.' });
      return;
    }

    const rawChunks = response.candidates?.[0]?.groundingMetadata?.groundingChunks;
    const citations = Array.isArray(rawChunks)
      ? rawChunks
          .map((c) => ({
            title: c?.web?.title?.trim() || 'Market Source',
            uri: c?.web?.uri?.trim() || '',
          }))
          .filter((c) => Boolean(c.uri))
          .slice(0, 5)
      : [];

    res.json({
      reply,
      language,
      classification: classifyFarmerQuery(message),
      citations,
      timestamp: new Date().toISOString(),
    });
  } catch (err: unknown) {
    const friendly = formatFriendlyAiError(err, 'assistant');
    res.status(friendly.status).json({ error: friendly.message });
  }
}

app.post('/api/assistant/chat', handleAssistantChat);
app.post('/api/assistant', handleAssistantChat);

app.post('/api/voice/tts', async (req, res) => {
  const ip = req.ip || 'local';
  if (!checkRateLimit(ip, 30)) {
    res.status(429).json({ error: 'Rate limit exceeded for voice playback.' });
    return;
  }

  try {
    const geminiKey = process.env.GEMINI_API_KEY?.trim();
    if (!geminiKey || geminiKey === 'MY_GEMINI_API_KEY') {
      res.status(503).json({ error: 'GEMINI_API_KEY is not configured.' });
      return;
    }

    const text = sanitizeString(req.body?.text, 1200);
    if (!text) {
      res.status(400).json({ error: 'Text is required for speech synthesis.' });
      return;
    }

    const ttsClient = createTtsClient(geminiKey);
    const response = await generateWithModelFallback(
      ttsClient,
      {
        contents: [
          {
            role: 'user',
            parts: [
              {
                text,
                speechMetadata: {
                  style: 'Warm, clear, helpful agricultural advisor speaking calmly',
                },
              },
            ],
          },
        ],
        config: {
          responseModalities: ['AUDIO'],
          speechConfig: {
            voiceConfig: {
              prebuiltVoiceConfig: { voiceName: 'Aoede' },
            },
          },
        },
      },
      ['gemini-3.8-flash-lite-tts', 'gemini-2.5-flash-preview-tts']
    );

    const base64Audio = response.candidates?.[0]?.content?.parts?.[0]?.inlineData?.data;
    if (!base64Audio) {
      res.status(502).json({ error: 'No audio returned by TTS service.' });
      return;
    }

    res.json({
      audioBase64: base64Audio,
      mimeType: 'audio/wav',
    });
  } catch (err: unknown) {
    const friendly = formatFriendlyAiError(err, 'tts');
    res.status(friendly.status).json({ error: friendly.message });
  }
});
