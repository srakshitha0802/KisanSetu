import React, { useEffect, useMemo, useRef, useState } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';

export interface MapMarkerPoint {
  id: string;
  label: string;
  sublabel?: string;
  lat: number;
  lng: number;
  color?: 'green' | 'amber' | 'slate';
}

export interface NearbyBuyerMarker {
  id: string;
  businessName: string;
  commodity: string;
  category?: string;
  quantityKg: number;
  expectedPricePerKg: number;
  distanceKm: number;
  paymentTerms?: string;
  deliveryLocation?: string;
  lat: number;
  lng: number;
}

interface RouteMapProps {
  origin?: { lat: number; lng: number; label: string };
  destination?: { lat: number; lng: number; label: string };
  routePolyline?: Array<[number, number]>;
  roadSummary?: string;
  routeProvider?: 'osrm_open_source' | 'haversine_fallback';
  markers?: MapMarkerPoint[];
  buyerMarkers?: NearbyBuyerMarker[];
  vehicleProgressPct?: number;
  vehicleLabel?: string;
  vehicleSublabel?: string;
  showLiveVehicle?: boolean;
  heightClass?: string;
}

function interpolateAlongPath(
  path: Array<[number, number]>,
  progressPct: number
): { point: [number, number]; splitIndex: number } {
  if (path.length === 0) return { point: [16.5, 78.4], splitIndex: 0 };
  if (path.length === 1) return { point: path[0], splitIndex: 0 };

  const clamped = Math.max(0, Math.min(100, progressPct)) / 100;
  const segLengths: number[] = [];
  let total = 0;

  for (let i = 0; i < path.length - 1; i++) {
    const dLat = path[i + 1][0] - path[i][0];
    const dLng = path[i + 1][1] - path[i][1];
    const len = Math.hypot(dLat, dLng);
    segLengths.push(len);
    total += len;
  }

  if (total <= 0) return { point: path[0], splitIndex: 0 };
  const target = total * clamped;
  let acc = 0;

  for (let i = 0; i < segLengths.length; i++) {
    const seg = segLengths[i];
    if (acc + seg >= target || i === segLengths.length - 1) {
      const t = seg > 0 ? (target - acc) / seg : 0;
      const lat = path[i][0] + (path[i + 1][0] - path[i][0]) * t;
      const lng = path[i][1] + (path[i + 1][1] - path[i][1]) * t;
      return { point: [lat, lng], splitIndex: i };
    }
    acc += seg;
  }

  return { point: path[path.length - 1], splitIndex: path.length - 1 };
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export const RouteMap: React.FC<RouteMapProps> = ({
  origin,
  destination,
  routePolyline,
  roadSummary,
  routeProvider,
  markers = [],
  buyerMarkers = [],
  vehicleProgressPct = 0,
  vehicleLabel = 'Shared Goods Vehicle',
  vehicleSublabel,
  showLiveVehicle = false,
  heightClass = 'h-72 sm:h-80',
}) => {
  const [tileMode, setTileMode] = useState<'osm' | 'satellite'>('osm');
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const tileLayerRef = useRef<L.TileLayer | null>(null);
  const staticLayerRef = useRef<L.LayerGroup | null>(null);
  const vehicleLayerRef = useRef<L.LayerGroup | null>(null);
  const fittedTripKeyRef = useRef<string>('');

  const fullPath = useMemo(() => {
    if (routePolyline && routePolyline.length >= 2) return routePolyline;
    const pts: Array<[number, number]> = [];
    if (origin) pts.push([origin.lat, origin.lng]);
    for (const m of markers) pts.push([m.lat, m.lng]);
    if (destination) pts.push([destination.lat, destination.lng]);
    return pts;
  }, [routePolyline, origin, destination, markers]);

  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;

    const map = L.map(containerRef.current, {
      center: [16.5, 78.4],
      zoom: 6,
      scrollWheelZoom: false,
    });

    tileLayerRef.current = L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '&copy; OpenStreetMap contributors',
      maxZoom: 18,
    }).addTo(map);

    staticLayerRef.current = L.layerGroup().addTo(map);
    vehicleLayerRef.current = L.layerGroup().addTo(map);
    mapRef.current = map;

    return () => {
      map.remove();
      mapRef.current = null;
      tileLayerRef.current = null;
      staticLayerRef.current = null;
      vehicleLayerRef.current = null;
    };
  }, []);

  // Switch between Standard OpenStreetMap and Satellite tiles
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    if (tileLayerRef.current) {
      map.removeLayer(tileLayerRef.current);
    }
    tileLayerRef.current =
      tileMode === 'satellite'
        ? L.tileLayer(
            'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',
            {
              attribution: 'Tiles &copy; Esri',
              maxZoom: 18,
            }
          ).addTo(map)
        : L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
            attribution: '&copy; OpenStreetMap contributors',
            maxZoom: 18,
          }).addTo(map);
  }, [tileMode]);

  // Draw real OSRM highway corridor, origin, pickup waypoints, and destination mandi
  useEffect(() => {
    const map = mapRef.current;
    const group = staticLayerRef.current;
    if (!map || !group) return;

    group.clearLayers();
    const boundsPoints: Array<[number, number]> = [];

    if (fullPath.length >= 2) {
      // Halo outline for readability on both street and satellite imagery
      L.polyline(fullPath, {
        color: '#ffffff',
        weight: 7,
        opacity: 0.72,
      }).addTo(group);

      L.polyline(fullPath, {
        color: '#144732',
        weight: 4.5,
        opacity: 0.9,
        dashArray: routeProvider === 'haversine_fallback' ? '8, 8' : undefined,
      }).addTo(group);

      for (const pt of fullPath) boundsPoints.push(pt);
    }

    const addStopMarker = (
      lat: number,
      lng: number,
      fillColor: string,
      title: string,
      sub?: string,
      radius = 8
    ) => {
      const circle = L.circleMarker([lat, lng], {
        radius,
        color: '#ffffff',
        weight: 2.5,
        fillColor,
        fillOpacity: 0.96,
      }).addTo(group);
      circle.bindPopup(`<strong>${title}</strong>${sub ? `<br/><span>${sub}</span>` : ''}`);
      boundsPoints.push([lat, lng]);
    };

    if (origin) {
      addStopMarker(origin.lat, origin.lng, '#144732', escapeHtml(origin.label), 'Origin Pickup Hub', 9);
    }
    if (destination) {
      addStopMarker(
        destination.lat,
        destination.lng,
        '#b45309',
        escapeHtml(destination.label),
        'Destination Mandi',
        10
      );
    }
    for (const m of markers) {
      const fill =
        m.color === 'amber' ? '#d97706' : m.color === 'slate' ? '#334155' : '#15803d';
      addStopMarker(
        m.lat,
        m.lng,
        fill,
        escapeHtml(m.label),
        m.sublabel ? escapeHtml(m.sublabel) : undefined,
        7
      );
    }

    for (const b of buyerMarkers) {
      const buyerIcon = L.divIcon({
        className: 'kisansetu-buyer-marker',
        html: `<div style="display:flex;align-items:center;justify-content:center;width:28px;height:28px;border-radius:10px;background:#b45309;border:2px solid #ffffff;box-shadow:0 3px 10px rgba(15,23,42,0.3);color:#fffbeb;">
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">
            <path d="m2 7 4.41-4.41A2 2 0 0 1 7.83 2h8.34a2 2 0 0 1 1.42.59L22 7"/>
            <path d="M4 12v8a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-8"/>
            <path d="M15 22v-4a2 2 0 0 0-2-2h-2a2 2 0 0 0-2 2v4"/>
            <path d="M2 7h20"/>
          </svg>
        </div>`,
        iconSize: [28, 28],
        iconAnchor: [14, 14],
      });

      const bMarker = L.marker([b.lat, b.lng], { icon: buyerIcon, zIndexOffset: 300 }).addTo(group);
      const tonnage = b.quantityKg >= 1000 ? `${(b.quantityKg / 1000).toFixed(1)} t` : `${b.quantityKg} kg`;
      bMarker.bindPopup(
        `<div style="min-width:170px;font-size:12px;line-height:1.4">
          <strong>${escapeHtml(b.businessName)}</strong><br/>
          <span style="color:#92400e;font-weight:600">Bulk Buyer · ${escapeHtml(b.commodity)}</span><br/>
          <span>Demand: <strong>${tonnage}</strong> @ <strong>₹${b.expectedPricePerKg}/kg</strong></span><br/>
          <span style="color:#57534e">${b.distanceKm} km from route${b.paymentTerms ? ` · ${escapeHtml(b.paymentTerms)}` : ''}</span>
        </div>`
      );
      boundsPoints.push([b.lat, b.lng]);
    }

    const tripKey = `${origin?.label}|${destination?.label}|${fullPath.length}`;
    if (boundsPoints.length >= 2 && fittedTripKeyRef.current !== tripKey) {
      map.fitBounds(L.latLngBounds(boundsPoints), { padding: [32, 32], maxZoom: 11 });
      fittedTripKeyRef.current = tripKey;
    } else if (boundsPoints.length === 1) {
      map.setView(boundsPoints[0], 8);
    }
  }, [origin, destination, markers, buyerMarkers, fullPath, routeProvider]);

  // Draw vehicle position marker for an active published Firestore trip
  useEffect(() => {
    const group = vehicleLayerRef.current;
    if (!group) return;
    group.clearLayers();

    if (!showLiveVehicle || fullPath.length < 2) return;

    const { point } = interpolateAlongPath(fullPath, vehicleProgressPct);

    const truckIcon = L.divIcon({
      className: 'kisansetu-live-vehicle-marker',
      html: `<div style="display:flex;align-items:center;justify-content:center;width:34px;height:34px;border-radius:9999px;background:#144732;border:2.5px solid #ffffff;box-shadow:0 4px 12px rgba(15,23,42,0.35);color:#fef3c7;">
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round">
          <path d="M14 18V6a2 2 0 0 0-2-2H4a2 2 0 0 0-2 2v11a1 1 0 0 0 1 1h2"/>
          <path d="M15 18H9"/>
          <path d="M19 18h2a1 1 0 0 0 1-1v-3.65a1 1 0 0 0-.22-.624l-3.48-4.35A1 1 0 0 0 17.52 8H14"/>
          <circle cx="17" cy="18" r="2"/>
          <circle cx="7" cy="18" r="2"/>
        </svg>
      </div>`,
      iconSize: [34, 34],
      iconAnchor: [17, 17],
    });

    const marker = L.marker(point, { icon: truckIcon, zIndexOffset: 500 }).addTo(group);
    marker.bindPopup(
      `<strong>${escapeHtml(vehicleLabel)}</strong>${
        vehicleSublabel ? `<br/><span>${escapeHtml(vehicleSublabel)}</span>` : ''
      }`
    );
  }, [fullPath, vehicleProgressPct, vehicleLabel, vehicleSublabel, showLiveVehicle]);

  return (
    <div className="space-y-2">
      <div className="relative">
        <div
          ref={containerRef}
          className={`w-full ${heightClass} rounded-2xl border border-[#E5E1D8] overflow-hidden z-0`}
        />
        <div className="absolute top-2.5 right-2.5 z-[400] inline-flex p-0.5 rounded-xl bg-white/95 backdrop-blur-sm border border-[#D8D3C7] shadow-sm text-[11px] font-semibold">
          <button
            type="button"
            onClick={() => setTileMode('osm')}
            className={`px-2.5 py-1 rounded-lg transition-colors ${
              tileMode === 'osm' ? 'bg-[#144732] text-white' : 'text-stone-700 hover:bg-stone-100'
            }`}
          >
            Road Map
          </button>
          <button
            type="button"
            onClick={() => setTileMode('satellite')}
            className={`px-2.5 py-1 rounded-lg transition-colors ${
              tileMode === 'satellite'
                ? 'bg-[#144732] text-white'
                : 'text-stone-700 hover:bg-stone-100'
            }`}
          >
            Satellite
          </button>
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 text-[11px] text-stone-600 px-1">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-full bg-[#144732]" />
            <span>Origin / Vehicle</span>
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-full bg-slate-700" />
            <span>Pickup Stop</span>
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-full bg-amber-700" />
            <span>Destination Mandi</span>
          </span>
          {buyerMarkers.length > 0 && (
            <span className="inline-flex items-center gap-1.5 font-medium text-amber-900">
              <span className="w-2.5 h-2.5 rounded-sm bg-amber-700 border border-amber-900" />
              <span>Nearby Bulk Buyer ({buyerMarkers.length})</span>
            </span>
          )}
        </div>

        {(roadSummary || routeProvider) && (
          <span className="font-medium text-[#144732]">
            {roadSummary ? `Via ${roadSummary}` : ''}
            {roadSummary && routeProvider === 'osrm_open_source' ? ' · ' : ''}
            {routeProvider === 'osrm_open_source' ? 'Highway Road Route' : ''}
          </span>
        )}
      </div>
    </div>
  );
};
