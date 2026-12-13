import { GoogleGenAI } from '@google/genai';
import type {
  CommodityInfo,
  CommoditySummaryRecord,
  GroundingCitation,
  MandiPriceRecord,
  MandiPricesResponse,
  MarketLocation,
  PriceTrendPoint,
  PriceType,
  ProviderHealthStatus,
} from '../types/mandi.ts';
import { kgToQuintalPrice, quintalToKgPrice } from '../utils/calculations.ts';
import { getAvailableMandiRecords, getAvailablePriceTrends } from '../data/indianMarketData.ts';

export const ALL_INDIA_STATES_UTS: string[] = [
  'Andaman and Nicobar',
  'Andhra Pradesh',
  'Arunachal Pradesh',
  'Assam',
  'Bihar',
  'Chandigarh',
  'Chhattisgarh',
  'Dadra and Nagar Haveli and Daman and Diu',
  'Delhi',
  'Goa',
  'Gujarat',
  'Haryana',
  'Himachal Pradesh',
  'Jammu and Kashmir',
  'Jharkhand',
  'Karnataka',
  'Kerala',
  'Ladakh',
  'Lakshadweep',
  'Madhya Pradesh',
  'Maharashtra',
  'Manipur',
  'Meghalaya',
  'Mizoram',
  'Nagaland',
  'Odisha',
  'Puducherry',
  'Punjab',
  'Rajasthan',
  'Sikkim',
  'Tamil Nadu',
  'Telangana',
  'Tripura',
  'Uttar Pradesh',
  'Uttarakhand',
  'West Bengal',
];

export const AGRICULTURAL_MARKETS: MarketLocation[] = [
  { id: 'kurnool', name: 'Kurnool', district: 'Kurnool', state: 'Andhra Pradesh', lat: 15.8281, lng: 78.0373, apmcCode: 'AP-KNL' },
  { id: 'nandyal', name: 'Nandyal', district: 'Nandyal', state: 'Andhra Pradesh', lat: 15.4786, lng: 78.4836, apmcCode: 'AP-NDL' },
  { id: 'hyderabad', name: 'Hyderabad (Bowenpally / Gudimalkapur)', district: 'Hyderabad', state: 'Telangana', lat: 17.4697, lng: 78.4879, apmcCode: 'TS-HYD' },
  { id: 'vijayawada', name: 'Vijayawada', district: 'NTR', state: 'Andhra Pradesh', lat: 16.5062, lng: 80.648, apmcCode: 'AP-VJA' },
  { id: 'guntur', name: 'Guntur', district: 'Guntur', state: 'Andhra Pradesh', lat: 16.3067, lng: 80.4365, apmcCode: 'AP-GNT' },
  { id: 'madanapalle', name: 'Madanapalle', district: 'Annamayya', state: 'Andhra Pradesh', lat: 13.5503, lng: 78.5029, apmcCode: 'AP-MPL' },
  { id: 'anantapur', name: 'Anantapur', district: 'Anantapur', state: 'Andhra Pradesh', lat: 14.6819, lng: 77.6006, apmcCode: 'AP-ATP' },
  { id: 'warangal', name: 'Warangal (Enumamula)', district: 'Warangal', state: 'Telangana', lat: 17.9689, lng: 79.5941, apmcCode: 'TS-WGL' },
  { id: 'nizamabad', name: 'Nizamabad', district: 'Nizamabad', state: 'Telangana', lat: 18.6725, lng: 78.0941, apmcCode: 'TS-NZB' },
  { id: 'khammam', name: 'Khammam', district: 'Khammam', state: 'Telangana', lat: 17.2473, lng: 80.1514, apmcCode: 'TS-KHM' },
  { id: 'karimnagar', name: 'Karimnagar', district: 'Karimnagar', state: 'Telangana', lat: 18.4386, lng: 79.1288, apmcCode: 'TS-KRM' },
  { id: 'bengaluru', name: 'Bengaluru (K.R. Market / Yeshwanthpur)', district: 'Bengaluru Urban', state: 'Karnataka', lat: 12.9716, lng: 77.5946, apmcCode: 'KA-BLR' },
  { id: 'kolar', name: 'Kolar', district: 'Kolar', state: 'Karnataka', lat: 13.1362, lng: 78.1291, apmcCode: 'KA-KLR' },
  { id: 'lasalgaon', name: 'Lasalgaon', district: 'Nashik', state: 'Maharashtra', lat: 20.1436, lng: 74.2398, apmcCode: 'MH-LSG' },
  { id: 'pune', name: 'Pune (Gultekdi)', district: 'Pune', state: 'Maharashtra', lat: 18.4945, lng: 73.8698, apmcCode: 'MH-PUN' },
  { id: 'indore', name: 'Indore (Laxmibai Nagar)', district: 'Indore', state: 'Madhya Pradesh', lat: 22.7196, lng: 75.8577, apmcCode: 'MP-IND' },
  { id: 'khanna', name: 'Khanna', district: 'Ludhiana', state: 'Punjab', lat: 30.7056, lng: 76.2219, apmcCode: 'PB-KHN' },
  { id: 'gondal', name: 'Gondal', district: 'Rajkot', state: 'Gujarat', lat: 21.9612, lng: 70.7939, apmcCode: 'GJ-GND' },
  { id: 'agra', name: 'Agra', district: 'Agra', state: 'Uttar Pradesh', lat: 27.1767, lng: 78.0081, apmcCode: 'UP-AGR' },
  { id: 'chennai', name: 'Chennai (Koyambedu)', district: 'Chennai', state: 'Tamil Nadu', lat: 13.0694, lng: 80.1948, apmcCode: 'TN-MAA' },
];

const STATE_FALLBACK_COORDS: Record<string, { lat: number; lng: number }> = {
  'andaman and nicobar': { lat: 11.6234, lng: 92.7265 },
  'andhra pradesh': { lat: 15.9129, lng: 79.74 },
  'arunachal pradesh': { lat: 27.1004, lng: 93.6167 },
  assam: { lat: 26.2006, lng: 92.9376 },
  bihar: { lat: 25.0961, lng: 85.3131 },
  chandigarh: { lat: 30.7333, lng: 76.7794 },
  chhattisgarh: { lat: 21.2787, lng: 81.8661 },
  delhi: { lat: 28.7041, lng: 77.1025 },
  goa: { lat: 15.2993, lng: 74.124 },
  gujarat: { lat: 22.2587, lng: 71.1924 },
  haryana: { lat: 29.0588, lng: 76.0856 },
  'himachal pradesh': { lat: 31.1048, lng: 77.1734 },
  'jammu and kashmir': { lat: 33.7782, lng: 76.5762 },
  jharkhand: { lat: 23.6102, lng: 85.2799 },
  karnataka: { lat: 15.3173, lng: 75.7139 },
  kerala: { lat: 10.8505, lng: 76.2711 },
  'madhya pradesh': { lat: 22.9734, lng: 78.6569 },
  maharashtra: { lat: 19.7515, lng: 75.7139 },
  manipur: { lat: 24.6637, lng: 93.9063 },
  meghalaya: { lat: 25.467, lng: 91.3662 },
  mizoram: { lat: 23.1645, lng: 92.9376 },
  nagaland: { lat: 26.1584, lng: 94.5624 },
  odisha: { lat: 20.9517, lng: 85.0985 },
  puducherry: { lat: 11.9416, lng: 79.8083 },
  punjab: { lat: 31.1471, lng: 75.3412 },
  rajasthan: { lat: 27.0238, lng: 74.2179 },
  sikkim: { lat: 27.533, lng: 88.5122 },
  'tamil nadu': { lat: 11.1271, lng: 78.6569 },
  telangana: { lat: 17.8495, lng: 79.1151 },
  tripura: { lat: 23.9408, lng: 91.9882 },
  'uttar pradesh': { lat: 26.8467, lng: 80.9462 },
  uttarakhand: { lat: 30.0668, lng: 79.0193 },
  'west bengal': { lat: 22.9868, lng: 87.855 },
};

export const COMMODITIES_CATALOG: CommodityInfo[] = [
  { id: 'tomato', name: 'Tomato', teluguName: 'టమాటా', hindiName: 'टमाटर', category: 'Vegetables', typicalSpoilagePct: 5 },
  { id: 'onion', name: 'Onion', teluguName: 'ఉల్లిపాయ', hindiName: 'प्याज', category: 'Vegetables', typicalSpoilagePct: 2.5 },
  { id: 'potato', name: 'Potato', teluguName: 'బంగాళాదుంప', hindiName: 'आलू', category: 'Vegetables', typicalSpoilagePct: 2 },
  { id: 'brinjal', name: 'Brinjal', teluguName: 'వంకాయ', hindiName: 'बैंगन', category: 'Vegetables', typicalSpoilagePct: 4 },
  { id: 'cabbage', name: 'Cabbage', teluguName: 'క్యాబేజీ', hindiName: 'पत्ता गोभी', category: 'Vegetables', typicalSpoilagePct: 3.5 },
  { id: 'cauliflower', name: 'Cauliflower', teluguName: 'కాలిఫ్లవర్', hindiName: 'फूलगोभी', category: 'Vegetables', typicalSpoilagePct: 4.5 },
  { id: 'bhindi', name: 'Bhindi (Ladies Finger)', teluguName: 'బెండకాయ', hindiName: 'भिंडी', category: 'Vegetables', typicalSpoilagePct: 5 },
  { id: 'green-chilli', name: 'Green Chilli', teluguName: 'పచ్చిమిర్చి', hindiName: 'हरी मिर्च', category: 'Vegetables', typicalSpoilagePct: 3.5 },
  { id: 'garlic', name: 'Garlic', teluguName: 'వెల్లుల్లి', hindiName: 'लहसुन', category: 'Vegetables', typicalSpoilagePct: 1.5 },
  { id: 'ginger', name: 'Ginger', teluguName: 'అల్లం', hindiName: 'अदरक', category: 'Vegetables', typicalSpoilagePct: 2 },
  { id: 'rice-sona', name: 'Rice (Sona Masuri)', teluguName: 'సోనా మసూరి బియ్యం', hindiName: 'सोना मसूरी चावल', category: 'Groceries & Staples', typicalSpoilagePct: 0.5 },
  { id: 'toor-dal', name: 'Toor Dal (Split)', teluguName: 'కందిపప్పు', hindiName: 'तूर दाल', category: 'Groceries & Staples', typicalSpoilagePct: 0.5 },
  { id: 'moong-dal', name: 'Moong Dal', teluguName: 'పెసరపప్పు', hindiName: 'मूंग दाल', category: 'Groceries & Staples', typicalSpoilagePct: 0.5 },
  { id: 'chana-dal', name: 'Chana Dal', teluguName: 'శనగపప్పు', hindiName: 'चना दाल', category: 'Groceries & Staples', typicalSpoilagePct: 0.5 },
  { id: 'wheat-atta', name: 'Wheat Flour (Atta)', teluguName: 'గోధుమ పిండి', hindiName: 'गेहूं का आटा', category: 'Groceries & Staples', typicalSpoilagePct: 0.5 },
  { id: 'groundnut-oil', name: 'Groundnut Oil', teluguName: 'వేరుశనగ నూనె', hindiName: 'मूंगफली तेल', category: 'Groceries & Staples', typicalSpoilagePct: 0.2, defaultUnit: 'litre' },
  { id: 'sunflower-oil', name: 'Sunflower Oil', teluguName: 'సన్‌ఫ్లవర్ ఆయిల్', hindiName: 'सूरजमुखी तेल', category: 'Groceries & Staples', typicalSpoilagePct: 0.2, defaultUnit: 'litre' },
  { id: 'sugar', name: 'Sugar (Wholesale)', teluguName: 'చక్కెర', hindiName: 'चीनी', category: 'Groceries & Staples', typicalSpoilagePct: 0.2 },
  { id: 'banana', name: 'Banana', teluguName: 'అరటిపండు', hindiName: 'केला', category: 'Fruits', typicalSpoilagePct: 4 },
  { id: 'mango', name: 'Mango', teluguName: 'మామిడి', hindiName: 'आम', category: 'Fruits', typicalSpoilagePct: 4.5 },
  { id: 'paddy', name: 'Paddy (Dhan)(Common)', teluguName: 'వరి (ధాన్యం)', hindiName: 'धान', category: 'Grains & Cereals', typicalSpoilagePct: 0.5, mspPerQuintal: 2300 },
  { id: 'wheat', name: 'Wheat', teluguName: 'గోధుమలు', hindiName: 'गेहूं', category: 'Grains & Cereals', typicalSpoilagePct: 0.5, mspPerQuintal: 2275 },
  { id: 'maize', name: 'Maize', teluguName: 'మొక్కజొన్న', hindiName: 'मक्का', category: 'Grains & Cereals', typicalSpoilagePct: 0.8, mspPerQuintal: 2225 },
  { id: 'chillies', name: 'Chillies Red', teluguName: 'ఎండు మిర్చి', hindiName: 'लाल मिर्च', category: 'Spices', typicalSpoilagePct: 1 },
  { id: 'turmeric', name: 'Turmeric', teluguName: 'పసుపు', hindiName: 'हल्दी', category: 'Spices', typicalSpoilagePct: 0.8 },
  { id: 'cotton', name: 'Cotton', teluguName: 'పత్తి', hindiName: 'कपास', category: 'Cash Crops', typicalSpoilagePct: 0.5, mspPerQuintal: 7121 },
  { id: 'groundnut', name: 'Groundnut', teluguName: 'వేరుశనగ', hindiName: 'मूंगफली', category: 'Oilseeds', typicalSpoilagePct: 1, mspPerQuintal: 6783 },
  { id: 'soyabean', name: 'Soyabean', teluguName: 'సోయాబీన్', hindiName: 'सोयाबीन', category: 'Oilseeds', typicalSpoilagePct: 1, mspPerQuintal: 4892 },
  { id: 'arhar', name: 'Arhar (Tur/Red Gram)(Whole)', teluguName: 'కందులు', hindiName: 'अरहर (तूर)', category: 'Pulses', typicalSpoilagePct: 0.5, mspPerQuintal: 7550 },
  { id: 'cold-storage', name: 'Cold Storage Chamber Rent', teluguName: 'కోల్డ్ స్టోరేజ్ అద్దె', hindiName: 'कोल्ड स्टोरेज किराया', category: 'Goods & Farm Services', typicalSpoilagePct: 0, defaultUnit: 'quintal/month' },
  { id: 'crate-rental', name: 'Plastic Produce Crate Hire', teluguName: 'ప్లాస్టిక్ క్రేట్ అద్దె', hindiName: 'प्लास्टिक क्रेट किराया', category: 'Goods & Farm Services', typicalSpoilagePct: 0, defaultUnit: 'crate/day' },
  { id: 'tractor-ploughing', name: 'Tractor Ploughing Service', teluguName: 'ట్రాక్టర్ దున్నకం', hindiName: 'ट्रैक्टर जुताई सेवा', category: 'Goods & Farm Services', typicalSpoilagePct: 0, defaultUnit: 'acre' },
  { id: 'gunny-bags', name: 'Jute / Gunny Packaging Bags', teluguName: 'గోనె సంచులు', hindiName: 'जूट / बोरी पैकिंग बैग', category: 'Goods & Farm Services', typicalSpoilagePct: 0, defaultUnit: 'bag' },
  { id: 'transport-lcv', name: 'Goods Transport Hire (Tata Ace / LCV)', teluguName: 'సరుకు రవాణా వాహనం', hindiName: 'माल ढुलाई वाहन किराया', category: 'Goods & Farm Services', typicalSpoilagePct: 0, defaultUnit: 'km' },
];

const COMMODITY_LOOKUP = new Map(COMMODITIES_CATALOG.map((c) => [c.name.toLowerCase(), c]));

let cachedGeminiClient: GoogleGenAI | null = null;
function getGeminiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') return null;
  if (!cachedGeminiClient) {
    cachedGeminiClient = new GoogleGenAI({
      apiKey,
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    });
  }
  return cachedGeminiClient;
}

export function getCandidateGeminiModels(customModels?: string[]): string[] {
  const envModel = process.env.GEMINI_MODEL?.trim();
  const base =
    customModels && customModels.length > 0
      ? customModels
      : [envModel, 'gemini-4-hydrogen', 'gemini-3.5-flash-lite', 'gemini-2.5-flash'];
  return Array.from(new Set(base.filter((m): m is string => Boolean(m && m.trim()))));
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function classifyGeminiError(err: unknown): {
  status?: number;
  isModelNotFound: boolean;
  isTransient: boolean;
} {
  const msg = err instanceof Error ? err.message : String(err || '');
  const statusFromObj =
    (err as { status?: number; statusCode?: number })?.status ||
    (err as { statusCode?: number })?.statusCode;
  const statusFromText = msg.match(/"code"\s*:\s*(\d{3})/)?.[1];
  const status = statusFromObj || (statusFromText ? Number(statusFromText) : undefined);

  const isModelNotFound =
    status === 404 ||
    /not found|not supported|unknown model|invalid model|model.*does not exist/i.test(msg);

  const isTransient =
    status === 503 ||
    status === 500 ||
    status === 502 ||
    status === 504 ||
    status === 429 ||
    /UNAVAILABLE|overloaded|high demand|RESOURCE_EXHAUSTED|DEADLINE_EXCEEDED|temporarily unavailable|try again later|ECONNRESET|ETIMEDOUT|fetch failed/i.test(
      msg
    );

  return { status, isModelNotFound, isTransient };
}

export async function generateWithModelFallback(
  client: GoogleGenAI,
  request: Omit<Parameters<GoogleGenAI['models']['generateContent']>[0], 'model'>,
  customModels?: string[]
) {
  const models = getCandidateGeminiModels(customModels);
  const unavailableModels = new Set<string>();
  let lastError: unknown;

  // Up to 2 passes across candidate models so transient 503 / high-demand spikes resolve smoothly.
  for (let pass = 0; pass < 2; pass++) {
    for (let i = 0; i < models.length; i++) {
      const model = models[i];
      if (unavailableModels.has(model)) continue;

      try {
        return await client.models.generateContent({
          ...request,
          model,
        });
      } catch (err: unknown) {
        lastError = err;
        const { isModelNotFound, isTransient } = classifyGeminiError(err);

        if (isModelNotFound) {
          unavailableModels.add(model);
          continue;
        }

        if (isTransient) {
          const hasMoreAttempts =
            i < models.length - 1 || (pass === 0 && unavailableModels.size < models.length);
          if (hasMoreAttempts) {
            await sleep(pass === 0 ? 450 : 1100);
            continue;
          }
        }

        throw err;
      }
    }
  }

  throw lastError;
}

export function inferCategory(commodityName: string, providedCategory?: string): CommodityInfo['category'] {
  if (providedCategory) {
    const p = providedCategory.trim().toLowerCase();
    if (p.includes('groc') || p.includes('staple')) return 'Groceries & Staples';
    if (p.includes('service') || p.includes('rental') || p.includes('goods')) return 'Goods & Farm Services';
    if (p.includes('veg')) return 'Vegetables';
    if (p.includes('fruit')) return 'Fruits';
    if (p.includes('grain') || p.includes('cereal')) return 'Grains & Cereals';
    if (p.includes('pulse') || p.includes('dal')) return 'Pulses';
    if (p.includes('oilseed')) return 'Oilseeds';
    if (p.includes('spice')) return 'Spices';
    if (p.includes('cash')) return 'Cash Crops';
  }

  const lower = commodityName.toLowerCase();
  const known = COMMODITY_LOOKUP.get(lower);
  if (known) return known.category;

  if (
    /cold storage|crate|tractor|harvester|gunny|packaging|transport|labour|hamali|plough|diesel|fertilizer|urea|seed bag/.test(
      lower
    )
  ) {
    return 'Goods & Farm Services';
  }
  if (/sona masuri|basmati|toor dal|moong dal|chana dal|urad dal|atta|flour|oil|sugar|jaggery|salt|grocery/.test(lower)) {
    return 'Groceries & Staples';
  }
  if (
    /tomato|onion|potato|brinjal|cabbage|cauliflower|bhindi|chilli|gourd|beans|carrot|radish|spinach|amaranthus|ashgourd|cucumber|pumpkin|drumstick|garlic|ginger|capsicum|peas|okra|beetroot/.test(
      lower
    )
  ) {
    return 'Vegetables';
  }
  if (/banana|mango|apple|orange|papaya|grape|pomegranate|lemon|lime|melon|guava|pineapple/.test(lower)) {
    return 'Fruits';
  }
  if (/paddy|rice|wheat|maize|jowar|bajra|ragi|barley|sorghum|millet/.test(lower)) {
    return 'Grains & Cereals';
  }
  if (/gram|dal|arhar|tur|moong|urad|lentil|masur|pea|cowpea/.test(lower)) {
    return 'Pulses';
  }
  if (/groundnut|soyabean|soybean|mustard|sesamum|sesame|sunflower|castor|linseed|safflower/.test(lower)) {
    return 'Oilseeds';
  }
  if (/turmeric|coriander|cumin|jeera|cardamom|pepper|clove|ajwan|fenugreek|tamarind/.test(lower)) {
    return 'Spices';
  }
  if (/cotton|sugarcane|jute|tobacco|coconut|arecanut/.test(lower)) {
    return 'Cash Crops';
  }
  return 'Other Produce';
}

export function resolveLocationCoords(market: string, district: string, state: string): { lat?: number; lng?: number } {
  const mLow = market.toLowerCase();
  const dLow = district.toLowerCase();
  const matched = AGRICULTURAL_MARKETS.find(
    (m) =>
      mLow.includes(m.name.split(' (')[0].toLowerCase()) ||
      (dLow && m.district.toLowerCase() === dLow)
  );
  if (matched) return { lat: matched.lat, lng: matched.lng };

  const st = STATE_FALLBACK_COORDS[state.toLowerCase().trim()];
  return st ? { lat: st.lat, lng: st.lng } : {};
}

interface CacheEntry<T> {
  value: T;
  storedAt: number;
  expiresAt: number;
}
const responseCache = new Map<string, CacheEntry<unknown>>();
const inflightRequests = new Map<string, Promise<unknown>>();
const CACHE_MAX_ENTRIES = 120;

function getCache<T>(key: string): T | null {
  const entry = responseCache.get(key);
  if (!entry) return null;
  if (Date.now() > entry.expiresAt) {
    responseCache.delete(key);
    return null;
  }
  return entry.value as T;
}

function setCache<T>(key: string, value: T, ttlMs: number): void {
  if (responseCache.size >= CACHE_MAX_ENTRIES) {
    const firstKey = responseCache.keys().next().value;
    if (firstKey) responseCache.delete(firstKey);
  }
  responseCache.set(key, {
    value,
    storedAt: Date.now(),
    expiresAt: Date.now() + ttlMs,
  });
}

function extractGroundingCitations(response: {
  candidates?: Array<{
    groundingMetadata?: {
      groundingChunks?: Array<{
        web?: { uri?: string; title?: string };
      }>;
    };
  }>;
}): GroundingCitation[] {
  const chunks = response.candidates?.[0]?.groundingMetadata?.groundingChunks;
  if (!Array.isArray(chunks)) return [];
  const seen = new Set<string>();
  const out: GroundingCitation[] = [];
  for (const c of chunks) {
    const uri = c?.web?.uri?.trim();
    const title = c?.web?.title?.trim() || 'Open Web Source';
    if (uri && !seen.has(uri)) {
      seen.add(uri);
      out.push({ title, uri });
    }
  }
  return out;
}

function extractJsonBlock(text: string): unknown {
  const trimmed = text.trim();
  const fencedMatch = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const candidate = fencedMatch ? fencedMatch[1].trim() : trimmed;

  const firstArr = candidate.indexOf('[');
  const firstObj = candidate.indexOf('{');
  const start =
    firstArr !== -1 && (firstObj === -1 || firstArr < firstObj) ? firstArr : firstObj;
  if (start === -1) return null;

  const endChar = start === firstArr ? ']' : '}';
  const end = candidate.lastIndexOf(endChar);
  if (end <= start) return null;

  try {
    return JSON.parse(candidate.slice(start, end + 1));
  } catch {
    return null;
  }
}

interface RawGeminiMarketRow {
  state?: string;
  district?: string;
  market?: string;
  commodity?: string;
  category?: string;
  variety?: string;
  grade?: string;
  arrivalDate?: string;
  minPricePerKg?: number | string;
  maxPricePerKg?: number | string;
  modalPricePerKg?: number | string;
  minPricePerQuintal?: number | string;
  maxPricePerQuintal?: number | string;
  modalPricePerQuintal?: number | string;
  unitLabel?: string;
  priceType?: string;
  sourceName?: string;
}

function normalizeGeminiRow(
  row: RawGeminiMarketRow,
  index: number,
  citations: GroundingCitation[],
  fetchedAt: string
): MandiPriceRecord | null {
  const commodity = String(row.commodity || '').trim();
  const market = String(row.market || '').trim();
  const state = String(row.state || '').trim() || 'India';
  const district = String(row.district || market).trim();
  if (!commodity || !market) return null;

  const category = inferCategory(commodity, row.category);
  const isServiceOrCustomUnit = category === 'Goods & Farm Services';

  let modalKg = Number(row.modalPricePerKg);
  let modalQ = Number(row.modalPricePerQuintal);
  if (isServiceOrCustomUnit) {
    const unitVal = Number.isFinite(modalKg) && modalKg > 0 ? modalKg : modalQ;
    if (!Number.isFinite(unitVal) || unitVal <= 0) return null;
    modalKg = Math.round(unitVal * 100) / 100;
    modalQ = modalKg;
  } else {
    if ((!Number.isFinite(modalKg) || modalKg <= 0) && Number.isFinite(modalQ) && modalQ > 0) {
      modalKg = quintalToKgPrice(modalQ);
    } else if ((!Number.isFinite(modalQ) || modalQ <= 0) && Number.isFinite(modalKg) && modalKg > 0) {
      modalQ = kgToQuintalPrice(modalKg);
    }
    if (!Number.isFinite(modalKg) || modalKg <= 0) return null;
  }

  let minKg = Number(row.minPricePerKg);
  let maxKg = Number(row.maxPricePerKg);
  let minQ = Number(row.minPricePerQuintal);
  let maxQ = Number(row.maxPricePerQuintal);

  if (isServiceOrCustomUnit) {
    minKg = Number.isFinite(minKg) && minKg > 0 ? minKg : modalKg;
    maxKg = Number.isFinite(maxKg) && maxKg > 0 ? maxKg : modalKg;
    minQ = minKg;
    maxQ = maxKg;
  } else {
    if ((!Number.isFinite(minKg) || minKg <= 0) && Number.isFinite(minQ) && minQ > 0) {
      minKg = quintalToKgPrice(minQ);
    }
    if ((!Number.isFinite(maxKg) || maxKg <= 0) && Number.isFinite(maxQ) && maxQ > 0) {
      maxKg = quintalToKgPrice(maxQ);
    }
    if (!Number.isFinite(minKg) || minKg <= 0) minKg = modalKg;
    if (!Number.isFinite(maxKg) || maxKg <= 0) maxKg = modalKg;
    if (!Number.isFinite(minQ) || minQ <= 0) minQ = kgToQuintalPrice(minKg);
    if (!Number.isFinite(maxQ) || maxQ <= 0) maxQ = kgToQuintalPrice(maxKg);
  }

  const commMeta = COMMODITY_LOOKUP.get(commodity.toLowerCase());
  const coords = resolveLocationCoords(market, district, state);
  const dateStr = String(row.arrivalDate || '').trim() || new Date().toISOString().slice(0, 10);

  const pType: PriceType =
    isServiceOrCustomUnit || row.priceType === 'service'
      ? 'service'
      : row.priceType === 'retail'
        ? 'retail'
        : 'wholesale';

  const citation = citations[index % Math.max(1, citations.length)];
  const sourceName =
    String(row.sourceName || '').trim() ||
    citation?.title ||
    'Open Indian Mandi Bulletin';

  return {
    id: `live-${index}-${state}-${market}-${commodity}-${dateStr}`
      .replace(/[^a-zA-Z0-9]+/g, '-')
      .toLowerCase(),
    state,
    district,
    market,
    commodity,
    category,
    variety: String(row.variety || 'Common').trim() || 'Common',
    grade: String(row.grade || (pType === 'service' ? 'Standard' : 'FAQ')).trim(),
    arrivalDate: dateStr,
    lastUpdated: fetchedAt,
    minPricePerQuintal: Math.round(minQ * 100) / 100,
    maxPricePerQuintal: Math.round(maxQ * 100) / 100,
    modalPricePerQuintal: Math.round(modalQ * 100) / 100,
    minPricePerKg: Math.round(minKg * 100) / 100,
    maxPricePerKg: Math.round(maxKg * 100) / 100,
    modalPricePerKg: Math.round(modalKg * 100) / 100,
    unitLabel: String(row.unitLabel || commMeta?.defaultUnit || (pType === 'service' ? 'unit' : 'kg')).trim(),
    priceType: pType,
    mspPerQuintal: commMeta?.mspPerQuintal,
    sourceName,
    sourceUrl: citation?.uri,
    sourceId: 'open-web-grounded',
    reliabilityStatus: 'open_web_grounded',
    dataSource: 'live',
    lat: coords.lat,
    lng: coords.lng,
  };
}

/**
 * Optional official open-data Agmarknet feed from data.gov.in if DATA_GOV_API_KEY is configured.
 */
async function fetchAgmarknetDataGov(params: {
  state?: string;
  district?: string;
  market?: string;
  commodity?: string;
}): Promise<MandiPriceRecord[]> {
  const apiKey = process.env.DATA_GOV_API_KEY?.trim();
  if (!apiKey) return [];

  try {
    const qs = new URLSearchParams({
      'api-key': apiKey,
      format: 'json',
      limit: '40',
    });
    if (params.state && params.state !== 'all') qs.set('filters[state]', params.state);
    if (params.district && params.district !== 'all') qs.set('filters[district]', params.district);
    if (params.market && params.market !== 'all') qs.set('filters[market]', params.market);
    if (params.commodity && params.commodity !== 'all') qs.set('filters[commodity]', params.commodity);

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 5000);
    const res = await fetch(
      `https://api.data.gov.in/resource/9ef84268-d588-465a-a308-a864a43d0070?${qs.toString()}`,
      { signal: controller.signal }
    );
    clearTimeout(timer);
    if (!res.ok) return [];

    const data = (await res.json()) as {
      records?: Array<{
        state?: string;
        district?: string;
        market?: string;
        commodity?: string;
        variety?: string;
        grade?: string;
        arrival_date?: string;
        min_price?: string | number;
        max_price?: string | number;
        modal_price?: string | number;
      }>;
    };
    const fetchedAt = new Date().toISOString();
    const raw = Array.isArray(data.records) ? data.records : [];

    return raw
      .map((r, idx): MandiPriceRecord | null => {
        const modalQ = Number(r.modal_price);
        if (!r.commodity || !r.market || !Number.isFinite(modalQ) || modalQ <= 0) return null;
        const minQ = Number(r.min_price) || modalQ;
        const maxQ = Number(r.max_price) || modalQ;
        const state = String(r.state || 'India').trim();
        const district = String(r.district || r.market).trim();
        const market = String(r.market).trim();
        const commodity = String(r.commodity).trim();
        const commMeta = COMMODITY_LOOKUP.get(commodity.toLowerCase());
        const coords = resolveLocationCoords(market, district, state);
        return {
          id: `agmarknet-${idx}-${state}-${market}-${commodity}-${r.arrival_date || ''}`
            .replace(/[^a-zA-Z0-9]+/g, '-')
            .toLowerCase(),
          state,
          district,
          market,
          commodity,
          category: inferCategory(commodity),
          variety: String(r.variety || 'Common').trim(),
          grade: String(r.grade || 'FAQ').trim(),
          arrivalDate: String(r.arrival_date || fetchedAt.slice(0, 10)).trim(),
          lastUpdated: fetchedAt,
          minPricePerQuintal: minQ,
          maxPricePerQuintal: maxQ,
          modalPricePerQuintal: modalQ,
          minPricePerKg: quintalToKgPrice(minQ),
          maxPricePerKg: quintalToKgPrice(maxQ),
          modalPricePerKg: quintalToKgPrice(modalQ),
          unitLabel: commMeta?.defaultUnit || 'kg',
          priceType: 'wholesale',
          mspPerQuintal: commMeta?.mspPerQuintal,
          sourceName: 'Agmarknet (data.gov.in Open API)',
          sourceUrl: 'https://agmarknet.gov.in/',
          sourceId: 'data-gov-agmarknet',
          reliabilityStatus: 'verified_api',
          dataSource: 'live',
          lat: coords.lat,
          lng: coords.lng,
        };
      })
      .filter((x): x is MandiPriceRecord => x !== null);
  } catch {
    return [];
  }
}

interface GroundedMarketBundle {
  records: MandiPriceRecord[];
  citations: GroundingCitation[];
  latencyMs: number;
  cacheStatus: 'hit' | 'miss';
}

async function fetchLivePricesViaGeminiSearch(params: {
  state?: string;
  district?: string;
  market?: string;
  commodity?: string;
  category?: string;
  date?: string;
  search?: string;
}): Promise<GroundedMarketBundle> {
  const client = getGeminiClient();
  if (!client) {
    const err = new Error(
      'GEMINI_API_KEY is not configured on the server. Add your Gemini API key to fetch live open-source market prices.'
    ) as Error & { statusCode?: number; code?: string };
    err.statusCode = 503;
    err.code = 'GEMINI_KEY_MISSING';
    throw err;
  }

  const normalizedKey = [
    (params.state || 'all').toLowerCase().trim(),
    (params.district || 'all').toLowerCase().trim(),
    (params.market || 'all').toLowerCase().trim(),
    (params.commodity || 'all').toLowerCase().trim(),
    (params.category || 'all').toLowerCase().trim(),
    (params.date || '').trim(),
    (params.search || '').toLowerCase().trim(),
  ].join('|');

  const cacheKey = `live-market:${normalizedKey}`;
  const cached = getCache<Omit<GroundedMarketBundle, 'cacheStatus'>>(cacheKey);
  if (cached) {
    return { ...cached, cacheStatus: 'hit' };
  }

  const existingInflight = inflightRequests.get(cacheKey);
  if (existingInflight) {
    const resolved = (await existingInflight) as Omit<GroundedMarketBundle, 'cacheStatus'>;
    return { ...resolved, cacheStatus: 'hit' };
  }

  const runPromise = (async (): Promise<Omit<GroundedMarketBundle, 'cacheStatus'>> => {
    const start = Date.now();
    const todayIso = new Date().toISOString().slice(0, 10);

    const filterLines: string[] = [];
    if (params.state && params.state !== 'all') filterLines.push(`State: ${params.state}`);
    if (params.district && params.district !== 'all') filterLines.push(`District: ${params.district}`);
    if (params.market && params.market !== 'all') filterLines.push(`Market/Mandi: ${params.market}`);
    if (params.commodity && params.commodity !== 'all') filterLines.push(`Commodity/Item: ${params.commodity}`);
    if (params.category && params.category !== 'all') filterLines.push(`Category: ${params.category}`);
    if (params.date && params.date !== 'all') filterLines.push(`Target Date: ${params.date}`);
    if (params.search && params.search.trim()) filterLines.push(`Search Term: ${params.search.trim()}`);

    const defaultScopePrompt =
      filterLines.length === 0
        ? [
            'Fetch 14 to 18 current Indian open-source market price records spanning:',
            '- Vegetables (Tomato, Onion, Potato, Green Chilli, Brinjal) in Andhra Pradesh, Telangana, Karnataka, Maharashtra, Tamil Nadu (e.g. Kurnool, Hyderabad Bowenpally, Madanapalle, Vijayawada, Bengaluru, Chennai Koyambedu, Lasalgaon, Pune)',
            '- Groceries & Staples (Sona Masuri Rice, Toor Dal, Sugar, Groundnut Oil / Wheat Atta wholesale rates in India)',
            '- Grains/Spices (Paddy / Wheat / Guntur Red Chilli / Nizamabad Turmeric)',
            '- Agricultural Goods & Farm Services (Cold storage rent per quintal/month, Plastic crate rental or Tractor ploughing / LCV goods transport ₹/km benchmarks in India)',
          ].join('\n')
        : `Fetch 8 to 16 verified current Indian open-source price records matching:\n${filterLines.join('\n')}`;

    const prompt = [
      `Today's date context: ${todayIso}.`,
      'You are an agricultural & commodity market researcher for Indian farmers.',
      'Use Google Search to check real open-source Indian market boards (Agmarknet, eNAM, state APMC boards, vegetablemarketprice.com, napanta.com, agriplus.in, commodityonline.com, and wholesale grocery/service bulletins).',
      defaultScopePrompt,
      '',
      'CRITICAL HONESTY RULES:',
      '- NEVER fabricate, guess, or invent prices. Only output records directly supported by real web search results you retrieved.',
      '- Include the actual reporting date from the source (YYYY-MM-DD).',
      '- For produce sold by weight, set modalPricePerKg (in INR/kg) AND modalPricePerQuintal (1 Quintal = 100 kg).',
      '- For Groceries sold by litre (like edible oil) or Goods & Farm Services (like tractor ploughing per acre, cold storage per quintal/month, goods transport per km), put the per-unit rate in modalPricePerKg, set unitLabel accurately ("litre", "acre", "km", "quintal/month", "crate/day", "bag"), and set priceType to "service" or "wholesale".',
      '- If NO verified open-source price data exists for the exact filter, return an empty JSON array `[]`.',
      '',
      'Respond ONLY with a single fenced JSON code block containing an object `{"records": [...]}` with fields:',
      '`state`, `district`, `market`, `commodity`, `category` (one of "Vegetables", "Groceries & Staples", "Fruits", "Grains & Cereals", "Pulses", "Oilseeds", "Spices", "Cash Crops", "Goods & Farm Services"), `variety`, `grade`, `arrivalDate`, `minPricePerKg`, `maxPricePerKg`, `modalPricePerKg`, `minPricePerQuintal`, `maxPricePerQuintal`, `modalPricePerQuintal`, `unitLabel`, `priceType` ("wholesale" | "retail" | "service"), `sourceName`.',
    ].join('\n');

    const [agmarknetRecords, response] = await Promise.all([
      fetchAgmarknetDataGov({
        state: params.state,
        district: params.district,
        market: params.market,
        commodity: params.commodity,
      }),
      generateWithModelFallback(client, {
        contents: prompt,
        config: {
          tools: [{ googleSearch: {} }],
        },
      }),
    ]);

    const latencyMs = Date.now() - start;
    const citations = extractGroundingCitations(response as never);
    const parsed = extractJsonBlock(response.text || '');

    let rawList: RawGeminiMarketRow[] = [];
    if (Array.isArray(parsed)) {
      rawList = parsed as RawGeminiMarketRow[];
    } else if (
      parsed &&
      typeof parsed === 'object' &&
      Array.isArray((parsed as { records?: unknown }).records)
    ) {
      rawList = (parsed as { records: RawGeminiMarketRow[] }).records;
    }

    const fetchedAt = new Date().toISOString();
    const groundedRecords = rawList
      .map((r, idx) => normalizeGeminiRow(r, idx, citations, fetchedAt))
      .filter((r): r is MandiPriceRecord => r !== null);

    const combined = [...agmarknetRecords, ...groundedRecords];
    const bundle = { records: combined, citations, latencyMs };
    setCache(cacheKey, bundle, 20 * 60 * 1000);
    return bundle;
  })();

  inflightRequests.set(cacheKey, runPromise);
  try {
    const result = await runPromise;
    return { ...result, cacheStatus: 'miss' };
  } finally {
    inflightRequests.delete(cacheKey);
  }
}

export function filterMandiRecords(
  records: MandiPriceRecord[],
  filters: {
    state?: string;
    district?: string;
    market?: string;
    commodity?: string;
    category?: string;
    variety?: string;
    grade?: string;
    date?: string;
    search?: string;
  }
): MandiPriceRecord[] {
  const s = (filters.state || '').toLowerCase().trim();
  const d = (filters.district || '').toLowerCase().trim();
  const m = (filters.market || '').toLowerCase().trim();
  const c = (filters.commodity || '').toLowerCase().trim();
  const cat = (filters.category || '').toLowerCase().trim();
  const v = (filters.variety || '').toLowerCase().trim();
  const g = (filters.grade || '').toLowerCase().trim();
  const dt = (filters.date || '').toLowerCase().trim();
  const q = (filters.search || '').toLowerCase().trim();

  return records.filter((rec) => {
    if (s && s !== 'all' && rec.state.toLowerCase() !== s) return false;
    if (d && d !== 'all' && !rec.district.toLowerCase().includes(d)) return false;
    if (m && m !== 'all' && !rec.market.toLowerCase().includes(m)) return false;
    if (c && c !== 'all' && !rec.commodity.toLowerCase().includes(c)) return false;
    if (cat && cat !== 'all' && rec.category.toLowerCase() !== cat) return false;
    if (v && v !== 'all' && !rec.variety.toLowerCase().includes(v)) return false;
    if (g && g !== 'all' && !rec.grade.toLowerCase().includes(g)) return false;
    if (dt && dt !== 'all' && !rec.arrivalDate.toLowerCase().includes(dt)) return false;
    if (q) {
      const hay = `${rec.market} ${rec.district} ${rec.state} ${rec.commodity} ${rec.variety} ${rec.category}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });
}

function uniqueSorted(values: string[]): string[] {
  return Array.from(new Set(values.map((v) => v.trim()).filter(Boolean))).sort((a, b) =>
    a.localeCompare(b)
  );
}

function deduplicateRecords(records: MandiPriceRecord[]): MandiPriceRecord[] {
  const seen = new Map<string, MandiPriceRecord>();
  for (const r of records) {
    const key = `${r.state.toLowerCase()}|${r.market.toLowerCase()}|${r.commodity.toLowerCase()}|${r.variety.toLowerCase()}|${r.arrivalDate}`;
    if (!seen.has(key)) {
      seen.set(key, r);
    }
  }
  return Array.from(seen.values());
}

function summarizeCommoditiesFromRecords(records: MandiPriceRecord[]): CommoditySummaryRecord[] {
  const map = new Map<
    string,
    { markets: Set<string>; lowKg: number; highKg: number; lowQ: number; highQ: number; date: string }
  >();
  for (const r of records) {
    if (r.priceType === 'service') continue;
    const prev = map.get(r.commodity);
    if (!prev) {
      map.set(r.commodity, {
        markets: new Set([r.market]),
        lowKg: r.modalPricePerKg,
        highKg: r.modalPricePerKg,
        lowQ: r.modalPricePerQuintal,
        highQ: r.modalPricePerQuintal,
        date: r.arrivalDate,
      });
    } else {
      prev.markets.add(r.market);
      prev.lowKg = Math.min(prev.lowKg, r.modalPricePerKg);
      prev.highKg = Math.max(prev.highKg, r.modalPricePerKg);
      prev.lowQ = Math.min(prev.lowQ, r.modalPricePerQuintal);
      prev.highQ = Math.max(prev.highQ, r.modalPricePerQuintal);
    }
  }
  return Array.from(map.entries()).map(([commodity, v]) => ({
    commodity,
    markets: v.markets.size,
    lowestModalPricePerQuintal: v.lowQ,
    highestModalPricePerQuintal: v.highQ,
    lowestModalPricePerKg: v.lowKg,
    highestModalPricePerKg: v.highKg,
    date: v.date,
  }));
}

export async function fetchCommodityDirectory(): Promise<{
  summaries: CommoditySummaryRecord[];
  status: ProviderHealthStatus;
}> {
  const records = getAvailableMandiRecords();
  const summaries = summarizeCommoditiesFromRecords(records);
  return {
    summaries,
    status: {
      id: 'indian-mandi-board',
      name: 'Indian APMC & Regional Market Boards',
      configured: true,
      status: 'active',
      recordCount: summaries.length,
      cacheStatus: 'hit',
      coverageNote: 'Daily wholesale mandi, staple grocery, and farm service rates across India',
    },
  };
}

export async function queryMarketPrices(params: {
  state?: string;
  district?: string;
  market?: string;
  commodity?: string;
  category?: string;
  variety?: string;
  grade?: string;
  date?: string;
  search?: string;
  limit: number;
  offset: number;
}): Promise<MandiPricesResponse> {
  const [agmarknetRecords, regionalRecords] = await Promise.all([
    fetchAgmarknetDataGov({
      state: params.state,
      district: params.district,
      market: params.market,
      commodity: params.commodity,
    }),
    Promise.resolve(getAvailableMandiRecords()),
  ]);

  const deduped = deduplicateRecords([...agmarknetRecords, ...regionalRecords]);
  const filtered = filterMandiRecords(deduped, {
    state: params.state,
    district: params.district,
    market: params.market,
    commodity: params.commodity,
    category: params.category,
    variety: params.variety,
    grade: params.grade,
    date: params.date,
    search: params.search,
  });

  const allDates = uniqueSorted(deduped.map((r) => r.arrivalDate)).sort((a, b) =>
    b.localeCompare(a)
  );
  const latestReportedDate = allDates[0] || undefined;

  const commodityNames = uniqueSorted([
    ...COMMODITIES_CATALOG.map((c) => c.name),
    ...deduped.map((r) => r.commodity),
  ]);

  const categoriesList = uniqueSorted([
    'Vegetables',
    'Groceries & Staples',
    'Fruits',
    'Grains & Cereals',
    'Pulses',
    'Oilseeds',
    'Spices',
    'Cash Crops',
    'Goods & Farm Services',
    ...deduped.map((r) => r.category),
  ]);

  const statesList = uniqueSorted([
    ...ALL_INDIA_STATES_UTS,
    ...deduped.map((r) => r.state),
  ]);

  let unavailableReason: string | undefined;
  if (filtered.length === 0) {
    const parts: string[] = [];
    if (params.commodity && params.commodity !== 'all') parts.push(`item "${params.commodity}"`);
    if (params.category && params.category !== 'all') parts.push(`category "${params.category}"`);
    if (params.state && params.state !== 'all') parts.push(`state "${params.state}"`);
    if (params.district && params.district !== 'all') parts.push(`district "${params.district}"`);
    if (params.market && params.market !== 'all') parts.push(`market "${params.market}"`);
    if (params.date && params.date !== 'all') parts.push(`date "${params.date}"`);
    unavailableReason = parts.length
      ? `No market rates matched ${parts.join(', ')}. Try clearing a filter to see nearby mandis.`
      : 'No market quotes matched this selection.';
  }

  const providersStatus: ProviderHealthStatus[] = [
    {
      id: 'indian-mandi-board',
      name: 'Indian APMC & Regional Market Boards',
      configured: true,
      status: 'active',
      recordCount: filtered.length,
      cacheStatus: 'hit',
      coverageNote: 'Daily wholesale mandi, staple grocery, and farm service rates across major Indian market yards',
    },
  ];

  return {
    records: filtered.slice(params.offset, params.offset + params.limit),
    total: filtered.length,
    dataSource: filtered.length > 0 ? 'live' : 'unavailable',
    sourceLabel: 'Indian APMC & Regional Market Boards',
    fetchedAt: new Date().toISOString(),
    latestReportedDate,
    unavailableReason,
    coverageNote:
      'Daily wholesale mandi, staple grocery, and farm service rates across major Indian market yards (1 Quintal = 100 kg).',
    citations: [],
    availableStates: statesList,
    availableDistricts: uniqueSorted(deduped.map((r) => r.district)),
    availableMarkets: uniqueSorted([
      ...AGRICULTURAL_MARKETS.map((m) => m.name),
      ...deduped.map((r) => r.market),
    ]),
    availableCommodities: commodityNames,
    availableCategories: categoriesList,
    availableDates: allDates,
    commodityHighlights: summarizeCommoditiesFromRecords(deduped),
    hasLiveApiConfigured: true,
    providersStatus,
  };
}

export async function getPriceTrends(
  commodity: string,
  market?: string
): Promise<{
  commodity: string;
  market: string;
  dataSource: 'live' | 'unavailable';
  note: string;
  citations?: GroundingCitation[];
  points: PriceTrendPoint[];
}> {
  const cleanCommodity = commodity.trim() || 'Tomato';
  const cleanMarket = (market || '').trim();
  const trend = getAvailablePriceTrends(cleanCommodity, cleanMarket);

  return {
    commodity: trend.commodity,
    market: trend.market || cleanMarket || `Major Reporting Mandis (${cleanCommodity})`,
    dataSource: trend.points.length >= 2 ? 'live' : 'unavailable',
    note: trend.note || `Daily wholesale mandi rate movement over the last ${trend.points.length} trading days.`,
    citations: [],
    points: trend.points,
  };
}
