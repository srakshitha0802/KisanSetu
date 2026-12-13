import type {
  CostSharingMethod,
  MarketComparisonRow,
  MarketLocation,
  RouteMatchResult,
  SmartProfitInputs,
  SmartProfitResult,
  TransportTrip,
  VehicleSpec,
  VehicleType,
} from '../types/mandi.ts';

export const VEHICLE_SPECS: Record<VehicleType, VehicleSpec> = {
  'Mini Goods Vehicle': {
    type: 'Mini Goods Vehicle',
    typicalCapacityKg: 750,
    defaultMileageKmPerLitre: 18,
    defaultBaseRatePerKm: 16,
    defaultLoadingCharge: 400,
  },
  'Tata Ace': {
    type: 'Tata Ace',
    typicalCapacityKg: 1000,
    defaultMileageKmPerLitre: 16,
    defaultBaseRatePerKm: 18,
    defaultLoadingCharge: 500,
  },
  'Pickup Truck': {
    type: 'Pickup Truck',
    typicalCapacityKg: 1500,
    defaultMileageKmPerLitre: 13,
    defaultBaseRatePerKm: 22,
    defaultLoadingCharge: 700,
  },
  'Light Commercial Vehicle': {
    type: 'Light Commercial Vehicle',
    typicalCapacityKg: 3000,
    defaultMileageKmPerLitre: 10,
    defaultBaseRatePerKm: 28,
    defaultLoadingCharge: 1100,
  },
  'Medium Goods Truck': {
    type: 'Medium Goods Truck',
    typicalCapacityKg: 7000,
    defaultMileageKmPerLitre: 7,
    defaultBaseRatePerKm: 38,
    defaultLoadingCharge: 1800,
  },
  'Large Goods Truck': {
    type: 'Large Goods Truck',
    typicalCapacityKg: 14000,
    defaultMileageKmPerLitre: 5,
    defaultBaseRatePerKm: 52,
    defaultLoadingCharge: 2800,
  },
};

export function quintalToKgPrice(pricePerQuintal: number): number {
  if (!Number.isFinite(pricePerQuintal)) return 0;
  return Math.round((pricePerQuintal / 100) * 100) / 100;
}

export function kgToQuintalPrice(pricePerKg: number): number {
  if (!Number.isFinite(pricePerKg)) return 0;
  return Math.round(pricePerKg * 100);
}

export function isStandardWeightUnit(unitLabel?: string): boolean {
  if (!unitLabel) return true;
  const norm = unitLabel.trim().toLowerCase();
  return (
    norm === '' ||
    norm === 'kg' ||
    norm === '₹/kg' ||
    norm === 'per kg' ||
    norm === 'quintal' ||
    norm === '₹/quintal' ||
    norm === 'qtl'
  );
}

/**
 * Pure smart profit calculation implementing:
 * - Sellable Quantity = Original Quantity * (1 - Spoilage% / 100)
 * - Gross Revenue = Sellable Quantity * Selling Price per kg
 * - Avoids double-counting transport & fuel when transportMode === 'all_inclusive'
 */
export function calculateSmartProfit(inputs: SmartProfitInputs): SmartProfitResult {
  const originalQuantityKg = Math.max(0, Number(inputs.quantityKg) || 0);
  const spoilagePercent = Math.min(100, Math.max(0, Number(inputs.spoilagePercent) || 0));
  const spoilageLossKg = originalQuantityKg * (spoilagePercent / 100);
  const sellableQuantityKg = Math.max(0, originalQuantityKg - spoilageLossKg);

  const sellingPricePerKg = Math.max(0, Number(inputs.expectedSellingPricePerKg) || 0);
  const grossRevenue = sellableQuantityKg * sellingPricePerKg;

  const transportCost = Math.max(0, Number(inputs.transportCost) || 0);
  const fuelCost =
    inputs.transportMode === 'fuel_plus_hire' ? Math.max(0, Number(inputs.fuelCost) || 0) : 0;
  const effectiveTransportExpense = transportCost + fuelCost;

  const loadingAndUnloadingCharges = Math.max(0, Number(inputs.loadingAndUnloadingCharges) || 0);
  const commissionPct = Math.min(99, Math.max(0, Number(inputs.marketCommissionPercent) || 0));
  const commissionAmount = grossRevenue * (commissionPct / 100);
  const packagingCost = Math.max(0, Number(inputs.packagingCost) || 0);
  const labourExpenses = Math.max(0, Number(inputs.labourExpenses) || 0);
  const otherExpenses = Math.max(0, Number(inputs.otherExpenses) || 0);

  const totalExpenses =
    effectiveTransportExpense +
    loadingAndUnloadingCharges +
    commissionAmount +
    packagingCost +
    labourExpenses +
    otherExpenses;

  const netProfit = grossRevenue - totalExpenses;
  const profitPerKg = originalQuantityKg > 0 ? netProfit / originalQuantityKg : 0;
  const profitMarginPercent = grossRevenue > 0 ? (netProfit / grossRevenue) * 100 : 0;

  // Breakeven price per kg on sellable quantity after commission%
  const fixedExpensesBeforeCommission = totalExpenses - commissionAmount;
  const netCommissionFactor = Math.max(0.01, 1 - commissionPct / 100);
  const breakevenSellingPricePerKg =
    sellableQuantityKg > 0
      ? fixedExpensesBeforeCommission / (sellableQuantityKg * netCommissionFactor)
      : 0;

  // Local comparison baseline (minimal transport/spoilage if sold locally)
  const localPrice = Math.max(0, Number(inputs.localMarketPricePerKg) || 0);
  const localGrossRevenue = originalQuantityKg * localPrice;
  const localCommission = localGrossRevenue * (commissionPct / 100);
  const localBaselineCost =
    originalQuantityKg > 0 ? localCommission + labourExpenses + packagingCost * 0.5 : 0;
  const localNetProfit = originalQuantityKg > 0 ? localGrossRevenue - localBaselineCost : 0;
  const netGainOverLocal = netProfit - localNetProfit;

  let sharedTransportNetProfit: number | undefined;
  let sharedTransportSavings: number | undefined;

  if (
    typeof inputs.sharedTransportCostOverride === 'number' &&
    Number.isFinite(inputs.sharedTransportCostOverride) &&
    inputs.sharedTransportCostOverride >= 0
  ) {
    const sharedTotalExpenses =
      totalExpenses - effectiveTransportExpense + inputs.sharedTransportCostOverride;
    sharedTransportNetProfit = grossRevenue - sharedTotalExpenses;
    sharedTransportSavings = effectiveTransportExpense - inputs.sharedTransportCostOverride;
  }

  return {
    originalQuantityKg,
    spoilageLossKg,
    sellableQuantityKg,
    grossRevenue,
    commissionAmount,
    effectiveTransportExpense,
    totalExpenses,
    netProfit,
    profitPerKg,
    profitMarginPercent,
    breakevenSellingPricePerKg,
    localGrossRevenue,
    localNetProfit,
    netGainOverLocal,
    sharedTransportNetProfit,
    sharedTransportSavings,
  };
}

export function haversineDistanceKm(
  lat1: number,
  lng1: number,
  lat2: number,
  lng2: number
): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const R = 6371;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) * Math.sin(dLng / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return Math.round(R * c * 10) / 10;
}

/**
 * Computes minimum distance (km) from a point P to a line segment A->B in approximate flat-earth km.
 * Used for intelligent route-corridor matching (e.g., Nandyal along Kurnool -> Hyderabad corridor).
 */
export function pointToSegmentDistanceKm(
  pLat: number,
  pLng: number,
  aLat: number,
  aLng: number,
  bLat: number,
  bLng: number
): number {
  const cosLat = Math.cos(((aLat + bLat) / 2) * (Math.PI / 180));
  const kmPerDegLat = 111.32;
  const kmPerDegLng = 111.32 * Math.max(0.1, cosLat);

  const px = pLng * kmPerDegLng;
  const py = pLat * kmPerDegLat;
  const ax = aLng * kmPerDegLng;
  const ay = aLat * kmPerDegLat;
  const bx = bLng * kmPerDegLng;
  const by = bLat * kmPerDegLat;

  const dx = bx - ax;
  const dy = by - ay;
  const lenSq = dx * dx + dy * dy;

  if (lenSq === 0) {
    return Math.hypot(px - ax, py - ay);
  }

  let t = ((px - ax) * dx + (py - ay) * dy) / lenSq;
  t = Math.max(0, Math.min(1, t));
  const projX = ax + t * dx;
  const projY = ay + t * dy;

  return Math.round(Math.hypot(px - projX, py - projY) * 10) / 10;
}

/**
 * Largest-remainder allocator so rounded rupee shares ALWAYS sum to exact totalCost.
 */
function allocateExactRupees(totalCost: number, weights: number[]): number[] {
  const targetTotal = Math.round(Math.max(0, totalCost));
  const count = weights.length;
  if (count === 0) return [];
  const weightSum = weights.reduce((s, w) => s + Math.max(0, w), 0);
  const normalizedWeights =
    weightSum > 0 ? weights.map((w) => Math.max(0, w) / weightSum) : weights.map(() => 1 / count);

  const exactShares = normalizedWeights.map((ratio) => targetTotal * ratio);
  const floors = exactShares.map((v) => Math.floor(v));
  let remainder = targetTotal - floors.reduce((s, v) => s + v, 0);

  const order = exactShares
    .map((v, idx) => ({ idx, frac: v - floors[idx] }))
    .sort((a, b) => b.frac - a.frac || a.idx - b.idx);

  for (let i = 0; i < order.length && remainder > 0; i++) {
    floors[order[i].idx] += 1;
    remainder -= 1;
  }
  return floors;
}

/**
 * Expense-sharing calculator for pooled vehicle trips.
 * Supports weight-based, equal, and custom proportional shares with zero rounding drift.
 */
export function calculateSharedTransportSplit(params: {
  totalVehicleCost: number;
  method: CostSharingMethod;
  participants: Array<{ id: string; name: string; weightKg: number; customShare?: number }>;
}): Array<{ id: string; name: string; weightKg: number; shareAmount: number; percentage: number }> {
  const totalCost = Math.max(0, Number(params.totalVehicleCost) || 0);
  const count = params.participants.length;
  if (count === 0) return [];

  if (params.method === 'equal') {
    const shares = allocateExactRupees(
      totalCost,
      params.participants.map(() => 1)
    );
    return params.participants.map((p, idx) => ({
      id: p.id,
      name: p.name,
      weightKg: Math.max(0, Number(p.weightKg) || 0),
      shareAmount: shares[idx],
      percentage: Math.round((100 / count) * 10) / 10,
    }));
  }

  if (params.method === 'custom') {
    return params.participants.map((p) => {
      const share = Math.max(0, Number(p.customShare) || 0);
      return {
        id: p.id,
        name: p.name,
        weightKg: Math.max(0, Number(p.weightKg) || 0),
        shareAmount: Math.round(share),
        percentage: totalCost > 0 ? Math.round((share / totalCost) * 1000) / 10 : 0,
      };
    });
  }

  // Weight-based proportional split with exact-sum largest remainder allocation
  const weights = params.participants.map((p) => Math.max(0, Number(p.weightKg) || 0));
  const totalWeight = weights.reduce((sum, w) => sum + w, 0);
  const shares = allocateExactRupees(totalCost, weights);

  return params.participants.map((p, idx) => {
    const w = weights[idx];
    const ratio = totalWeight > 0 ? w / totalWeight : 1 / count;
    return {
      id: p.id,
      name: p.name,
      weightKg: w,
      shareAmount: shares[idx],
      percentage: Math.round(ratio * 1000) / 10,
    };
  });
}

function parseUtcDateMs(dateStr: string): number {
  const cleaned = (dateStr || '').trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(cleaned)) {
    return Date.parse(`${cleaned}T00:00:00Z`);
  }
  return Date.parse(cleaned);
}

function safeLocationTextMatch(a: string, b: string): boolean {
  const cleanA = a.trim().toLowerCase();
  const cleanB = b.trim().toLowerCase();
  if (cleanA.length < 2 || cleanB.length < 2) return false;
  return cleanA.includes(cleanB) || cleanB.includes(cleanA);
}

/**
 * Intelligent Route Compatibility Matcher.
 * Evaluates exact origin/destination, corridor proximity, waypoints, capacity, and +/-2 day window.
 * Never confirms incompatible destinations.
 */
export function matchCompatibleTrips(params: {
  originName: string;
  originLat: number;
  originLng: number;
  destinationName: string;
  destinationLat: number;
  destinationLng: number;
  quantityKg: number;
  travelDate: string;
  trips: TransportTrip[];
}): RouteMatchResult[] {
  const reqQty = Math.max(0, Number(params.quantityKg) || 0);
  const targetDateMs = parseUtcDateMs(params.travelDate);

  const results: RouteMatchResult[] = [];

  for (const trip of params.trips) {
    if (!['open', 'request_received', 'confirmed'].includes(trip.status)) continue;
    if (trip.availableCapacityKg < reqQty) continue;

    // Date compatibility check (+/- 2 days window in UTC)
    const tripDateMs = parseUtcDateMs(trip.travelDate);
    if (Number.isFinite(targetDateMs) && Number.isFinite(tripDateMs)) {
      const diffDays = Math.abs(tripDateMs - targetDateMs) / (1000 * 60 * 60 * 24);
      if (diffDays > 2) continue;
    }

    // Destination compatibility: either direct non-empty text match or within 45 km of trip destination
    const destDistKm = haversineDistanceKm(
      params.destinationLat,
      params.destinationLng,
      trip.destinationLat,
      trip.destinationLng
    );
    const destTextMatch = safeLocationTextMatch(trip.destination, params.destinationName);

    if (!destTextMatch && destDistKm > 45) {
      continue;
    }

    // Origin compatibility: exact origin, waypoint text match, or within 55 km of route corridor
    const originDistKm = haversineDistanceKm(
      params.originLat,
      params.originLng,
      trip.originLat,
      trip.originLng
    );
    const corridorDistKm = pointToSegmentDistanceKm(
      params.originLat,
      params.originLng,
      trip.originLat,
      trip.originLng,
      trip.destinationLat,
      trip.destinationLng
    );

    const originTextMatch = safeLocationTextMatch(trip.origin, params.originName);
    const waypointMatch = trip.waypoints.some((w) => safeLocationTextMatch(w, params.originName));

    if (!originTextMatch && !waypointMatch && originDistKm > 55 && corridorDistKm > 55) {
      continue;
    }

    let matchType: RouteMatchResult['matchType'] = 'nearby_hub';
    let matchReason = `Pickup within ${Math.min(originDistKm, corridorDistKm)} km of route corridor to ${trip.destination}`;
    let score = 70;

    if (originTextMatch && destTextMatch) {
      matchType = 'exact_route';
      matchReason = `Exact route match: ${trip.origin} to ${trip.destination}`;
      score = 98;
    } else if (waypointMatch || corridorDistKm <= 35) {
      matchType = 'corridor_pickup';
      matchReason = `On-route corridor pickup (${corridorDistKm} km off main highway to ${trip.destination})`;
      score = 86;
    }

    const totalLoadedWithFarmer = trip.occupiedCapacityKg + reqQty;
    const denominator = Math.max(totalLoadedWithFarmer, trip.totalCapacityKg * 0.5, 1);
    const estimatedWeightShare = Math.round(
      trip.estimatedTotalCost * (reqQty / denominator)
    );
    const estimatedEqualShare = Math.round(trip.estimatedTotalCost / 2);

    results.push({
      trip,
      compatibilityScore: score,
      matchType,
      matchReason,
      detourKm: Math.min(originDistKm, corridorDistKm),
      estimatedWeightShare,
      estimatedEqualShare,
    });
  }

  return results.sort((a, b) => b.compatibilityScore - a.compatibilityScore);
}

export function buildMarketComparisonRow(params: {
  marketLocation: MarketLocation;
  originLocation: MarketLocation;
  sellingPricePerKg: number;
  quantityKg: number;
  spoilagePercentPer100Km: number;
  baseRatePerKm: number;
  loadingPerKg: number;
  commissionPercent: number;
  packagingPerKg: number;
  otherExpenses: number;
  dataSource: 'live' | 'unavailable';
  lastUpdated: string;
}): MarketComparisonRow {
  const straightKm = haversineDistanceKm(
    params.originLocation.lat,
    params.originLocation.lng,
    params.marketLocation.lat,
    params.marketLocation.lng
  );
  // Highway road factor ~1.22x over straight-line distance when corridor estimate is computed client-side
  const distanceKm = straightKm === 0 ? 5 : Math.round(straightKm * 1.22);
  const durationMinutes = Math.round((distanceKm / 48) * 60);

  const spoilagePct = Math.min(25, (distanceKm / 100) * params.spoilagePercentPer100Km);
  const spoilageLossKg = Math.round(params.quantityKg * (spoilagePct / 100) * 10) / 10;
  const sellableKg = Math.max(0, params.quantityKg - spoilageLossKg);

  const grossRevenue = Math.round(sellableKg * params.sellingPricePerKg);
  const transportExpense = distanceKm <= 10 ? 500 : Math.round(distanceKm * params.baseRatePerKm);
  const loadingUnloading = Math.round(params.quantityKg * params.loadingPerKg);
  const commissionAmount = Math.round(grossRevenue * (params.commissionPercent / 100));
  const packagingCost = Math.round(params.quantityKg * params.packagingPerKg);

  const totalExpenditure =
    transportExpense +
    loadingUnloading +
    commissionAmount +
    packagingCost +
    Math.max(0, params.otherExpenses);

  const expectedNetProfit = grossRevenue - totalExpenditure;
  const profitPerKg =
    params.quantityKg > 0 ? Math.round((expectedNetProfit / params.quantityKg) * 100) / 100 : 0;

  return {
    marketId: params.marketLocation.id,
    market: params.marketLocation.name,
    district: params.marketLocation.district,
    state: params.marketLocation.state,
    sellingPricePerKg: params.sellingPricePerKg,
    distanceKm,
    durationMinutes,
    transportExpense,
    loadingUnloading,
    commissionAmount,
    packagingCost,
    spoilageLossKg,
    otherExpenses: Math.max(0, params.otherExpenses),
    grossRevenue,
    totalExpenditure,
    expectedNetProfit,
    profitPerKg,
    dataSource: params.dataSource,
    lastUpdated: params.lastUpdated,
  };
}

export function findNearbyBuyersAlongRoute(params: {
  originLat: number;
  originLng: number;
  destLat: number;
  destLng: number;
  buyers: Array<{
    id: string;
    buyerId: string;
    buyerName: string;
    businessName?: string;
    commodity: string;
    category?: string;
    quantityKg: number;
    preferredGrade?: string;
    deliveryLocation: string;
    expectedPricePerKg: number;
    purchaseDate?: string;
    paymentTerms?: string;
    notes?: string;
    status: 'open' | 'fulfilled' | 'closed' | 'flagged';
    lat?: number;
    lng?: number;
  }>;
  markets: MarketLocation[];
  maxDistanceKm?: number;
}): Array<{
  buyer: (typeof params.buyers)[number];
  lat: number;
  lng: number;
  distanceKm: number;
  proximityReason: 'near_origin' | 'along_corridor' | 'near_destination';
}> {
  const maxKm = typeof params.maxDistanceKm === 'number' ? params.maxDistanceKm : 85;
  const matched: Array<{
    buyer: (typeof params.buyers)[number];
    lat: number;
    lng: number;
    distanceKm: number;
    proximityReason: 'near_origin' | 'along_corridor' | 'near_destination';
  }> = [];

  for (const buyer of params.buyers) {
    if (buyer.status !== 'open') continue;

    let lat = typeof buyer.lat === 'number' ? buyer.lat : undefined;
    let lng = typeof buyer.lng === 'number' ? buyer.lng : undefined;

    if (typeof lat !== 'number' || typeof lng !== 'number') {
      const locLow = buyer.deliveryLocation.toLowerCase();
      const found = params.markets.find((m) => {
        const short = m.name.split(' (')[0].toLowerCase();
        return locLow.includes(short) || locLow.includes(m.district.toLowerCase());
      });
      if (found) {
        lat = found.lat;
        lng = found.lng;
      }
    }

    if (typeof lat !== 'number' || typeof lng !== 'number') continue;

    const originDist = haversineDistanceKm(lat, lng, params.originLat, params.originLng);
    const destDist = haversineDistanceKm(lat, lng, params.destLat, params.destLng);
    const corridorDist = pointToSegmentDistanceKm(
      lat,
      lng,
      params.originLat,
      params.originLng,
      params.destLat,
      params.destLng
    );

    const minDist = Math.min(originDist, destDist, corridorDist);
    if (minDist > maxKm) continue;

    const proximityReason: 'near_origin' | 'along_corridor' | 'near_destination' =
      destDist <= 28
        ? 'near_destination'
        : originDist <= 28
          ? 'near_origin'
          : 'along_corridor';

    matched.push({
      buyer,
      lat,
      lng,
      distanceKm: Math.round(minDist * 10) / 10,
      proximityReason,
    });
  }

  return matched.sort((a, b) => a.distanceKm - b.distanceKm);
}

