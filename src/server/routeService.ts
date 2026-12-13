import type { RouteEstimateResult } from '../types/mandi.ts';
import { haversineDistanceKm } from '../utils/calculations.ts';

interface RouteCacheEntry {
  value: RouteEstimateResult;
  expiresAt: number;
}

const routeCache = new Map<string, RouteCacheEntry>();
const ROUTE_CACHE_TTL_MS = 20 * 60 * 1000;

interface OsrmRouteResponse {
  code?: string;
  routes?: Array<{
    distance?: number;
    duration?: number;
    geometry?: {
      type?: string;
      coordinates?: Array<[number, number]>;
    };
    legs?: Array<{
      summary?: string;
    }>;
  }>;
}

function downsampleCoordinates(
  coords: Array<[number, number]>,
  maxPoints = 220
): Array<[number, number]> {
  if (coords.length <= maxPoints) return coords;
  const step = (coords.length - 1) / (maxPoints - 1);
  const out: Array<[number, number]> = [];
  for (let i = 0; i < maxPoints; i++) {
    const idx = Math.min(coords.length - 1, Math.round(i * step));
    out.push(coords[idx]);
  }
  return out;
}

export async function estimateRoadRoute(params: {
  originLat: number;
  originLng: number;
  destLat: number;
  destLng: number;
  waypoints?: Array<{ lat: number; lng: number }>;
}): Promise<RouteEstimateResult> {
  const { originLat, originLng, destLat, destLng, waypoints = [] } = params;

  const samePoint =
    waypoints.length === 0 &&
    Math.abs(originLat - destLat) < 0.01 &&
    Math.abs(originLng - destLng) < 0.01;
  if (samePoint) {
    return {
      distanceKm: 5,
      durationMinutes: 15,
      geometry: [
        [originLat, originLng],
        [destLat, destLng],
      ],
      roadSummary: 'Local Mandi Radius',
      provider: 'osrm_open_source',
      note: 'Local market radius (~5 km).',
    };
  }

  const orderedPoints = [
    { lat: originLat, lng: originLng },
    ...waypoints.filter(
      (w) =>
        Number.isFinite(w.lat) &&
        Number.isFinite(w.lng) &&
        Math.abs(w.lat) <= 90 &&
        Math.abs(w.lng) <= 180
    ),
    { lat: destLat, lng: destLng },
  ];

  const coordString = orderedPoints
    .map((p) => `${p.lng.toFixed(5)},${p.lat.toFixed(5)}`)
    .join(';');

  const cached = routeCache.get(coordString);
  if (cached && cached.expiresAt > Date.now()) {
    return cached.value;
  }

  // Real open-source OSRM road routing along Indian National & State Highways
  const osrmUrl = `https://router.project-osrm.org/route/v1/driving/${coordString}?overview=full&geometries=geojson&steps=false`;

  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 5500);
    const res = await fetch(osrmUrl, {
      signal: controller.signal,
      headers: {
        Accept: 'application/json',
        'User-Agent': 'KisanSetu-Agri-Routing/1.0',
      },
    });
    clearTimeout(timer);

    if (res.ok) {
      const data = (await res.json()) as OsrmRouteResponse;
      const primary = data?.routes?.[0];
      const rawCoords = primary?.geometry?.coordinates;

      if (
        data.code === 'Ok' &&
        primary &&
        typeof primary.distance === 'number' &&
        typeof primary.duration === 'number' &&
        Array.isArray(rawCoords) &&
        rawCoords.length >= 2
      ) {
        const latLngGeometry: Array<[number, number]> = downsampleCoordinates(
          rawCoords.map(([lng, lat]) => [
            Math.round(lat * 100000) / 100000,
            Math.round(lng * 100000) / 100000,
          ])
        );

        const distanceKm = Math.round((primary.distance / 1000) * 10) / 10;
        // Commercial agricultural vehicles average slightly slower than passenger cars (~1.18x OSRM car time)
        const durationMinutes = Math.max(12, Math.round((primary.duration / 60) * 1.18));

        const legSummaries = (primary.legs || [])
          .map((leg) => (leg.summary || '').trim())
          .filter(Boolean);
        const roadSummary =
          Array.from(new Set(legSummaries)).join(' → ') || 'Indian Highway Corridor';

        const result: RouteEstimateResult = {
          distanceKm,
          durationMinutes,
          geometry: latLngGeometry,
          roadSummary,
          provider: 'osrm_open_source',
          note: `Highway road route via ${roadSummary}.`,
        };

        if (routeCache.size > 120) {
          const firstKey = routeCache.keys().next().value;
          if (firstKey) routeCache.delete(firstKey);
        }
        routeCache.set(coordString, {
          value: result,
          expiresAt: Date.now() + ROUTE_CACHE_TTL_MS,
        });

        return result;
      }
    }
  } catch {
    // Graceful network timeout fallback below
  }

  // Honest Haversine fallback only if public OSRM server times out or is unreachable
  let totalStraight = 0;
  for (let i = 0; i < orderedPoints.length - 1; i++) {
    totalStraight += haversineDistanceKm(
      orderedPoints[i].lat,
      orderedPoints[i].lng,
      orderedPoints[i + 1].lat,
      orderedPoints[i + 1].lng
    );
  }
  const roadDistanceKm = Math.round(totalStraight * 1.24 * 10) / 10;
  const durationMinutes = Math.max(15, Math.round((roadDistanceKm / 46) * 60));

  return {
    distanceKm: roadDistanceKm,
    durationMinutes,
    geometry: orderedPoints.map((p) => [p.lat, p.lng]),
    roadSummary: 'Estimated Highway Corridor',
    provider: 'haversine_fallback',
    note: 'Estimated highway road distance along this corridor.',
  };
}
